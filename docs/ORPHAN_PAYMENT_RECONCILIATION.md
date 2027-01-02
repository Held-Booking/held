# Orphan payment reconciliation

A verified successful Stripe or Paystack charge is stored even when Held cannot attach it to an existing booking.

`payments.booking_id` requires a booking row. `orphan_payments` does not. The orphan row stores:

- provider
- unique provider reference
- verified amount
- booking id and metadata when the webhook supplied them
- reconciliation status

Recording an orphan payment does not confirm a booking and does not issue a refund.

`payment_reference_identity` is the canonical identity for a provider reference. The same reference cannot exist in both `payments` and `orphan_payments`. An existing orphan reference is not allocated automatically. An existing normal payment reference is not registered as an orphan. A repeated reference must present the original amount. A different amount is an integrity error and does not change the stored amount.

## When a charge becomes an orphan

- Paystack `charge.success` with `status=success` and no extractable booking id, and the event is not a Held plan payment
- Stripe `checkout.session.completed` or `async_payment_succeeded` with a paid session and no booking metadata
- A verified successful charge whose booking id does not match an existing booking row

A successful acknowledgement is returned only after the orphan row exists.

## Operator process

Use the service role. `anon` and `authenticated` cannot read or write `orphan_payments`.

1. List `open` and `refund_pending` orphan rows.
2. Keep the original provider, reference, amount, booking id, and metadata.
3. Match the charge in the provider dashboard.
4. If the booking can be identified later, reconcile it manually. Do not confirm a cancelled booking from the orphan row alone.
5. Call `resolve_orphan_payment` with an audit note when the charge is otherwise settled.
6. Do not mark a refund until the provider confirms it.

Repeated webhook delivery keeps the original amount, provider, booking id, and metadata.
