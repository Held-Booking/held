-- Global payment-reference identity across payments and orphan_payments.
-- Run after 038_orphan_payment_identity.sql.
-- Do not apply to production until Stage 3.3 is independently reviewed.
--
-- One provider reference has one canonical identity. The identity row is
-- claimed under a transaction advisory lock and a primary-key insert, so
-- concurrent normal-payment and orphan-payment writes cannot both succeed.

create table if not exists public.payment_reference_identity (
  provider_reference text primary key,
  provider text not null,
  booking_id uuid,
  record_kind text not null,
  amount_cents integer not null,
  created_at timestamptz not null default now(),
  constraint payment_reference_identity_kind_check
    check (record_kind in ('payment', 'orphan'))
);

comment on table public.payment_reference_identity is
  'Canonical identity for a provider payment reference. A reference may belong to payments or orphan_payments, not both.';

alter table public.payment_reference_identity enable row level security;

revoke all on table public.payment_reference_identity from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on table public.payment_reference_identity from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on table public.payment_reference_identity from authenticated;
  end if;
end $$;
grant select, insert on table public.payment_reference_identity to service_role;

do $$
begin
  if exists (
    select 1
    from public.payments p
    join public.orphan_payments o on o.provider_reference = p.stripe_id
    where p.stripe_id is not null
  ) then
    raise exception 'Payment identity mismatch.';
  end if;
end $$;

insert into public.payment_reference_identity (
  provider_reference,
  provider,
  booking_id,
  record_kind,
  amount_cents
)
select
  p.stripe_id,
  p.provider,
  p.booking_id,
  'payment',
  p.amount_cents
from public.payments p
where p.stripe_id is not null
on conflict (provider_reference) do nothing;

insert into public.payment_reference_identity (
  provider_reference,
  provider,
  booking_id,
  record_kind,
  amount_cents
)
select
  o.provider_reference,
  o.provider,
  o.booking_id,
  'orphan',
  o.amount_cents
from public.orphan_payments o
on conflict (provider_reference) do nothing;

create or replace function public.claim_payment_reference_identity(
  p_reference text,
  p_provider text,
  p_booking_id uuid,
  p_record_kind text,
  p_amount_cents integer
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  existing_provider text;
  existing_booking uuid;
  existing_kind text;
begin
  if p_reference is null or length(trim(p_reference)) = 0 then
    raise exception 'Payment reference is required.';
  end if;
  if p_provider is null or length(trim(p_provider)) = 0 then
    raise exception 'Payment provider is required.';
  end if;
  if p_record_kind not in ('payment', 'orphan') then
    raise exception 'Payment identity mismatch.';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_reference, 0));

  if p_record_kind = 'orphan' and exists (
    select 1 from public.payments where stripe_id = p_reference
  ) then
    raise exception 'Payment identity mismatch.';
  end if;
  if p_record_kind = 'payment' and exists (
    select 1 from public.orphan_payments where provider_reference = p_reference
  ) then
    raise exception 'Payment identity mismatch.';
  end if;

  select provider, booking_id, record_kind
    into existing_provider, existing_booking, existing_kind
  from public.payment_reference_identity
  where provider_reference = p_reference
  for update;

  if existing_kind is not null then
    if existing_kind is distinct from p_record_kind
       or existing_provider is distinct from p_provider
       or existing_booking is distinct from p_booking_id then
      raise exception 'Payment identity mismatch.';
    end if;
    return;
  end if;

  begin
    insert into public.payment_reference_identity (
      provider_reference,
      provider,
      booking_id,
      record_kind,
      amount_cents
    )
    values (
      p_reference,
      p_provider,
      p_booking_id,
      p_record_kind,
      greatest(coalesce(p_amount_cents, 0), 0)
    );
  exception
    when unique_violation then
      select provider, booking_id, record_kind
        into existing_provider, existing_booking, existing_kind
      from public.payment_reference_identity
      where provider_reference = p_reference
      for update;
      if existing_kind is distinct from p_record_kind
         or existing_provider is distinct from p_provider
         or existing_booking is distinct from p_booking_id then
        raise exception 'Payment identity mismatch.';
      end if;
  end;
end;
$$;

create or replace function public.enforce_payment_reference_identity()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_table_name = 'payments' then
    if new.stripe_id is null or length(trim(new.stripe_id)) = 0 then
      return new;
    end if;
    if tg_op = 'UPDATE' then
      if new.stripe_id is distinct from old.stripe_id
         or new.provider is distinct from old.provider
         or new.booking_id is distinct from old.booking_id
         or new.amount_cents is distinct from old.amount_cents then
        raise exception 'Payment identity mismatch.';
      end if;
      return new;
    end if;
    perform public.claim_payment_reference_identity(
      new.stripe_id,
      new.provider,
      new.booking_id,
      'payment',
      new.amount_cents
    );
    return new;
  end if;

  if tg_op = 'UPDATE' then
    if new.provider_reference is distinct from old.provider_reference
       or new.provider is distinct from old.provider
       or new.booking_id is distinct from old.booking_id
       or new.amount_cents is distinct from old.amount_cents then
      raise exception 'Payment identity mismatch.';
    end if;
    return new;
  end if;

  perform public.claim_payment_reference_identity(
    new.provider_reference,
    new.provider,
    new.booking_id,
    'orphan',
    new.amount_cents
  );
  return new;
end;
$$;

drop trigger if exists payments_reference_identity on public.payments;
create trigger payments_reference_identity
before insert or update of stripe_id, provider, booking_id, amount_cents
on public.payments
for each row
execute function public.enforce_payment_reference_identity();

drop trigger if exists orphan_payments_reference_identity on public.orphan_payments;
create trigger orphan_payments_reference_identity
before insert or update of provider_reference, provider, booking_id, amount_cents
on public.orphan_payments
for each row
execute function public.enforce_payment_reference_identity();

create or replace function public.assert_reference_not_orphan(p_reference text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  existing_kind text;
begin
  if p_reference is null or length(trim(p_reference)) = 0 then
    raise exception 'Payment reference is required.';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_reference, 0));
  select record_kind into existing_kind
  from public.payment_reference_identity
  where provider_reference = p_reference;
  if existing_kind = 'orphan' then
    raise exception 'Payment identity mismatch.';
  end if;
  if exists (
    select 1 from public.orphan_payments where provider_reference = p_reference
  ) then
    raise exception 'Payment identity mismatch.';
  end if;
end;
$$;

create or replace function public.record_orphan_payment(
  p_provider text,
  p_reference text,
  p_amount_cents integer,
  p_booking_id uuid,
  p_metadata jsonb
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  existing_provider text;
  existing_booking uuid;
  existing_status text;
  existing_kind text;
begin
  if p_reference is null or length(trim(p_reference)) = 0 then
    raise exception 'Payment reference is required.';
  end if;
  if p_provider is null or length(trim(p_provider)) = 0 then
    raise exception 'Payment provider is required.';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_reference, 0));

  if exists (
    select 1 from public.payments where stripe_id = p_reference
  ) then
    raise exception 'Payment identity mismatch.';
  end if;

  select record_kind, provider, booking_id
    into existing_kind, existing_provider, existing_booking
  from public.payment_reference_identity
  where provider_reference = p_reference
  for update;

  if existing_kind = 'payment' then
    raise exception 'Payment identity mismatch.';
  end if;
  if existing_kind = 'orphan' then
    if existing_provider is distinct from p_provider
       or existing_booking is distinct from p_booking_id then
      raise exception 'Payment identity mismatch.';
    end if;
  end if;

  select provider, booking_id, reconciliation_status
    into existing_provider, existing_booking, existing_status
  from public.orphan_payments
  where provider_reference = p_reference
  for update;

  if existing_status is not null then
    if existing_provider is distinct from p_provider
       or existing_booking is distinct from p_booking_id then
      raise exception 'Payment identity mismatch.';
    end if;
    return existing_status;
  end if;

  insert into public.orphan_payments (
    provider,
    provider_reference,
    amount_cents,
    booking_id,
    metadata,
    reconciliation_status
  )
  values (
    p_provider,
    p_reference,
    greatest(coalesce(p_amount_cents, 0), 0),
    p_booking_id,
    p_metadata,
    'open'
  )
  on conflict (provider_reference) do nothing;

  select provider, booking_id, reconciliation_status
    into existing_provider, existing_booking, existing_status
  from public.orphan_payments
  where provider_reference = p_reference
  for update;

  if existing_status is null then
    raise exception 'Could not record the orphan payment.';
  end if;
  if existing_provider is distinct from p_provider
     or existing_booking is distinct from p_booking_id then
    raise exception 'Payment identity mismatch.';
  end if;

  return existing_status;
end;
$$;

create or replace function public.record_closed_payment(
  p_booking_id uuid,
  p_reference text,
  p_amount_cents integer,
  p_provider text
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  existing_status text;
  existing_booking uuid;
  existing_provider text;
begin
  if p_reference is null or length(trim(p_reference)) = 0 then
    raise exception 'Payment reference is required.';
  end if;
  if p_booking_id is null then
    raise exception 'Booking is required.';
  end if;

  perform public.assert_reference_not_orphan(p_reference);

  select fulfillment_status, booking_id, provider
    into existing_status, existing_booking, existing_provider
  from public.payments
  where stripe_id = p_reference
  for update;

  if existing_booking is not null then
    if existing_booking is distinct from p_booking_id
       or existing_provider is distinct from p_provider then
      raise exception 'Payment identity mismatch.';
    end if;
  end if;

  if existing_status in (
    'refund_pending',
    'refunded',
    'resolved',
    'allocated',
    'cancelled'
  ) then
    return existing_status;
  end if;

  insert into public.payments (
    booking_id,
    stripe_id,
    amount_cents,
    status,
    provider,
    fulfillment_status
  )
  values (
    p_booking_id,
    p_reference,
    greatest(coalesce(p_amount_cents, 0), 0),
    'paid',
    p_provider,
    'cancelled'
  )
  on conflict (stripe_id) do update
    set status = 'paid',
        fulfillment_status = 'cancelled'
    where public.payments.booking_id is not distinct from p_booking_id
      and public.payments.provider is not distinct from p_provider
      and (
        public.payments.fulfillment_status is null
        or public.payments.fulfillment_status = 'unallocated'
      );

  select fulfillment_status, booking_id, provider
    into existing_status, existing_booking, existing_provider
  from public.payments
  where stripe_id = p_reference;

  if existing_booking is distinct from p_booking_id
     or existing_provider is distinct from p_provider then
    raise exception 'Payment identity mismatch.';
  end if;

  return existing_status;
end;
$$;

create or replace function public.record_unallocated_payment(
  p_booking_id uuid,
  p_reference text,
  p_amount_cents integer,
  p_provider text
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  existing_status text;
  existing_booking uuid;
  existing_provider text;
begin
  if p_reference is null or length(trim(p_reference)) = 0 then
    raise exception 'Payment reference is required.';
  end if;
  if p_booking_id is null then
    raise exception 'Booking is required.';
  end if;

  perform public.assert_reference_not_orphan(p_reference);

  select fulfillment_status, booking_id, provider
    into existing_status, existing_booking, existing_provider
  from public.payments
  where stripe_id = p_reference
  for update;

  if existing_booking is not null then
    if existing_booking is distinct from p_booking_id
       or existing_provider is distinct from p_provider then
      raise exception 'Payment identity mismatch.';
    end if;
  end if;

  if existing_status in (
    'refund_pending',
    'refunded',
    'resolved',
    'allocated',
    'cancelled'
  ) then
    return existing_status;
  end if;

  insert into public.payments (
    booking_id,
    stripe_id,
    amount_cents,
    status,
    provider,
    fulfillment_status
  )
  values (
    p_booking_id,
    p_reference,
    greatest(coalesce(p_amount_cents, 0), 0),
    'paid',
    p_provider,
    'unallocated'
  )
  on conflict (stripe_id) do update
    set status = 'paid',
        fulfillment_status = 'unallocated'
    where public.payments.booking_id is not distinct from p_booking_id
      and public.payments.provider is not distinct from p_provider
      and (
        public.payments.fulfillment_status is null
        or public.payments.fulfillment_status = 'unallocated'
      );

  select fulfillment_status, booking_id, provider
    into existing_status, existing_booking, existing_provider
  from public.payments
  where stripe_id = p_reference;

  if existing_booking is distinct from p_booking_id
     or existing_provider is distinct from p_provider then
    raise exception 'Payment identity mismatch.';
  end if;

  return existing_status;
end;
$$;

create or replace function public.allocate_paid_bookings(
  p_booking_ids uuid[],
  p_reference text,
  p_amount_cents integer,
  p_provider text,
  p_primary_booking uuid
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  booking_id uuid;
  current_status text;
  current_vendor uuid;
  current_hold text;
  current_series uuid;
  current_reason text;
  primary_vendor uuid;
  primary_hold text;
  primary_series uuid;
  existing_fulfillment text;
  existing_amount integer;
  existing_provider text;
  existing_booking uuid;
  confirmed_count integer := 0;
  updated_count integer := 0;
  needed integer;
  vendor_count integer;
  closed_cancel boolean := false;
  payment_allocated boolean := false;
begin
  if p_reference is null or length(trim(p_reference)) = 0 then
    raise exception 'Payment reference is required.';
  end if;
  if p_booking_ids is null or array_length(p_booking_ids, 1) is null then
    raise exception 'Booking group is required.';
  end if;
  if p_primary_booking is null then
    raise exception 'Primary booking is required.';
  end if;

  perform public.assert_reference_not_orphan(p_reference);

  select p.fulfillment_status, p.amount_cents, p.provider, p.booking_id
    into existing_fulfillment, existing_amount, existing_provider, existing_booking
  from public.payments p
  where p.stripe_id = p_reference
  for update;

  if existing_booking is not null then
    if existing_booking is distinct from p_primary_booking
       or existing_provider is distinct from p_provider then
      raise exception 'Payment identity mismatch.';
    end if;
  end if;

  if existing_fulfillment in ('refund_pending', 'refunded', 'resolved') then
    return existing_fulfillment;
  end if;

  payment_allocated := existing_fulfillment is not distinct from 'allocated';
  needed := array_length(p_booking_ids, 1);

  if not payment_allocated then
    foreach booking_id in array p_booking_ids loop
      select status, cancellation_reason
        into current_status, current_reason
      from public.bookings
      where id = booking_id;
      if current_status = 'cancelled'
         and coalesce(current_reason, '') not in ('hold_expired', 'checkout_expired') then
        return public.record_closed_payment(
          p_primary_booking,
          p_reference,
          p_amount_cents,
          p_provider
        );
      end if;
    end loop;
  end if;

  if existing_booking is null then
    insert into public.payments (
      booking_id,
      stripe_id,
      amount_cents,
      status,
      provider,
      fulfillment_status
    )
    values (
      p_primary_booking,
      p_reference,
      greatest(coalesce(p_amount_cents, 0), 0),
      'paid',
      p_provider,
      'unallocated'
    )
    on conflict (stripe_id) do nothing;
  elsif not payment_allocated and (existing_fulfillment is null or existing_fulfillment = 'unallocated') then
    update public.payments
    set status = 'paid'
    where stripe_id = p_reference
      and booking_id is not distinct from p_primary_booking
      and provider is not distinct from p_provider
      and (
        fulfillment_status is null
        or fulfillment_status = 'unallocated'
      );
  end if;

  select p.fulfillment_status, p.amount_cents, p.provider, p.booking_id
    into existing_fulfillment, existing_amount, existing_provider, existing_booking
  from public.payments p
  where p.stripe_id = p_reference
  for update;

  if existing_booking is not null then
    if existing_booking is distinct from p_primary_booking
       or existing_provider is distinct from p_provider then
      raise exception 'Payment identity mismatch.';
    end if;
  end if;

  if existing_fulfillment in ('refund_pending', 'refunded', 'resolved') then
    return existing_fulfillment;
  end if;
  if existing_fulfillment = 'cancelled' then
    return 'cancelled';
  end if;
  payment_allocated := existing_fulfillment is not distinct from 'allocated';

  begin
    select vendor_id, hold_token, series_id
      into primary_vendor, primary_hold, primary_series
    from public.bookings
    where id = p_primary_booking
    for update;

    if primary_vendor is null then
      raise exception 'unallocated';
    end if;

    select count(distinct vendor_id) into vendor_count
    from public.bookings
    where id = any (p_booking_ids);

    if vendor_count <> 1 then
      raise exception 'unallocated';
    end if;

    foreach booking_id in array p_booking_ids loop
      select status, vendor_id, hold_token, series_id, cancellation_reason
        into current_status, current_vendor, current_hold, current_series, current_reason
      from public.bookings
      where id = booking_id
      for update;

      if current_status is null or current_vendor is distinct from primary_vendor then
        raise exception 'unallocated';
      end if;

      if primary_hold is not null and current_hold is distinct from primary_hold then
        raise exception 'unallocated';
      end if;

      if primary_series is not null and current_series is distinct from primary_series then
        raise exception 'unallocated';
      end if;

      if primary_series is null and current_series is not null then
        raise exception 'unallocated';
      end if;

      if current_status in ('confirmed', 'completed', 'no_show') then
        confirmed_count := confirmed_count + 1;
        continue;
      end if;

      if current_status = 'cancelled' then
        if payment_allocated then
          closed_cancel := true;
          continue;
        end if;
        if current_reason in ('hold_expired', 'checkout_expired') then
          update public.bookings
          set status = 'confirmed',
              cancellation_reason = null
          where id = booking_id
            and status = 'cancelled'
            and cancellation_reason in ('hold_expired', 'checkout_expired');
          get diagnostics updated_count = row_count;
          if updated_count <> 1 then
            raise exception 'unallocated';
          end if;
          confirmed_count := confirmed_count + 1;
          continue;
        end if;
        raise exception 'cancelled';
      end if;

      if current_status <> 'pending' then
        raise exception 'unallocated';
      end if;

      update public.bookings
      set status = 'confirmed',
          cancellation_reason = null
      where id = booking_id
        and status = 'pending';
      get diagnostics updated_count = row_count;
      if updated_count <> 1 then
        raise exception 'unallocated';
      end if;
      confirmed_count := confirmed_count + 1;
    end loop;

    if payment_allocated then
      if confirmed_count + (
        select count(*) from public.bookings
        where id = any (p_booking_ids) and status = 'cancelled'
      ) <> needed then
        raise exception 'allocated_incomplete';
      end if;
    elsif confirmed_count <> needed then
      raise exception 'unallocated';
    end if;
  exception
    when exclusion_violation then
      if payment_allocated then
        return 'allocated';
      end if;
      update public.payments
      set fulfillment_status = 'unallocated'
      where stripe_id = p_reference
        and booking_id is not distinct from p_primary_booking
        and provider is not distinct from p_provider
        and (
          fulfillment_status is null
          or fulfillment_status = 'unallocated'
        );
      return 'unallocated';
    when raise_exception then
      if SQLERRM = 'Payment identity mismatch.' then
        raise;
      end if;
      if SQLERRM = 'cancelled' then
        return public.record_closed_payment(
          p_primary_booking,
          p_reference,
          p_amount_cents,
          p_provider
        );
      end if;
      if payment_allocated then
        return 'allocated';
      end if;
      if SQLERRM = 'allocated_incomplete' then
        return 'allocated';
      end if;
      update public.payments
      set fulfillment_status = 'unallocated'
      where stripe_id = p_reference
        and booking_id is not distinct from p_primary_booking
        and provider is not distinct from p_provider
        and (
          fulfillment_status is null
          or fulfillment_status = 'unallocated'
        );
      return 'unallocated';
  end;

  if payment_allocated or closed_cancel then
    return 'allocated';
  end if;

  update public.payments
  set fulfillment_status = 'allocated',
      status = 'paid'
  where stripe_id = p_reference
    and booking_id is not distinct from p_primary_booking
    and provider is not distinct from p_provider
    and (
      fulfillment_status is null
      or fulfillment_status = 'unallocated'
    );

  return 'allocated';
end;
$$;

revoke all on function public.claim_payment_reference_identity(text, text, uuid, text, integer) from public;
revoke all on function public.enforce_payment_reference_identity() from public;
revoke all on function public.assert_reference_not_orphan(text) from public;
revoke all on function public.record_orphan_payment(text, text, integer, uuid, jsonb) from public;
revoke all on function public.record_closed_payment(uuid, text, integer, text) from public;
revoke all on function public.record_unallocated_payment(uuid, text, integer, text) from public;
revoke all on function public.allocate_paid_bookings(uuid[], text, integer, text, uuid) from public;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on function public.claim_payment_reference_identity(text, text, uuid, text, integer) from anon;
    revoke all on function public.enforce_payment_reference_identity() from anon;
    revoke all on function public.assert_reference_not_orphan(text) from anon;
    revoke all on function public.record_orphan_payment(text, text, integer, uuid, jsonb) from anon;
    revoke all on function public.record_closed_payment(uuid, text, integer, text) from anon;
    revoke all on function public.record_unallocated_payment(uuid, text, integer, text) from anon;
    revoke all on function public.allocate_paid_bookings(uuid[], text, integer, text, uuid) from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on function public.claim_payment_reference_identity(text, text, uuid, text, integer) from authenticated;
    revoke all on function public.enforce_payment_reference_identity() from authenticated;
    revoke all on function public.assert_reference_not_orphan(text) from authenticated;
    revoke all on function public.record_orphan_payment(text, text, integer, uuid, jsonb) from authenticated;
    revoke all on function public.record_closed_payment(uuid, text, integer, text) from authenticated;
    revoke all on function public.record_unallocated_payment(uuid, text, integer, text) from authenticated;
    revoke all on function public.allocate_paid_bookings(uuid[], text, integer, text, uuid) from authenticated;
  end if;
end $$;

grant execute on function public.record_orphan_payment(text, text, integer, uuid, jsonb) to service_role;
grant execute on function public.record_closed_payment(uuid, text, integer, text) to service_role;
grant execute on function public.record_unallocated_payment(uuid, text, integer, text) to service_role;
grant execute on function public.allocate_paid_bookings(uuid[], text, integer, text, uuid) to service_role;
