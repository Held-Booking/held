-- Idempotent later-session booking and explicit historical manual-payment confirmation.
-- Run after 044_atomic_package_session_booking.sql.
-- Do not apply to production until Stage 3.9 is independently reviewed.
--
-- A later-session request carries an idempotency key scoped to the origin
-- booking. A retry with the same key returns the original booking and cannot
-- insert a second session. Package locking, identity checks, capacity checks,
-- and bookings_active_no_overlap from 034_slot_holds.sql remain in force.
--
-- Historical confirmed bookings that match the old manual-payment pattern are
-- not marked paid here. An operator may record manual_payment_confirmed_at
-- only after verifying that the deposit was received.
--
-- This migration does not rewrite package contents or backfill
-- source_booking_id.

alter table public.bookings
  add column if not exists package_session_origin_id uuid;

alter table public.bookings
  add column if not exists package_session_request_id text;

create unique index if not exists bookings_package_session_request_key
  on public.bookings (package_session_origin_id, package_session_request_id)
  where package_session_origin_id is not null
    and package_session_request_id is not null;

create or replace function public.confirm_manual_booking_payment(
  p_booking_id uuid
)
returns timestamptz
language plpgsql
security definer
set search_path = public
as $$
declare
  booking_row public.bookings%rowtype;
  confirmed_at timestamptz;
begin
  if p_booking_id is null then
    raise exception 'Booking is required.';
  end if;

  select * into booking_row
  from public.bookings
  where id = p_booking_id
  for update;

  if booking_row.id is null then
    raise exception 'Booking not found.';
  end if;
  if booking_row.status is distinct from 'confirmed' then
    raise exception 'Only a confirmed booking can record a manual payment.';
  end if;

  confirmed_at := coalesce(booking_row.manual_payment_confirmed_at, now());
  update public.bookings
  set manual_payment_confirmed_at = confirmed_at
  where id = p_booking_id
    and manual_payment_confirmed_at is null;

  select manual_payment_confirmed_at into confirmed_at
  from public.bookings
  where id = p_booking_id;

  if confirmed_at is null then
    raise exception 'Could not record the manual payment.';
  end if;

  return confirmed_at;
end;
$$;

drop function if exists public.book_next_client_package_session(uuid, timestamptz, timestamptz);

create or replace function public.book_next_client_package_session(
  p_origin_booking_id uuid,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_idempotency_key text
)
returns table (
  id uuid,
  manage_token uuid,
  status text,
  client_package_id uuid,
  vendor_id uuid,
  service_id uuid,
  customer_email text
)
language plpgsql
security definer
set search_path = public
as $$
declare
  origin_row public.bookings%rowtype;
  pack_row public.client_packages%rowtype;
  existing_row public.bookings%rowtype;
  reserved_count integer;
  remaining integer;
  email_key text;
  request_key text;
  new_id uuid;
begin
  request_key := trim(coalesce(p_idempotency_key, ''));
  if p_origin_booking_id is null or p_starts_at is null or p_ends_at is null then
    raise exception 'Could not book that session.';
  end if;
  if request_key = '' or char_length(request_key) > 128 then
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
  perform pg_advisory_xact_lock(
    hashtextextended(p_origin_booking_id::text || ':' || request_key, 3)
  );

  select * into existing_row
  from public.bookings
  where package_session_origin_id = p_origin_booking_id
    and package_session_request_id = request_key
  for update;

  if existing_row.id is not null then
    if existing_row.client_package_id is distinct from origin_row.client_package_id
       or existing_row.vendor_id is distinct from origin_row.vendor_id
       or existing_row.service_id is distinct from origin_row.service_id
       or lower(trim(coalesce(existing_row.customer_email, '')))
          is distinct from lower(trim(coalesce(origin_row.customer_email, ''))) then
      raise exception 'Client package identity mismatch.';
    end if;
    if existing_row.status is distinct from 'confirmed' then
      raise exception 'Could not book that session.';
    end if;
    return query
      select
        existing_row.id,
        existing_row.manage_token,
        existing_row.status,
        existing_row.client_package_id,
        existing_row.vendor_id,
        existing_row.service_id,
        existing_row.customer_email;
    return;
  end if;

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

  begin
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
      client_package_id,
      package_session_origin_id,
      package_session_request_id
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
      pack_row.id,
      p_origin_booking_id,
      request_key
    )
    returning bookings.id into new_id;
  exception
    when unique_violation then
      select * into existing_row
      from public.bookings
      where package_session_origin_id = p_origin_booking_id
        and package_session_request_id = request_key;
      if existing_row.id is null then
        raise exception 'Could not book that session.';
      end if;
      if existing_row.status is distinct from 'confirmed'
         or existing_row.client_package_id is distinct from pack_row.id then
        raise exception 'Could not book that session.';
      end if;
      return query
        select
          existing_row.id,
          existing_row.manage_token,
          existing_row.status,
          existing_row.client_package_id,
          existing_row.vendor_id,
          existing_row.service_id,
          existing_row.customer_email;
      return;
  end;

  if new_id is null then
    raise exception 'Could not book that session.';
  end if;

  return query
    select
      b.id,
      b.manage_token,
      b.status,
      b.client_package_id,
      b.vendor_id,
      b.service_id,
      b.customer_email
    from public.bookings b
    where b.id = new_id
      and b.status = 'confirmed'
      and b.client_package_id = pack_row.id;

  if not found then
    raise exception 'Could not book that session.';
  end if;
exception
  when exclusion_violation then
    raise exception 'That time was just taken.';
end;
$$;

revoke all on function public.confirm_manual_booking_payment(uuid) from public;
revoke all on function public.book_next_client_package_session(uuid, timestamptz, timestamptz, text) from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on function public.confirm_manual_booking_payment(uuid) from anon;
    revoke all on function public.book_next_client_package_session(uuid, timestamptz, timestamptz, text) from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on function public.confirm_manual_booking_payment(uuid) from authenticated;
    revoke all on function public.book_next_client_package_session(uuid, timestamptz, timestamptz, text) from authenticated;
  end if;
end $$;
grant execute on function public.confirm_manual_booking_payment(uuid) to service_role;
grant execute on function public.book_next_client_package_session(uuid, timestamptz, timestamptz, text) to service_role;
