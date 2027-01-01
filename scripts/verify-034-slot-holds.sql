-- Read-only checks for supabase/migrations/034_slot_holds.sql.
-- Run in the Supabase SQL editor. This script does not change data.

select conname, pg_get_constraintdef(oid)
from pg_constraint
where conname in ('bookings_confirmed_no_overlap', 'bookings_active_no_overlap');

select tgname
from pg_trigger
where tgname = 'expire_stale_holds_before_write'
  and not tgisinternal;

-- Live overlaps among pending and confirmed rows. Expect zero rows after 034.
select a.id as left_id, b.id as right_id, a.vendor_id, a.status as left_status, b.status as right_status
from public.bookings a
join public.bookings b
  on a.vendor_id = b.vendor_id
 and a.id < b.id
 and a.status in ('pending', 'confirmed')
 and b.status in ('pending', 'confirmed')
 and tstzrange(a.starts_at, a.ends_at, '[)') && tstzrange(b.starts_at, b.ends_at, '[)');
