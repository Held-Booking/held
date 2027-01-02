# Payment and cancellation state rules

Held separates payment fulfillment from booking cancellation. `status = cancelled` alone never decides whether a booking can be confirmed again.

## Cancellation reasons

| Reason | Meaning | Late payment may confirm the booking |
| --- | --- | --- |
| `hold_expired` | The unpaid hold window ended | Yes, if the original slot is still free |
| `checkout_expired` | Checkout expired while the booking was still pending | Yes, if the original slot is still free |
| `hold_released` | The customer released the hold | No |
| `checkout_failed` | Checkout could not keep the hold | No |
| `customer` | The customer cancelled | No |
| `vendor` | The professional cancelled | No |
| `series` | The remaining series was cancelled | No |
| `admin` | An administrator cancelled | No |
| `null` on a cancelled row | Historical cancel with no recorded reason | No |

## Payment fulfillment

- `allocated`: the paid booking group was confirmed. Amount, provider, booking id, and payment reference stay unchanged after this point.
- `unallocated`: money was collected and the slot could not be confirmed.
- `cancelled`: a verified payment was recorded and the booking stayed closed. This is not a refund and it does not confirm the booking.
- `refund_pending`, `refunded`, `resolved`: terminal reconciliation states. Retries do not overwrite them.

`cancelled` exists because `allocated` would be false, `unallocated` means a lost slot that a later free window might still recover, and `NULL` is not an auditable recorded outcome. A later free slot must not recover an intentional cancel.

## Retry rules

1. An intentional cancel stays cancelled. A webhook or success-page retry must not confirm it again.
2. A verified payment for a closed cancel is stored as `cancelled` unless the row is already `allocated` or terminal.
3. An allocated payment whose booking was later cancelled stays `allocated`. The booking stays cancelled. This is not reported as an unallocated slot loss.
4. An already allocated payment may still confirm a leftover `pending` series member. It must not confirm a cancelled member.
5. A late payment may recover only a `hold_expired` or `checkout_expired` booking, and only when the slot is free.
6. If another customer already holds the slot, the late payment is recorded as `unallocated`.
7. Underpayment and other permanent booking-payment failures are recorded before the webhook acknowledges them. The booking is not confirmed by that short payment.
8. Held does not refund a closed-cancel payment automatically. An operator reconciles `cancelled` the same way as `unallocated`.

## Webhooks

Stripe and Paystack signature checks stay in place. A retryable HTTP error is returned only when the payment outcome could not be recorded. A successful acknowledgement is returned only after the verified payment outcome is durable.

A verified successful charge that cannot be associated with an existing booking is stored in `orphan_payments` before HTTP 200. That record does not confirm a booking and does not issue a refund. A payment reference has one identity across `payments` and `orphan_payments`. A reference presented with a different booking id, provider, record type, or amount is an integrity error and is not acknowledged as success. If the amount cannot be verified, the webhook returns a retryable error and does not acknowledge the payment. An existing orphan reference is not allocated to a booking.

See `docs/ORPHAN_PAYMENT_RECONCILIATION.md`.
