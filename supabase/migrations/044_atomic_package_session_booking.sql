-- Atomic later-session booking and trusted manual-payment confirmation.
-- Run after 043_client_package_session_reserve.sql.
-- Do not apply to production until Stage 3.9 is independently reviewed.
--
-- A later session booking is created and reserved in one transaction.
-- The origin booking must already name the package. Matching vendor, service,
-- and email is not enough. Slot overlap remains protected by
-- bookings_active_no_overlap from 034_slot_holds.sql.
--
-- A positive deposit_cents value is not proof of payment. A new package may
-- be granted only when the booking has a valid paid payment record, or when
-- the vendor dashboard stored manual_payment_confirmed_at.
--
-- This migration does not rewrite package contents or backfill
-- source_booking_id.

alter table public.bookings
  add column if not exists manual_payment_confirmed_at timestamptz;

comment on column public.bookings.manual_payment_confirmed_at is
  'Set only when the vendor dashboard records that a manual booking deposit was paid.';

-- Historical manual paid bookings were confirmed with a deposit amount and no
-- payment row. Online holds keep a hold_token until payment is recorded.
-- This one-time backfill stores the trusted confirmation those earlier
-- dashboard bookings already represented. Later grants still require the
-- stored confirmation or a valid paid payment record.
do $$
begin
  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'bookings'
      and column_name = 'hold_token'
  ) then
    update public.bookings
    set manual_payment_confirmed_at = coalesce(created_at, now())
    where manual_payment_confirmed_at is null
      and status = 'confirmed'
      and coalesce(deposit_cents, 0) > 0
      and hold_token is null
      and not exists (
        select 1 from public.payments p where p.booking_id = bookings.id
      );
  end if;
end $$;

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
  if payment_count = 0 and booking_row.manual_payment_confirmed_at is null then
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

create or replace function public.book_next_client_package_session(
  p_origin_booking_id uuid,
  p_starts_at timestamptz,
  p_ends_at timestamptz
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  origin_row public.bookings%rowtype;
  pack_row public.client_packages%rowtype;
  reserved_count integer;
  remaining integer;
  email_key text;
  new_id uuid;
begin
  if p_origin_booking_id is null or p_starts_at is null or p_ends_at is null then
    raise exception 'Could not book that session.';
  end if;
  if p_ends_at <= p_starts_at then
    raise exception 'Could not book that session.';
  end if;

  select * into origin_row
  from public.bookings
  where id = p_origin_booking_id
  for update;

  if origin_row.id is null then
    raise exception 'Booking not found.';
  end if;
  if origin_row.status is distinct from 'confirmed' then
    raise exception 'No sessions left to book.';
  end if;
  if origin_row.client_package_id is null then
    raise exception 'No sessions left to book.';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(origin_row.client_package_id::text, 2));

  select * into pack_row
  from public.client_packages
  where id = origin_row.client_package_id
  for update;

  if pack_row.id is null then
    raise exception 'Could not book that session.';
  end if;

  email_key := lower(trim(coalesce(origin_row.customer_email, '')));
  if pack_row.vendor_id is distinct from origin_row.vendor_id
     or pack_row.service_id is distinct from origin_row.service_id
     or lower(trim(pack_row.customer_email)) is distinct from email_key
     or email_key = '' then
    raise exception 'Client package identity mismatch.';
  end if;
  if pack_row.status is distinct from 'active' then
    raise exception 'No sessions left to book.';
  end if;

  select count(*) into reserved_count
  from public.bookings
  where client_package_id = pack_row.id
    and status = 'confirmed';

  remaining := pack_row.total_sessions - pack_row.used_sessions - reserved_count;
  if remaining < 1 then
    raise exception 'No sessions left to book.';
  end if;

  insert into public.bookings (
    vendor_id,
    service_id,
    customer_name,
    customer_email,
    customer_phone,
    starts_at,
    ends_at,
    status,
    deposit_cents,
    client_package_id
  )
  values (
    origin_row.vendor_id,
    origin_row.service_id,
    origin_row.customer_name,
    origin_row.customer_email,
    origin_row.customer_phone,
    p_starts_at,
    p_ends_at,
    'confirmed',
    0,
    pack_row.id
  )
  returning id into new_id;

  if new_id is null then
    raise exception 'Could not book that session.';
  end if;

  if not exists (
    select 1
    from public.bookings
    where id = new_id
      and status = 'confirmed'
      and client_package_id = pack_row.id
  ) then
    raise exception 'Could not book that session.';
  end if;

  return new_id;
exception
  when exclusion_violation then
    raise exception 'That time was just taken.';
end;
$$;

revoke all on function public.grant_client_package_for_booking(uuid) from public;
revoke all on function public.book_next_client_package_session(uuid, timestamptz, timestamptz) from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on function public.grant_client_package_for_booking(uuid) from anon;
    revoke all on function public.book_next_client_package_session(uuid, timestamptz, timestamptz) from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on function public.grant_client_package_for_booking(uuid) from authenticated;
    revoke all on function public.book_next_client_package_session(uuid, timestamptz, timestamptz) from authenticated;
  end if;
end $$;
grant execute on function public.grant_client_package_for_booking(uuid) to service_role;
grant execute on function public.book_next_client_package_session(uuid, timestamptz, timestamptz) to service_role;
