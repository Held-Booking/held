-- Read-only checks for supabase/migrations/035_paid_unallocated.sql.
-- This script does not change data.

select column_name
from information_schema.columns
where table_schema = 'public'
  and table_name = 'payments'
  and column_name = 'fulfillment_status';

select proname, prosecdef
from pg_proc
where proname = 'allocate_paid_bookings';

select stripe_id, booking_id, status, fulfillment_status, amount_cents
from public.payments
where fulfillment_status = 'unallocated';
