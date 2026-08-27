-- Pending checkout hold is 45 minutes from hold_until, not only created_at.
-- Extend resets hold_until. Run in Supabase SQL editor if it is not applied yet.

alter table public.bookings
  add column if not exists hold_until timestamptz;

alter table public.bookings
  add column if not exists notes text;

update public.bookings
set hold_until = created_at + interval '45 minutes'
where status = 'pending'
  and hold_until is null;

create or replace function public.busy_windows_for(
  p_vendor uuid,
  p_from timestamptz,
  p_to timestamptz
)
returns table (starts_at timestamptz, ends_at timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select b.starts_at, b.ends_at
  from public.bookings b
  where b.vendor_id = p_vendor
    and b.starts_at < p_to
    and b.ends_at > p_from
    and (
      b.status = 'confirmed'
      or (
        b.status = 'pending'
        and coalesce(b.hold_until, b.created_at + interval '45 minutes') > now()
      )
    )
  union all
  select t.starts_at, t.ends_at
  from public.time_blocks t
  where t.vendor_id = p_vendor
    and t.starts_at < p_to
    and t.ends_at > p_from;
$$;
