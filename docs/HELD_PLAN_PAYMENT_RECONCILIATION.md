# Held plan payment reconciliation

A verified successful Paystack Held plan charge is stored even when Held cannot activate a vendor plan.

`held_plan_payments` stores:

- provider
- unique provider reference
- verified amount
- intended vendor id when it can be read from plan metadata or a stored Paystack customer code
- plan interval and tier when the amount matches a Held plan
- outcome: `pending`, `activated`, or `unresolved`
- reconciliation status

Recording a plan payment does not activate a plan by itself and does not issue a refund.

`payment_reference_identity` remains the canonical identity for a provider reference. The same reference cannot exist in `payments`, `orphan_payments`, and `held_plan_payments`. For `record_kind = plan`, `booking_id` stores the vendor id. A repeated reference must present the original provider, vendor, and amount.

## When a plan charge is unresolved

- The charge amount does not match a Held plan
- Vendor id metadata is missing and no stored Paystack customer code maps to one vendor
- The intended vendor id does not match an existing profile

A successful acknowledgement is returned only after the unresolved row exists.

## Operator process

Use the service role. `anon` and `authenticated` cannot read or write `held_plan_payments`.

1. List `open` rows with `outcome = unresolved`.
2. Keep the original provider, reference, amount, vendor id, and metadata.
3. Match the charge in the Paystack dashboard.
4. Validate the original payment and vendor identity before any manual plan change.
5. Do not activate a plan from the stored row alone, and do not activate a different vendor.
6. Do not mark a refund until the provider confirms it.

Repeated webhook delivery keeps the original amount, provider, vendor id, and metadata. A matching retry of an activated plan payment does not extend the plan again.
