# Unallocated payment reconciliation

Held records a deposit as `payments.status = paid` even when the slot cannot be confirmed. That outstanding obligation is stored in `payments.fulfillment_status`.

## States

- `allocated`: the paid booking group is confirmed.
- `unallocated`: money was collected and the booking is not confirmed.
- `refund_pending`: an operator requested a refund. This is not a completed refund.
- `refunded`: the provider confirmed the refund. `refund_reference` and `refunded_at` are required.
- `resolved`: the obligation was closed without a refund, for example after a rebook. An audit note is required.

## What Held does not do

The current Paystack and Stripe integrations verify charges and receive webhooks. They do not create refunds. Do not mark a payment `refunded` because a refund was requested.

## Operator process

Use `scripts/reconcile-unallocated-payments.sql` with the service role after `035_paid_unallocated.sql` is applied.

1. List `unallocated` and `refund_pending` rows. Keep the original `stripe_id`, `provider`, `booking_id`, `amount_cents`, and `created_at`.
2. Request the refund in the Paystack or Stripe dashboard.
3. Call `mark_unallocated_refund_pending` so the row stays outstanding.
4. After the provider confirms the refund, call `confirm_unallocated_refund` with the provider refund id and timestamp.
5. If the customer was rebooked instead, call `resolve_unallocated_payment` with a note.

Customers and vendors do not receive these reconciliation fields. Vendor dashboard queries read payment totals only.

Cancellation and retry rules are in `docs/PAYMENT_STATE_TRANSITIONS.md`. Historical `NULL` fulfillment rows are classified by `036_cancellation_safety.sql` and reviewed with `docs/HISTORICAL_PAYMENT_BACKFILL.md`.