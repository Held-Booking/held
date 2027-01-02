-- Paid-but-unallocated payments and atomic booking confirmation.
-- Run in the Supabase SQL editor after 034_slot_holds.sql.
-- Do not apply this to production until Stage 2 is approved.
--
-- Held has no Paystack or Stripe refund API in this codebase.
-- Refunds are recorded only after an operator confirms the provider refund.

alter table public.payments
  add column if not exists fulfillment_status text,
  add column if not exists refund_reference text,
  add column if not exists refund_requested_at timestamptz,
  add column if not exists refunded_at timestamptz,
  add column if not exists reconciliation_note text;

comment on column public.payments.fulfillment_status is
  'allocated, unallocated, refund_pending, refunded, or resolved';
comment on column public.payments.refund_reference is
  'Provider refund id. Set only when a refund is confirmed.';
comment on column public.payments.refunded_at is
  'Set only when a refund is confirmed. A request alone does not set this.';

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'payments_fulfillment_status_check'
  ) then
    alter table public.payments
      add constraint payments_fulfillment_status_check
      check (
        fulfillment_status is null
        or fulfillment_status in (
          'allocated',
          'unallocated',
          'refund_pending',
          'refunded',
          'resolved'
        )
      );
  end if;
end $$;

create index if not exists payments_unallocated_idx
  on public.payments (fulfillment_status)
  where fulfillment_status in ('unallocated', 'refund_pending');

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
  primary_vendor uuid;
  primary_hold text;
  primary_series uuid;
  existing_fulfillment text;
  confirmed_count integer := 0;
  updated_count integer := 0;
  needed integer;
  vendor_count integer;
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

  select fulfillment_status into existing_fulfillment
  from public.payments
  where stripe_id = p_reference
  for update;

  if existing_fulfillment in ('refund_pending', 'refunded', 'resolved') then
    return existing_fulfillment;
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
    p_primary_booking,
    p_reference,
    greatest(coalesce(p_amount_cents, 0), 0),
    'paid',
    p_provider,
    'unallocated'
  )
  on conflict (stripe_id) do update
    set status = 'paid',
        amount_cents = excluded.amount_cents,
        booking_id = excluded.booking_id
    where public.payments.fulfillment_status is null
       or public.payments.fulfillment_status in ('unallocated', 'allocated');

  needed := array_length(p_booking_ids, 1);

  -- Nested block rolls back confirms from this attempt if any member fails.
  -- Payment row stays, marked unallocated, so the charge remains auditable.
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
      select status, vendor_id, hold_token, series_id
        into current_status, current_vendor, current_hold, current_series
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

      if current_status = 'confirmed' then
        confirmed_count := confirmed_count + 1;
        continue;
      end if;

      if current_status not in ('pending', 'cancelled') then
        raise exception 'unallocated';
      end if;

      update public.bookings
      set status = 'confirmed'
      where id = booking_id
        and status in ('pending', 'cancelled');
      get diagnostics updated_count = row_count;
      if updated_count <> 1 then
        raise exception 'unallocated';
      end if;
      confirmed_count := confirmed_count + 1;
    end loop;

    if confirmed_count <> needed then
      raise exception 'unallocated';
    end if;
  exception
    when exclusion_violation or raise_exception then
      update public.payments
      set fulfillment_status = 'unallocated'
      where stripe_id = p_reference
        and (
          fulfillment_status is null
          or fulfillment_status in ('unallocated', 'allocated')
        );
      return 'unallocated';
  end;

  update public.payments
  set fulfillment_status = 'allocated',
      status = 'paid'
  where stripe_id = p_reference
    and (
      fulfillment_status is null
      or fulfillment_status in ('unallocated', 'allocated')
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
    raise exception 'Payment is not recorded as unallocated.';
  end if;
  if current_status = 'refunded' then
    return 'refunded';
  end if;
  if current_status not in ('unallocated', 'refund_pending') then
    raise exception 'Only an unallocated payment can enter refund pending.';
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
  if current_status not in ('unallocated', 'refund_pending') then
    raise exception 'Only an outstanding unallocated payment can be marked refunded.';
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
    raise exception 'Resolving an unallocated payment needs an audit note.';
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
  if current_status not in ('unallocated', 'refund_pending') then
    raise exception 'Only an outstanding unallocated payment can be resolved.';
  end if;

  update public.payments
  set fulfillment_status = 'resolved',
      reconciliation_note = trim(p_note)
  where stripe_id = p_reference;

  return 'resolved';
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

  if existing_status in ('refund_pending', 'refunded', 'resolved', 'allocated') then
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

revoke all on function public.allocate_paid_bookings(uuid[], text, integer, text, uuid) from public;
revoke all on function public.record_unallocated_payment(uuid, text, integer, text) from public;
revoke all on function public.mark_unallocated_refund_pending(text, text) from public;
revoke all on function public.confirm_unallocated_refund(text, text, timestamptz, text) from public;
revoke all on function public.resolve_unallocated_payment(text, text) from public;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on function public.allocate_paid_bookings(uuid[], text, integer, text, uuid) from anon;
    revoke all on function public.record_unallocated_payment(uuid, text, integer, text) from anon;
    revoke all on function public.mark_unallocated_refund_pending(text, text) from anon;
    revoke all on function public.confirm_unallocated_refund(text, text, timestamptz, text) from anon;
    revoke all on function public.resolve_unallocated_payment(text, text) from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on function public.allocate_paid_bookings(uuid[], text, integer, text, uuid) from authenticated;
    revoke all on function public.record_unallocated_payment(uuid, text, integer, text) from authenticated;
    revoke all on function public.mark_unallocated_refund_pending(text, text) from authenticated;
    revoke all on function public.confirm_unallocated_refund(text, text, timestamptz, text) from authenticated;
    revoke all on function public.resolve_unallocated_payment(text, text) from authenticated;
  end if;
end $$;

grant execute on function public.allocate_paid_bookings(uuid[], text, integer, text, uuid) to service_role;
grant execute on function public.record_unallocated_payment(uuid, text, integer, text) to service_role;
grant execute on function public.mark_unallocated_refund_pending(text, text) to service_role;
grant execute on function public.confirm_unallocated_refund(text, text, timestamptz, text) to service_role;
grant execute on function public.resolve_unallocated_payment(text, text) to service_role;

-- Vendors may still read their own payment totals. Reconciliation fields stay
-- on the service role.
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke select on public.payments from authenticated;
    grant select (
      booking_id,
      amount_cents,
      status
    ) on public.payments to authenticated;
    if exists (
      select 1 from information_schema.columns
      where table_schema = 'public' and table_name = 'payments' and column_name = 'held_fee_cents'
    ) then
      grant select (held_fee_cents) on public.payments to authenticated;
    end if;
    if exists (
      select 1 from information_schema.columns
      where table_schema = 'public' and table_name = 'payments' and column_name = 'created_at'
    ) then
      grant select (created_at) on public.payments to authenticated;
    end if;
  end if;
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke select on public.payments from anon;
  end if;
end $$;
