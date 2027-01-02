-- One client package grant per paid booking.
-- Run after 041_held_plan_payment.sql.
-- Do not apply to production until Stage 3.9 is independently reviewed.
--
-- client_packages currently has no booking identity. bookings.client_package_id
-- can be shared by later session bookings, so it cannot be unique.
-- source_booking_id records the booking that granted the package.
-- A unique index on source_booking_id makes a booking grant at most one package.
-- Existing rows stay unchanged. This migration does not delete, merge, or
-- rewrite customer packages.
--
-- Read-only duplicate inspection. Run before applying. Do not modify rows
-- from these queries.
--
-- Packages that no booking references:
--   select p.id, p.vendor_id, p.service_id, p.customer_email, p.status, p.created_at
--   from public.client_packages p
--   where not exists (
--     select 1 from public.bookings b where b.client_package_id = p.id
--   )
--   order by p.created_at;
--
-- Repeated packages for the same vendor, service, and email:
--   select vendor_id, service_id, lower(customer_email) as customer_email, count(*) as package_count
--   from public.client_packages
--   group by 1, 2, 3
--   having count(*) > 1
--   order by package_count desc, vendor_id, customer_email;
--
-- Confirmed multi-session bookings with no package link:
--   select b.id, b.vendor_id, b.service_id, b.customer_email, b.status
--   from public.bookings b
--   join public.services s on s.id = b.service_id
--   where b.status = 'confirmed'
--     and b.client_package_id is null
--     and coalesce(s.session_count, 1) >= 2;
--
-- After apply, read-only verification:
--   select column_name from information_schema.columns
--   where table_schema = 'public' and table_name = 'client_packages'
--     and column_name = 'source_booking_id';
--   select indexname, indexdef from pg_indexes
--   where tablename = 'client_packages'
--     and indexname = 'client_packages_source_booking_id_key';
--   select proname from pg_proc
--   where proname = 'grant_client_package_for_booking';
--
-- Reconciliation plan if the read-only report finds duplicates:
-- 1. Keep every existing client_packages row. Do not delete or merge.
-- 2. Match each package to provider payments and booking history.
-- 3. Leave source_booking_id null on historical rows unless an operator
--    can prove which booking granted that package.
-- 4. If two packages clearly came from the same booking, keep both rows,
--    attach the booking to the package already stored on the booking, and
--    record the extra package for manual review.
-- 5. Do not apply this migration to production until that review is done.

alter table public.client_packages
  add column if not exists source_booking_id uuid references public.bookings (id) on delete set null;

create unique index if not exists client_packages_source_booking_id_key
  on public.client_packages (source_booking_id)
  where source_booking_id is not null;

comment on column public.client_packages.source_booking_id is
  'Booking that granted this package. Unique when present so one booking cannot grant two packages.';

drop policy if exists client_packages_service_role on public.client_packages;
create policy client_packages_service_role
  on public.client_packages
  for all
  to service_role
  using (true)
  with check (true);

create or replace function public.grant_client_package_for_booking(
  p_booking_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  booking_row public.bookings%rowtype;
  existing_id uuid;
  existing_vendor uuid;
  existing_service uuid;
  existing_email text;
  existing_source uuid;
  session_total integer;
  vendor_plan_tier text;
  vendor_plan_status text;
  vendor_plan_expires timestamptz;
  email_key text;
  granted_id uuid;
  ineligible_payment boolean;
  paid_payment boolean;
  payment_count integer;
begin
  if p_booking_id is null then
    raise exception 'Booking is required.';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_booking_id::text, 1));

  select * into booking_row
  from public.bookings
  where id = p_booking_id
  for update;

  if booking_row.id is null then
    return null;
  end if;

  email_key := lower(trim(coalesce(booking_row.customer_email, '')));

  -- Matching retries reuse the package already granted for this booking.
  -- Eligibility gates below apply only when creating a new package.
  if booking_row.client_package_id is not null then
    select id, vendor_id, service_id, customer_email, source_booking_id
      into existing_id, existing_vendor, existing_service, existing_email, existing_source
    from public.client_packages
    where id = booking_row.client_package_id
    for update;
    if existing_id is null then
      raise exception 'Could not grant the client package.';
    end if;
    if existing_vendor is distinct from booking_row.vendor_id
       or existing_service is distinct from booking_row.service_id
       or lower(trim(existing_email)) is distinct from email_key then
      raise exception 'Client package identity mismatch.';
    end if;
    if existing_source is not null and existing_source is distinct from p_booking_id then
      raise exception 'Client package identity mismatch.';
    end if;
    return existing_id;
  end if;

  select id, vendor_id, service_id, customer_email, source_booking_id
    into existing_id, existing_vendor, existing_service, existing_email, existing_source
  from public.client_packages
  where source_booking_id = p_booking_id
  for update;

  if existing_id is not null then
    if existing_vendor is distinct from booking_row.vendor_id
       or existing_service is distinct from booking_row.service_id
       or lower(trim(existing_email)) is distinct from email_key then
      raise exception 'Client package identity mismatch.';
    end if;
    update public.bookings
    set client_package_id = existing_id
    where id = p_booking_id
      and client_package_id is null;
    return existing_id;
  end if;

  if booking_row.status is distinct from 'confirmed' then
    return null;
  end if;
  if booking_row.series_id is not null then
    return null;
  end if;
  if email_key = '' or booking_row.service_id is null then
    return null;
  end if;

  select count(*) into payment_count
  from public.payments
  where booking_id = p_booking_id;

  select exists (
    select 1
    from public.payments
    where booking_id = p_booking_id
      and (
        status is distinct from 'paid'
        or fulfillment_status in (
          'cancelled',
          'refund_pending',
          'refunded',
          'resolved',
          'unallocated'
        )
      )
  ) into ineligible_payment;

  select exists (
    select 1
    from public.payments
    where booking_id = p_booking_id
      and status = 'paid'
      and (
        fulfillment_status is null
        or fulfillment_status = 'allocated'
      )
  ) into paid_payment;

  if payment_count > 0 and (ineligible_payment or not paid_payment) then
    return null;
  end if;
  -- Later session bookings are confirmed with no payment and a zero deposit.
  -- They must reuse an explicitly linked package instead of granting a new one.
  if payment_count = 0 and coalesce(booking_row.deposit_cents, 0) <= 0 then
    return null;
  end if;

  select session_count into session_total
  from public.services
  where id = booking_row.service_id;
  if session_total is null or session_total < 2 then
    return null;
  end if;

  select plan_tier, plan_status, plan_expires_at
    into vendor_plan_tier, vendor_plan_status, vendor_plan_expires
  from public.profiles
  where id = booking_row.vendor_id;
  if vendor_plan_tier is distinct from 'pro'
     and vendor_plan_tier is distinct from 'starter'
     and vendor_plan_tier is distinct from 'growth' then
    return null;
  end if;
  if coalesce(vendor_plan_status, 'active') in ('past_due', 'trialing') then
    return null;
  end if;
  if vendor_plan_expires is null or vendor_plan_expires <= now() then
    return null;
  end if;

  begin
    insert into public.client_packages (
      vendor_id,
      service_id,
      customer_email,
      customer_name,
      customer_phone,
      total_sessions,
      used_sessions,
      status,
      source_booking_id
    )
    values (
      booking_row.vendor_id,
      booking_row.service_id,
      email_key,
      booking_row.customer_name,
      booking_row.customer_phone,
      session_total,
      0,
      'active',
      p_booking_id
    )
    returning id into granted_id;
  exception
    when unique_violation then
      select id, vendor_id, service_id, customer_email, source_booking_id
        into existing_id, existing_vendor, existing_service, existing_email, existing_source
      from public.client_packages
      where source_booking_id = p_booking_id
      for update;
      if existing_id is null then
        raise exception 'Could not grant the client package.';
      end if;
      if existing_vendor is distinct from booking_row.vendor_id
         or existing_service is distinct from booking_row.service_id
         or lower(trim(existing_email)) is distinct from email_key
         or existing_source is distinct from p_booking_id then
        raise exception 'Client package identity mismatch.';
      end if;
      granted_id := existing_id;
  end;

  update public.bookings
  set client_package_id = granted_id
  where id = p_booking_id
    and (client_package_id is null or client_package_id = granted_id);

  if not exists (
    select 1
    from public.bookings
    where id = p_booking_id
      and client_package_id = granted_id
  ) then
    raise exception 'Could not grant the client package.';
  end if;

  return granted_id;
end;
$$;

revoke all on function public.grant_client_package_for_booking(uuid) from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on function public.grant_client_package_for_booking(uuid) from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on function public.grant_client_package_for_booking(uuid) from authenticated;
  end if;
end $$;
grant execute on function public.grant_client_package_for_booking(uuid) to service_role;
grant select, insert, update on table public.client_packages to service_role;
