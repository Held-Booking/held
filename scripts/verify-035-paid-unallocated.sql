-- Read-only checks for supabase/migrations/035_paid_unallocated.sql.
-- This script does not change data.

select column_name
from information_schema.columns
where table_schema = 'public'
  and table_name = 'payments'
  and column_name in (
    'fulfillment_status',
    'refund_reference',
    'refund_requested_at',
    'refunded_at',
    'reconciliation_note'
  );

select proname, prosecdef
from pg_proc
where proname in (
  'allocate_paid_bookings',
  'record_unallocated_payment',
  'mark_unallocated_refund_pending',
  'confirm_unallocated_refund',
  'resolve_unallocated_payment'
);

select stripe_id, booking_id, provider, amount_cents, status, fulfillment_status, created_at
from public.payments
where fulfillment_status in ('unallocated', 'refund_pending');
