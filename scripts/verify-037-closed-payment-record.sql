-- Read-only checks for supabase/migrations/037_closed_payment_record.sql.
-- This script does not change data.

select
  count(*) filter (
    where status = 'paid' and fulfillment_status = 'allocated'
  ) as allocated_paid,
  count(*) filter (
    where status = 'paid' and fulfillment_status = 'cancelled'
  ) as cancelled_paid,
  count(*) filter (
    where status = 'paid' and fulfillment_status is null
  ) as unresolved_paid,
  count(*) filter (
    where fulfillment_status in ('refund_pending', 'refunded', 'resolved')
  ) as terminal_rows
from public.payments;

-- Confirmed bookings with more than one paid non-balance payment need review.
-- A confirmed booking does not prove every associated payment was allocated.
select
  p.booking_id,
  count(*) as paid_rows,
  string_agg(p.stripe_id, ', ' order by p.created_at) as references,
  string_agg(coalesce(p.fulfillment_status, 'NULL'), ', ' order by p.created_at) as fulfillment
from public.payments p
join public.bookings b on b.id = p.booking_id
where p.status = 'paid'
  and p.stripe_id not like 'heldbal_%'
  and b.status in ('confirmed', 'completed', 'no_show')
group by p.booking_id
having count(*) > 1
order by p.booking_id;

select p.stripe_id, p.booking_id, p.provider, p.amount_cents, p.fulfillment_status, b.status, b.cancellation_reason
from public.payments p
left join public.bookings b on b.id = p.booking_id
where p.status = 'paid'
  and p.fulfillment_status in ('cancelled', 'unallocated', 'refund_pending')
order by p.created_at;

select proname, prosecdef
from pg_proc
where proname in (
  'allocate_paid_bookings',
  'record_closed_payment',
  'record_unallocated_payment'
);

select
  has_function_privilege('anon', 'public.record_closed_payment(uuid, text, integer, text)', 'execute') as anon_record_closed,
  has_function_privilege('authenticated', 'public.record_closed_payment(uuid, text, integer, text)', 'execute') as authenticated_record_closed,
  has_function_privilege('service_role', 'public.record_closed_payment(uuid, text, integer, text)', 'execute') as service_record_closed;
