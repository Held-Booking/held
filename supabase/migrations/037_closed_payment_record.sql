-- Durable payment records for closed bookings and permanent payment failures.
-- Run after 036_cancellation_safety.sql.
-- Do not apply to production until Stage 3.1 is independently reviewed.
--
-- fulfillment_status = cancelled means a verified payment was recorded and the
-- booking stayed closed. It is not a refund and it is not an allocated booking.

alter table public.payments drop constraint if exists payments_fulfillment_status_check;
alter table public.payments
  add constraint payments_fulfillment_status_check
  check (
    fulfillment_status is null
    or fulfillment_status in (
      'allocated',
      'unallocated',
      'cancelled',
      'refund_pending',
      'refunded',
      'resolved'
    )
  );

drop index if exists payments_unallocated_idx;
create index payments_unallocated_idx
  on public.payments (fulfillment_status)
  where fulfillment_status in ('unallocated', 'cancelled', 'refund_pending');

comment on column public.payments.fulfillment_status is
  'allocated, unallocated, cancelled, refund_pending, refunded, or resolved';

-- A confirmed booking does not prove every paid row was the allocating charge.
-- Classify a remaining NULL row only when this reference is the Paystack deposit
-- for that booking, or it is the booking's only paid non-balance payment.
update public.payments p
set fulfillment_status = 'allocated'
from public.bookings b
where p.booking_id = b.id
  and p.status = 'paid'
  and p.fulfillment_status is null
  and b.status in ('confirmed', 'completed', 'no_show')
  and p.stripe_id not like 'heldbal_%'
  and (
    p.stripe_id = 'held_' || replace(b.id::text, '-', '')
    or (
      select count(*)
      from public.payments other
      where other.booking_id = p.booking_id
        and other.status = 'paid'
        and other.stripe_id not like 'heldbal_%'
    ) = 1
  );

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
begin
  if p_reference is null or length(trim(p_reference)) = 0 then
    raise exception 'Payment reference is required.';
  end if;
  if p_booking_id is null then
    raise exception 'Booking is required.';
  end if;

  select fulfillment_status into existing_status
  from public.payments
  where stripe_id = p_reference
  for update;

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
    where public.payments.fulfillment_status is null
       or public.payments.fulfillment_status = 'unallocated';

  select fulfillment_status into existing_status
  from public.payments
  where stripe_id = p_reference;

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
begin
  if p_reference is null or length(trim(p_reference)) = 0 then
    raise exception 'Payment reference is required.';
  end if;
  if p_booking_id is null then
    raise exception 'Booking is required.';
  end if;

  select fulfillment_status into existing_status
  from public.payments
  where stripe_id = p_reference
  for update;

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
    where public.payments.fulfillment_status is null
       or public.payments.fulfillment_status = 'unallocated';

  select fulfillment_status into existing_status
  from public.payments
  where stripe_id = p_reference;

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

  select p.fulfillment_status, p.amount_cents, p.provider, p.booking_id
    into existing_fulfillment, existing_amount, existing_provider, existing_booking
  from public.payments p
  where p.stripe_id = p_reference
  for update;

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
    -- Keep the original amount, provider, and booking. Only the paid marker may change.
    update public.payments
    set status = 'paid'
    where stripe_id = p_reference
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
        and (
          fulfillment_status is null
          or fulfillment_status = 'unallocated'
        );
      return 'unallocated';
    when raise_exception then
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
    and (
      fulfillment_status is null
      or fulfillment_status = 'unallocated'
    );

  return 'allocated';
end;
$$;

create or replace function public.mark_unallocated_refund_pending(
  p_reference text,
  p_note text default null
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  current_status text;
begin
  if p_reference is null or length(trim(p_reference)) = 0 then
    raise exception 'Payment reference is required.';
  end if;

  select fulfillment_status into current_status
  from public.payments
  where stripe_id = p_reference
  for update;

  if current_status is null then
    raise exception 'Payment is not recorded as outstanding.';
  end if;
  if current_status = 'refunded' then
    return 'refunded';
  end if;
  if current_status not in ('unallocated', 'cancelled', 'refund_pending') then
    raise exception 'Only an outstanding payment can enter refund pending.';
  end if;

  update public.payments
  set fulfillment_status = 'refund_pending',
      refund_requested_at = coalesce(refund_requested_at, now()),
      reconciliation_note = coalesce(nullif(trim(p_note), ''), reconciliation_note)
  where stripe_id = p_reference;

  return 'refund_pending';
end;
$$;

create or replace function public.confirm_unallocated_refund(
  p_reference text,
  p_refund_reference text,
  p_refunded_at timestamptz,
  p_note text default null
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  current_status text;
begin
  if p_reference is null or length(trim(p_reference)) = 0 then
    raise exception 'Payment reference is required.';
  end if;
  if p_refund_reference is null or length(trim(p_refund_reference)) = 0 then
    raise exception 'A confirmed refund needs the provider refund reference.';
  end if;
  if p_refunded_at is null then
    raise exception 'A confirmed refund needs the provider refund timestamp.';
  end if;

  select fulfillment_status into current_status
  from public.payments
  where stripe_id = p_reference
  for update;

  if current_status is null then
    raise exception 'Payment is not recorded.';
  end if;
  if current_status = 'refunded' then
    return 'refunded';
  end if;
  if current_status not in ('unallocated', 'cancelled', 'refund_pending') then
    raise exception 'Only an outstanding payment can be marked refunded.';
  end if;

  update public.payments
  set fulfillment_status = 'refunded',
      refund_reference = trim(p_refund_reference),
      refunded_at = p_refunded_at,
      reconciliation_note = coalesce(nullif(trim(p_note), ''), reconciliation_note)
  where stripe_id = p_reference;

  return 'refunded';
end;
$$;

create or replace function public.resolve_unallocated_payment(
  p_reference text,
  p_note text
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  current_status text;
begin
  if p_reference is null or length(trim(p_reference)) = 0 then
    raise exception 'Payment reference is required.';
  end if;
  if p_note is null or length(trim(p_note)) = 0 then
    raise exception 'Resolving an outstanding payment needs an audit note.';
  end if;

  select fulfillment_status into current_status
  from public.payments
  where stripe_id = p_reference
  for update;

  if current_status is null then
    raise exception 'Payment is not recorded.';
  end if;
  if current_status = 'resolved' then
    return 'resolved';
  end if;
  if current_status not in ('unallocated', 'cancelled', 'refund_pending') then
    raise exception 'Only an outstanding payment can be resolved.';
  end if;

  update public.payments
  set fulfillment_status = 'resolved',
      reconciliation_note = trim(p_note)
  where stripe_id = p_reference;

  return 'resolved';
end;
$$;

revoke all on function public.record_closed_payment(uuid, text, integer, text) from public;
revoke all on function public.record_unallocated_payment(uuid, text, integer, text) from public;
revoke all on function public.allocate_paid_bookings(uuid[], text, integer, text, uuid) from public;
revoke all on function public.mark_unallocated_refund_pending(text, text) from public;
revoke all on function public.confirm_unallocated_refund(text, text, timestamptz, text) from public;
revoke all on function public.resolve_unallocated_payment(text, text) from public;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on function public.record_closed_payment(uuid, text, integer, text) from anon;
    revoke all on function public.record_unallocated_payment(uuid, text, integer, text) from anon;
    revoke all on function public.allocate_paid_bookings(uuid[], text, integer, text, uuid) from anon;
    revoke all on function public.mark_unallocated_refund_pending(text, text) from anon;
    revoke all on function public.confirm_unallocated_refund(text, text, timestamptz, text) from anon;
    revoke all on function public.resolve_unallocated_payment(text, text) from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on function public.record_closed_payment(uuid, text, integer, text) from authenticated;
    revoke all on function public.record_unallocated_payment(uuid, text, integer, text) from authenticated;
    revoke all on function public.allocate_paid_bookings(uuid[], text, integer, text, uuid) from authenticated;
    revoke all on function public.mark_unallocated_refund_pending(text, text) from authenticated;
    revoke all on function public.confirm_unallocated_refund(text, text, timestamptz, text) from authenticated;
    revoke all on function public.resolve_unallocated_payment(text, text) from authenticated;
  end if;
end $$;

grant execute on function public.record_closed_payment(uuid, text, integer, text) to service_role;
grant execute on function public.record_unallocated_payment(uuid, text, integer, text) to service_role;
grant execute on function public.allocate_paid_bookings(uuid[], text, integer, text, uuid) to service_role;
grant execute on function public.mark_unallocated_refund_pending(text, text) to service_role;
grant execute on function public.confirm_unallocated_refund(text, text, timestamptz, text) to service_role;
grant execute on function public.resolve_unallocated_payment(text, text) to service_role;
