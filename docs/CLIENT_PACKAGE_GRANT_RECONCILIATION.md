# Client package grant reconciliation

A paid multi-session booking can grant one client package. `client_packages.source_booking_id` stores the booking that granted the package. A unique index on that column prevents a second package for the same booking.

Later session bookings may share `bookings.client_package_id`. That column is not unique. A later booking uses a package only when that link is already stored. Matching vendor, service, and email does not attach a package.

Apply `043_client_package_session_reserve.sql` after `042_client_package_booking_unique.sql`.
Apply `044_atomic_package_session_booking.sql` after `043_client_package_session_reserve.sql`.
Apply `045_idempotent_package_session_booking.sql` after `044_atomic_package_session_booking.sql`.
A later session is created by `book_next_client_package_session()`. A repeated request with the same origin booking and idempotency key returns the original booking.
A new package requires a paid payment record or `bookings.manual_payment_confirmed_at`.
A positive `deposit_cents` value alone cannot grant a package. Historical bookings that match the old manual-payment pattern are not marked paid automatically.

This stage does not delete, merge, or rewrite existing packages.

## Read-only inspection

Run these queries before applying `042_client_package_booking_unique.sql`.

```sql
select p.id, p.vendor_id, p.service_id, p.customer_email, p.status, p.created_at
from public.client_packages p
where not exists (
  select 1 from public.bookings b where b.client_package_id = p.id
)
order by p.created_at;

select vendor_id, service_id, lower(customer_email) as customer_email, count(*) as package_count
from public.client_packages
group by 1, 2, 3
having count(*) > 1
order by package_count desc, vendor_id, customer_email;

select b.id, b.vendor_id, b.service_id, b.customer_email, b.status
from public.bookings b
join public.services s on s.id = b.service_id
where b.status = 'confirmed'
  and b.client_package_id is null
  and coalesce(s.session_count, 1) >= 2;
```

Repeated packages for the same customer can be legitimate later purchases. Unreferenced packages need operator review because the old grant path could insert a package and lose the booking link during a race.

## Reconciliation plan

1. Keep every existing `client_packages` row.
2. Match packages to provider payments and booking history.
3. Leave `source_booking_id` null on historical rows unless the granting booking is proven.
4. If two packages clearly came from the same booking, keep both rows, leave the booking attached to the package already stored on it, and record the extra package for manual review.
5. Do not apply the migration to production until that review is done.

## Historical manual-payment candidates

These rows are candidates for review. The query is read-only. Matching this pattern does not prove the deposit was received.

```sql
select
  b.id as booking_id,
  b.vendor_id,
  b.deposit_cents,
  b.created_at,
  b.status,
  b.hold_token is null as no_hold_token,
  b.series_id,
  b.client_package_id,
  b.manual_payment_confirmed_at,
  (
    select count(*) from public.payments p where p.booking_id = b.id
  ) as payment_count,
  (
    select count(*)
    from public.payments p
    where p.booking_id = b.id
      and p.status = 'paid'
      and (p.fulfillment_status is null or p.fulfillment_status = 'allocated')
  ) as paid_payment_count
from public.bookings b
where b.status = 'confirmed'
  and coalesce(b.deposit_cents, 0) > 0
  and b.manual_payment_confirmed_at is null
  and not exists (
    select 1 from public.payments p where p.booking_id = b.id
  )
order by b.created_at, b.id;
```

After an operator verifies that the deposit was received, record the confirmation explicitly. Do not update every candidate.

```sql
select public.confirm_manual_booking_payment('booking-id-here');
```

Then grant the package only through the normal paid-booking path:

```sql
select public.grant_client_package_for_booking('booking-id-here');
```

`confirm_manual_booking_payment()` is limited to `service_role`. New dashboard bookings still store `manual_payment_confirmed_at` when the vendor marks the deposit paid.

## After apply

```sql
select column_name
from information_schema.columns
where table_schema = 'public'
  and table_name = 'client_packages'
  and column_name = 'source_booking_id';

select indexname, indexdef
from pg_indexes
where tablename = 'client_packages'
  and indexname = 'client_packages_source_booking_id_key';
```
