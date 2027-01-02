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
- `refund_pending`, `refunded`, `resolved`: terminal reconciliation states. Retries do not overwrite them.

## Retry rules

1. An intentional cancel stays cancelled. A webhook or success-page retry must not confirm it again.
2. An allocated payment whose booking was later cancelled stays `allocated`. The booking stays cancelled. This is not reported as an unallocated slot loss.
3. An already allocated payment may still confirm a leftover `pending` series member. It must not confirm a cancelled member.
4. A late payment may recover only a `hold_expired` or `checkout_expired` booking, and only when the slot is free.
5. If another customer already holds the slot, the late payment is recorded as `unallocated`.

## Webhooks

Stripe and Paystack signature checks stay in place. A retryable HTTP error is returned only when the payment outcome could not be recorded. A permanent recorded outcome, including a cancelled booking or an unallocated payment, is acknowledged without asking the provider to invent a new charge.
