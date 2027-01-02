-- Cancellation safety, immutable allocated payments, and historical backfill.
-- Run after 035_paid_unallocated.sql.
-- Do not apply to production until Stage 3 is independently reviewed.
--
-- A cancelled booking is recoverable only when cancellation_reason is
-- hold_expired or checkout_expired. Intentional cancels and historical
-- cancelled rows with no reason stay cancelled.

alter table public.bookings
  add column if not exists cancellation_reason text;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'bookings_cancellation_reason_check'
  ) then
    alter table public.bookings
      add constraint bookings_cancellation_reason_check
      check (
        cancellation_reason is null
        or cancellation_reason in (
          'hold_expired',
          'checkout_expired',
          'hold_released',
          'checkout_failed',
          'customer',
          'vendor',
          'series',
          'admin'
        )
      );
  end if;
end $$;

comment on column public.bookings.cancellation_reason is
  'hold_expired and checkout_expired may be recovered by a late payment. Other reasons, and null on a cancelled row, are not recoverable.';

revoke update (cancellation_reason) on public.bookings from authenticated;
revoke update (cancellation_reason) on public.bookings from anon;

create or replace function public.expire_stale_holds()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  n integer;
begin
  update public.bookings
  set status = 'cancelled',
      cancellation_reason = 'hold_expired'
  where status = 'pending'
    and coalesce(hold_until, created_at + interval '45 minutes') <= now();
  get diagnostics n = row_count;
  return n;
end;
$$;

revoke all on function public.expire_stale_holds() from public;
grant execute on function public.expire_stale_holds() to service_role;

create or replace function public.expire_stale_holds_before_write()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status in ('pending', 'confirmed') then
    update public.bookings
    set status = 'cancelled',
        cancellation_reason = 'hold_expired'
    where vendor_id = new.vendor_id
      and status = 'pending'
      and id is distinct from new.id
      and coalesce(hold_until, created_at + interval '45 minutes') <= now();
  end if;
  return new;
end;
$$;

revoke all on function public.expire_stale_holds_before_write() from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on function public.expire_stale_holds() from anon;
    revoke all on function public.expire_stale_holds_before_write() from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on function public.expire_stale_holds() from authenticated;
    revoke all on function public.expire_stale_holds_before_write() from authenticated;
  end if;
end $$;

-- Confident historical allocation only. A confirmed booking does not prove
-- every paid row on that booking was the allocating charge.
-- Paystack deposit references are held_<booking id without dashes>.
-- A single paid non-balance payment on a confirmed booking is also confident.
-- Balance rows, extra payment attempts, and cancelled bookings stay unresolved.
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

  payment_allocated := existing_fulfillment = 'allocated';
  needed := array_length(p_booking_ids, 1);

  -- Refuse a closed cancellation before writing an unallocated marker.
  if not payment_allocated then
    foreach booking_id in array p_booking_ids loop
      select status, cancellation_reason
        into current_status, current_reason
      from public.bookings
      where id = booking_id;
      if current_status = 'cancelled'
         and coalesce(current_reason, '') not in ('hold_expired', 'checkout_expired') then
        return 'cancelled';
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

  -- Re-read after the insert race.
  select p.fulfillment_status, p.amount_cents, p.provider, p.booking_id
    into existing_fulfillment, existing_amount, existing_provider, existing_booking
  from public.payments p
  where p.stripe_id = p_reference
  for update;

  if existing_fulfillment in ('refund_pending', 'refunded', 'resolved') then
    return existing_fulfillment;
  end if;
  payment_allocated := existing_fulfillment = 'allocated';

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
          -- Already allocated. Leave the cancelled row cancelled.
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
        -- Intentional cancel, or a historical cancel with no reason.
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
        return 'cancelled';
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

revoke all on function public.allocate_paid_bookings(uuid[], text, integer, text, uuid) from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on function public.allocate_paid_bookings(uuid[], text, integer, text, uuid) from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on function public.allocate_paid_bookings(uuid[], text, integer, text, uuid) from authenticated;
  end if;
end $$;
grant execute on function public.allocate_paid_bookings(uuid[], text, integer, text, uuid) to service_role;

-- Re-assert vendor payment reads after 035. Reconciliation columns stay closed.
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke select on public.payments from authenticated;
    grant select (booking_id, amount_cents, status) on public.payments to authenticated;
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
