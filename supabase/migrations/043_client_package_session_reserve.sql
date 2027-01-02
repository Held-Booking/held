-- Explicit later-session association for an existing client package.
-- Run after 042_client_package_booking_unique.sql.
-- Do not apply to production until Stage 3.9 is independently reviewed.
--
-- A later session booking may use a package only when bookings.client_package_id
-- already names that package. Matching vendor, service, and email is not enough.
-- This function locks the package, checks identity, and refuses the link when
-- confirmed bookings would exceed remaining sessions.
--
-- This migration does not attach packages, rewrite package contents, or
-- backfill source_booking_id.

create or replace function public.reserve_client_package_for_booking(
  p_booking_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  booking_row public.bookings%rowtype;
  pack_row public.client_packages%rowtype;
  reserved_count integer;
  remaining integer;
  email_key text;
begin
  if p_booking_id is null then
    raise exception 'Booking is required.';
  end if;

  select * into booking_row
  from public.bookings
  where id = p_booking_id
  for update;

  if booking_row.id is null then
    raise exception 'Could not reserve the client package.';
  end if;
  if booking_row.client_package_id is null then
    raise exception 'Client package identity mismatch.';
  end if;
  if booking_row.status is distinct from 'confirmed' then
    raise exception 'Could not reserve the client package.';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(booking_row.client_package_id::text, 2));

  select * into pack_row
  from public.client_packages
  where id = booking_row.client_package_id
  for update;

  if pack_row.id is null then
    raise exception 'Could not reserve the client package.';
  end if;

  email_key := lower(trim(coalesce(booking_row.customer_email, '')));
  if pack_row.vendor_id is distinct from booking_row.vendor_id
     or pack_row.service_id is distinct from booking_row.service_id
     or lower(trim(pack_row.customer_email)) is distinct from email_key
     or email_key = '' then
    raise exception 'Client package identity mismatch.';
  end if;
  if pack_row.status is distinct from 'active' then
    raise exception 'Could not reserve the client package.';
  end if;

  select count(*) into reserved_count
  from public.bookings
  where client_package_id = pack_row.id
    and status = 'confirmed';

  remaining := pack_row.total_sessions - pack_row.used_sessions - reserved_count;
  if remaining < 0 then
    raise exception 'No sessions left to book.';
  end if;

  return pack_row.id;
end;
$$;

revoke all on function public.reserve_client_package_for_booking(uuid) from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on function public.reserve_client_package_for_booking(uuid) from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on function public.reserve_client_package_for_booking(uuid) from authenticated;
  end if;
end $$;
grant execute on function public.reserve_client_package_for_booking(uuid) to service_role;
