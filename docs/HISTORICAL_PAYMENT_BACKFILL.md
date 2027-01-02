# Historical payment backfill

`035_paid_unallocated.sql` adds `payments.fulfillment_status` and leaves existing rows `NULL`. `036_cancellation_safety.sql` classifies only the rows whose allocation can be established from the current booking.

## What 036 marks allocated

A paid payment is marked `allocated` only when all of these are true:

- `fulfillment_status` is `NULL`
- the linked booking status is `confirmed`, `completed`, or `no_show`

The backfill does not change `stripe_id`, `booking_id`, `provider`, or `amount_cents`.

## What 036 leaves unresolved

These paid rows stay `fulfillment_status = NULL`:

- the booking is `cancelled`
- the booking is still `pending`
- the booking row is missing
- the payment is already `refund_pending`, `refunded`, `resolved`, `allocated`, or `unallocated`

A cancelled historical booking is not treated as recoverable. There is no reliable record of whether it expired or was cancelled on purpose.

## Verification

Run `scripts/verify-036-cancellation-safety.sql` after 036. It reports:

- how many paid rows were classified `allocated`
- how many paid rows remain unresolved
- whether any refund or terminal row changed

## Unresolved review

1. List paid rows with `fulfillment_status IS NULL`.
2. Keep the original reference, provider, amount, and booking id.
3. If the booking is confirmed, completed, or no-show, mark the payment `allocated` only after checking that the booking was not later cancelled.
4. If the booking is cancelled and the cancel reason is unknown, do not confirm the booking again. Review the provider dashboard before any refund.
5. If the booking is a `hold_expired` or `checkout_expired` hold and the slot is free, a verified late payment may be allocated by the normal fulfillment path.
6. Do not mark a payment `refunded` until the provider confirms the refund id and timestamp.
