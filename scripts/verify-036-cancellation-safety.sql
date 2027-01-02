-- Read-only checks for supabase/migrations/036_cancellation_safety.sql.
-- This script does not change data.

select column_name
from information_schema.columns
where table_schema = 'public'
  and table_name = 'bookings'
  and column_name = 'cancellation_reason';

select
  count(*) filter (
    where status = 'paid' and fulfillment_status = 'allocated'
  ) as allocated_paid,
  count(*) filter (
    where status = 'paid' and fulfillment_status is null
  ) as unresolved_paid,
  count(*) filter (
    where fulfillment_status in ('refund_pending', 'refunded', 'resolved')
  ) as terminal_rows
from public.payments;

select p.stripe_id, p.booking_id, p.provider, p.amount_cents, p.fulfillment_status, b.status, b.cancellation_reason
from public.payments p
left join public.bookings b on b.id = p.booking_id
where p.status = 'paid'
  and p.fulfillment_status is null
order by p.created_at;

select proname, prosecdef
from pg_proc
where proname in ('allocate_paid_bookings', 'expire_stale_holds', 'expire_stale_holds_before_write');

select
  has_function_privilege('anon', 'public.expire_stale_holds_before_write()', 'execute') as anon_trigger_execute,
  has_function_privilege('authenticated', 'public.expire_stale_holds_before_write()', 'execute') as authenticated_trigger_execute;
