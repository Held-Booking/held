-- Exclusive active holds. Run in the Supabase SQL editor after 033_security_locks.sql.
-- Do not run this against production until the preflight query below returns no rows.
--
-- Preflight, read only. First cancel nothing. This query lists live overlaps:
--   select public.expire_stale_holds(); -- skip this during preflight; it writes
--   select a.id, b.id
--   from public.bookings a
--   join public.bookings b
--     on a.vendor_id = b.vendor_id
--    and a.id < b.id
--    and tstzrange(a.starts_at, a.ends_at, '[)') && tstzrange(b.starts_at, b.ends_at, '[)')
--   where (
--     a.status = 'confirmed'
--     or (a.status = 'pending' and coalesce(a.hold_until, a.created_at + interval '45 minutes') > now())
--   )
--   and (
--     b.status = 'confirmed'
--     or (b.status = 'pending' and coalesce(b.hold_until, b.created_at + interval '45 minutes') > now())
--   );
--
-- Pending holds cannot use hold_until > now() in the exclusion predicate,
-- because that predicate is time-dependent and cannot be indexed safely.
-- Expired holds are cancelled first. Cancelled rows leave the constraint.

create extension if not exists btree_gist;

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

create or replace function public.expire_stale_holds_before_write()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status in ('pending', 'confirmed') then
    update public.bookings
    set status = 'cancelled'
    where vendor_id = new.vendor_id
      and status = 'pending'
      and id is distinct from new.id
      and coalesce(hold_until, created_at + interval '45 minutes') <= now();
  end if;
  return new;
end;
$$;

revoke all on function public.expire_stale_holds_before_write() from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on function public.expire_stale_holds_before_write() from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on function public.expire_stale_holds_before_write() from authenticated;
  end if;
end $$;

drop trigger if exists expire_stale_holds_before_write on public.bookings;
create trigger expire_stale_holds_before_write
  before insert or update of status, starts_at, ends_at, vendor_id
  on public.bookings
  for each row
  execute function public.expire_stale_holds_before_write();

-- Release expired holds before the constraint is added. Confirmed rows stay.
select public.expire_stale_holds();

do $$
begin
  if exists (
    select 1
    from public.bookings a
    join public.bookings b
      on a.vendor_id = b.vendor_id
     and a.id < b.id
     and a.status in ('pending', 'confirmed')
     and b.status in ('pending', 'confirmed')
     and tstzrange(a.starts_at, a.ends_at, '[)') && tstzrange(b.starts_at, b.ends_at, '[)')
  ) then
    raise exception 'Active booking holds still overlap. Resolve those rows before adding bookings_active_no_overlap.';
  end if;
end $$;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'bookings_active_no_overlap'
  ) then
    alter table public.bookings
      add constraint bookings_active_no_overlap
      exclude using gist (
        vendor_id with =,
        tstzrange(starts_at, ends_at, '[)') with &&
      )
      where (status in ('pending', 'confirmed'));
  end if;
end $$;
