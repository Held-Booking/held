-- Launch hardening: no overlapping confirmed bookings, expire dead holds,
-- and keep Apple CalDAV secrets off authenticated/anon reads.

create extension if not exists btree_gist;

-- Confirmed bookings for one vendor cannot overlap in time.
do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'bookings_confirmed_no_overlap'
  ) then
    alter table public.bookings
      add constraint bookings_confirmed_no_overlap
      exclude using gist (
        vendor_id with =,
        tstzrange(starts_at, ends_at, '[)') with &&
      )
      where (status = 'confirmed');
  end if;
end $$;

-- Cancel pending holds whose hold_until (or created_at + 45m) has passed.
create or replace function public.expire_stale_holds()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  n integer;
begin
  update public.bookings
  set status = 'cancelled'
  where status = 'pending'
    and coalesce(hold_until, created_at + interval '45 minutes') <= now();
  get diagnostics n = row_count;
  return n;
end;
$$;

revoke all on function public.expire_stale_holds() from public;
grant execute on function public.expire_stale_holds() to service_role;

-- Apple CalDAV columns must never be readable by anon/authenticated.
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'profiles'
      and column_name = 'apple_caldav_password'
  ) then
    revoke select (
      apple_caldav_user,
      apple_caldav_password,
      apple_caldav_url
    ) on public.profiles from anon, authenticated;
  end if;
exception when undefined_column then
  null;
end $$;
