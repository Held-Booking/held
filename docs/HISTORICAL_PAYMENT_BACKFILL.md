# Historical payment backfill

`035_paid_unallocated.sql` adds `payments.fulfillment_status` and leaves existing rows `NULL`. `036_cancellation_safety.sql` and `037_closed_payment_record.sql` classify only the rows whose payment-to-booking relationship can be established confidently.

One booking can have more than one payment row. `payments.stripe_id` is unique. `payments.booking_id` is not. A confirmed booking does not prove that every paid row on that booking was the allocating charge.

## What 036 and 037 mark allocated

A paid payment is marked `allocated` only when all of these are true:

- `fulfillment_status` is `NULL`
- the linked booking status is `confirmed`, `completed`, or `no_show`
- the reference is not a balance payment (`heldbal_...`)
- and either:
  - the reference is the Paystack deposit for that booking, `held_` plus the booking id without dashes, or
  - it is the booking's only paid non-balance payment

The backfill does not change `stripe_id`, `booking_id`, `provider`, or `amount_cents`.

## What stays unresolved

These paid rows stay `fulfillment_status = NULL`:

- the booking is `cancelled`
- the booking is still `pending`
- the booking row is missing
- the payment is a balance charge
- the booking has more than one paid non-balance payment and this reference is not the Paystack deposit
- the payment is already `refund_pending`, `refunded`, `resolved`, `allocated`, `unallocated`, or `cancelled`

A cancelled historical booking is not treated as recoverable. There is no reliable record of whether it expired or was cancelled on purpose.

If 036 was applied before this tighter rule, 037 does not downgrade rows already marked `allocated`. Review confirmed bookings that have more than one paid payment with `scripts/verify-037-closed-payment-record.sql`.

## Verification

Run `scripts/verify-036-cancellation-safety.sql` after 036 and `scripts/verify-037-closed-payment-record.sql` after 037. They report:

- how many paid rows were classified `allocated`
- how many paid rows remain unresolved
- whether any refund or terminal row changed
- confirmed bookings with more than one paid payment

## Unresolved review

1. List paid rows with `fulfillment_status IS NULL`.
2. Keep the original reference, provider, amount, and booking id.
3. If the booking is confirmed, completed, or no-show, mark a payment `allocated` only after checking that this specific reference paid that booking and that the booking was not later cancelled.
4. If the booking has several paid references, do not mark every row `allocated` from the booking status alone.
5. If the booking is cancelled and the cancel reason is unknown, do not confirm the booking again. Record the payment as `cancelled` only after a verified payment is known, then review the provider dashboard before any refund.
6. If the booking is a `hold_expired` or `checkout_expired` hold and the slot is free, a verified late payment may be allocated by the normal fulfillment path.
7. Do not mark a payment `refunded` until the provider confirms the refund id and timestamp.
