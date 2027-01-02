-- Paid-but-unallocated payments and atomic booking confirmation.
-- Run in the Supabase SQL editor after 034_slot_holds.sql.
-- Do not apply this to production until Stage 2 is approved.

alter table public.payments
  add column if not exists fulfillment_status text;

comment on column public.payments.fulfillment_status is
  'allocated = booking group confirmed; unallocated = money collected but slot not confirmed';

create index if not exists payments_unallocated_idx
  on public.payments (fulfillment_status)
  where fulfillment_status = 'unallocated';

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
        booking_id = excluded.booking_id;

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
      where stripe_id = p_reference;
      return 'unallocated';
  end;

  update public.payments
  set fulfillment_status = 'allocated',
      status = 'paid'
  where stripe_id = p_reference;

  return 'allocated';
end;
$$;

revoke all on function public.allocate_paid_bookings(uuid[], text, integer, text, uuid) from public;
grant execute on function public.allocate_paid_bookings(uuid[], text, integer, text, uuid) to service_role;
