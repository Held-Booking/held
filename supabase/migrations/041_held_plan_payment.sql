-- Durable Held plan payment outcomes and vendor identity.
-- Run after 040_immutable_payment_amount.sql.
-- Do not apply to production until Stage 3.8 is independently reviewed.
--
-- Plan charges are not booking payments and are not booking orphans.
-- held_plan_payments stores the verified provider reference, amount, provider,
-- intended vendor, plan metadata, and outcome. Recording a row does not
-- activate a plan and does not issue a refund.
--
-- payment_reference_identity.booking_id holds the vendor id for record_kind
-- 'plan'. A reference may belong to payments, orphan_payments, or
-- held_plan_payments, not more than one.
--
-- Verification, read only:
--   select conname, pg_get_constraintdef(oid)
--   from pg_constraint
--   where conname = 'payment_reference_identity_kind_check';
--   select to_regclass('public.held_plan_payments');
--   select proname from pg_proc
--   where proname in (
--     'record_held_plan_payment',
--     'mark_held_plan_payment_activated',
--     'assert_payment_amount_identity'
--   );

create table if not exists public.held_plan_payments (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  provider_reference text not null,
  amount_cents integer not null,
  vendor_id uuid,
  plan_interval text,
  plan_tier text,
  intended_expires_at timestamptz,
  outcome text not null,
  reconciliation_status text not null default 'open',
  metadata jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint held_plan_payments_provider_reference_key unique (provider_reference),
  constraint held_plan_payments_outcome_check check (
    outcome in ('pending', 'activated', 'unresolved')
  ),
  constraint held_plan_payments_status_check check (
    reconciliation_status in ('open', 'refund_pending', 'refunded', 'resolved')
  )
);

comment on table public.held_plan_payments is
  'Verified successful Held plan charges. Unresolved rows stay open for operator reconciliation. Recording a row does not activate a plan or issue a refund.';

alter table public.held_plan_payments enable row level security;

revoke all on table public.held_plan_payments from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on table public.held_plan_payments from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on table public.held_plan_payments from authenticated;
  end if;
end $$;
grant select, insert, update on table public.held_plan_payments to service_role;

drop policy if exists held_plan_payments_service_role on public.held_plan_payments;
create policy held_plan_payments_service_role
  on public.held_plan_payments
  for all
  to service_role
  using (true)
  with check (true);

alter table public.payment_reference_identity
  drop constraint if exists payment_reference_identity_kind_check;
alter table public.payment_reference_identity
  add constraint payment_reference_identity_kind_check
  check (record_kind in ('payment', 'orphan', 'plan'));

comment on table public.payment_reference_identity is
  'Canonical identity for a provider payment reference. A reference may belong to payments, orphan_payments, or held_plan_payments, not more than one. For plan records, booking_id stores the vendor id.';

create or replace function public.assert_payment_amount_identity(
  p_reference text,
  p_amount_cents integer
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  incoming_amount integer;
  stored_amount integer;
begin
  if p_reference is null or length(trim(p_reference)) = 0 then
    raise exception 'Payment reference is required.';
  end if;

  incoming_amount := greatest(coalesce(p_amount_cents, 0), 0);
  perform pg_advisory_xact_lock(hashtextextended(p_reference, 0));

  stored_amount := null;
  select amount_cents into stored_amount
  from public.payment_reference_identity
  where provider_reference = p_reference
  for update;
  if stored_amount is not null and stored_amount is distinct from incoming_amount then
    raise exception 'Payment identity mismatch.';
  end if;

  stored_amount := null;
  select amount_cents into stored_amount
  from public.payments
  where stripe_id = p_reference
  for update;
  if stored_amount is not null and stored_amount is distinct from incoming_amount then
    raise exception 'Payment identity mismatch.';
  end if;

  stored_amount := null;
  select amount_cents into stored_amount
  from public.orphan_payments
  where provider_reference = p_reference
  for update;
  if stored_amount is not null and stored_amount is distinct from incoming_amount then
    raise exception 'Payment identity mismatch.';
  end if;

  stored_amount := null;
  select amount_cents into stored_amount
  from public.held_plan_payments
  where provider_reference = p_reference
  for update;
  if stored_amount is not null and stored_amount is distinct from incoming_amount then
    raise exception 'Payment identity mismatch.';
  end if;
end;
$$;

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
  existing_amount integer;
  incoming_amount integer;
begin
  if p_reference is null or length(trim(p_reference)) = 0 then
    raise exception 'Payment reference is required.';
  end if;
  if p_provider is null or length(trim(p_provider)) = 0 then
    raise exception 'Payment provider is required.';
  end if;
  if p_record_kind not in ('payment', 'orphan', 'plan') then
    raise exception 'Payment identity mismatch.';
  end if;

  incoming_amount := greatest(coalesce(p_amount_cents, 0), 0);
  perform pg_advisory_xact_lock(hashtextextended(p_reference, 0));
  perform public.assert_payment_amount_identity(p_reference, incoming_amount);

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
  if p_record_kind in ('payment', 'orphan') and exists (
    select 1 from public.held_plan_payments where provider_reference = p_reference
  ) then
    raise exception 'Payment identity mismatch.';
  end if;
  if p_record_kind = 'plan' and exists (
    select 1 from public.payments where stripe_id = p_reference
  ) then
    raise exception 'Payment identity mismatch.';
  end if;
  if p_record_kind = 'plan' and exists (
    select 1 from public.orphan_payments where provider_reference = p_reference
  ) then
    raise exception 'Payment identity mismatch.';
  end if;

  select provider, booking_id, record_kind, amount_cents
    into existing_provider, existing_booking, existing_kind, existing_amount
  from public.payment_reference_identity
  where provider_reference = p_reference
  for update;

  if existing_kind is not null then
    if existing_kind is distinct from p_record_kind
       or existing_provider is distinct from p_provider
       or existing_booking is distinct from p_booking_id
       or existing_amount is distinct from incoming_amount then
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
      incoming_amount
    );
  exception
    when unique_violation then
      select provider, booking_id, record_kind, amount_cents
        into existing_provider, existing_booking, existing_kind, existing_amount
      from public.payment_reference_identity
      where provider_reference = p_reference
      for update;
      if existing_kind is distinct from p_record_kind
         or existing_provider is distinct from p_provider
         or existing_booking is distinct from p_booking_id
         or existing_amount is distinct from incoming_amount then
        raise exception 'Payment identity mismatch.';
      end if;
  end;
end;
$$;

create or replace function public.enforce_held_plan_payment_identity()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'UPDATE' then
    if new.provider_reference is distinct from old.provider_reference
       or new.provider is distinct from old.provider
       or new.vendor_id is distinct from old.vendor_id
       or new.amount_cents is distinct from old.amount_cents then
      raise exception 'Payment identity mismatch.';
    end if;
    return new;
  end if;

  perform public.claim_payment_reference_identity(
    new.provider_reference,
    new.provider,
    new.vendor_id,
    'plan',
    new.amount_cents
  );
  return new;
end;
$$;

drop trigger if exists held_plan_payments_reference_identity on public.held_plan_payments;
create trigger held_plan_payments_reference_identity
before insert or update of provider_reference, provider, vendor_id, amount_cents
on public.held_plan_payments
for each row
execute function public.enforce_held_plan_payment_identity();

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
  existing_amount integer;
begin
  if p_reference is null or length(trim(p_reference)) = 0 then
    raise exception 'Payment reference is required.';
  end if;
  if p_provider is null or length(trim(p_provider)) = 0 then
    raise exception 'Payment provider is required.';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_reference, 0));
  perform public.assert_payment_amount_identity(
    p_reference,
    greatest(coalesce(p_amount_cents, 0), 0)
  );

  if exists (
    select 1 from public.payments where stripe_id = p_reference
  ) then
    raise exception 'Payment identity mismatch.';
  end if;
  if exists (
    select 1 from public.held_plan_payments where provider_reference = p_reference
  ) then
    raise exception 'Payment identity mismatch.';
  end if;

  select record_kind, provider, booking_id, amount_cents
    into existing_kind, existing_provider, existing_booking, existing_amount
  from public.payment_reference_identity
  where provider_reference = p_reference
  for update;

  if existing_kind in ('payment', 'plan') then
    raise exception 'Payment identity mismatch.';
  end if;
  if existing_kind = 'orphan' then
    if existing_provider is distinct from p_provider
       or existing_booking is distinct from p_booking_id
       or existing_amount is distinct from greatest(coalesce(p_amount_cents, 0), 0) then
      raise exception 'Payment identity mismatch.';
    end if;
  end if;

  select provider, booking_id, reconciliation_status, amount_cents
    into existing_provider, existing_booking, existing_status, existing_amount
  from public.orphan_payments
  where provider_reference = p_reference
  for update;

  if existing_status is not null then
    if existing_provider is distinct from p_provider
       or existing_booking is distinct from p_booking_id
       or existing_amount is distinct from greatest(coalesce(p_amount_cents, 0), 0) then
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

  select provider, booking_id, reconciliation_status, amount_cents
    into existing_provider, existing_booking, existing_status, existing_amount
  from public.orphan_payments
  where provider_reference = p_reference
  for update;

  if existing_status is null then
    raise exception 'Could not record the orphan payment.';
  end if;
  if existing_provider is distinct from p_provider
     or existing_booking is distinct from p_booking_id
     or existing_amount is distinct from greatest(coalesce(p_amount_cents, 0), 0) then
    raise exception 'Payment identity mismatch.';
  end if;

  return existing_status;
end;
$$;

create or replace function public.record_held_plan_payment(
  p_provider text,
  p_reference text,
  p_amount_cents integer,
  p_vendor_id uuid,
  p_interval text,
  p_tier text,
  p_intended_expires_at timestamptz,
  p_outcome text,
  p_metadata jsonb
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  existing_provider text;
  existing_vendor uuid;
  existing_status text;
  existing_outcome text;
  existing_kind text;
  existing_amount integer;
  incoming_amount integer;
  incoming_outcome text;
begin
  if p_reference is null or length(trim(p_reference)) = 0 then
    raise exception 'Payment reference is required.';
  end if;
  if p_provider is null or length(trim(p_provider)) = 0 then
    raise exception 'Payment provider is required.';
  end if;

  incoming_amount := greatest(coalesce(p_amount_cents, 0), 0);
  incoming_outcome := coalesce(nullif(trim(p_outcome), ''), 'unresolved');
  if incoming_outcome not in ('pending', 'unresolved') then
    raise exception 'Could not record the plan payment.';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_reference, 0));
  perform public.assert_payment_amount_identity(p_reference, incoming_amount);

  if exists (
    select 1 from public.payments where stripe_id = p_reference
  ) then
    raise exception 'Payment identity mismatch.';
  end if;
  if exists (
    select 1 from public.orphan_payments where provider_reference = p_reference
  ) then
    raise exception 'Payment identity mismatch.';
  end if;

  select record_kind, provider, booking_id, amount_cents
    into existing_kind, existing_provider, existing_vendor, existing_amount
  from public.payment_reference_identity
  where provider_reference = p_reference
  for update;

  if existing_kind in ('payment', 'orphan') then
    raise exception 'Payment identity mismatch.';
  end if;
  if existing_kind = 'plan' then
    if existing_provider is distinct from p_provider
       or existing_vendor is distinct from p_vendor_id
       or existing_amount is distinct from incoming_amount then
      raise exception 'Payment identity mismatch.';
    end if;
  end if;

  select provider, vendor_id, reconciliation_status, outcome, amount_cents
    into existing_provider, existing_vendor, existing_status, existing_outcome, existing_amount
  from public.held_plan_payments
  where provider_reference = p_reference
  for update;

  if existing_status is not null then
    if existing_provider is distinct from p_provider
       or existing_vendor is distinct from p_vendor_id
       or existing_amount is distinct from incoming_amount then
      raise exception 'Payment identity mismatch.';
    end if;
    return existing_status || ':' || existing_outcome;
  end if;

  insert into public.held_plan_payments (
    provider,
    provider_reference,
    amount_cents,
    vendor_id,
    plan_interval,
    plan_tier,
    intended_expires_at,
    outcome,
    reconciliation_status,
    metadata
  )
  values (
    p_provider,
    p_reference,
    incoming_amount,
    p_vendor_id,
    p_interval,
    p_tier,
    p_intended_expires_at,
    incoming_outcome,
    'open',
    p_metadata
  )
  on conflict (provider_reference) do nothing;

  select provider, vendor_id, reconciliation_status, outcome, amount_cents
    into existing_provider, existing_vendor, existing_status, existing_outcome, existing_amount
  from public.held_plan_payments
  where provider_reference = p_reference
  for update;

  if existing_status is null then
    raise exception 'Could not record the plan payment.';
  end if;
  if existing_provider is distinct from p_provider
     or existing_vendor is distinct from p_vendor_id
     or existing_amount is distinct from incoming_amount then
    raise exception 'Payment identity mismatch.';
  end if;

  return existing_status || ':' || existing_outcome;
end;
$$;

create or replace function public.mark_held_plan_payment_activated(
  p_reference text,
  p_vendor_id uuid,
  p_amount_cents integer
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  existing_vendor uuid;
  existing_status text;
  existing_outcome text;
  existing_amount integer;
  incoming_amount integer;
begin
  if p_reference is null or length(trim(p_reference)) = 0 then
    raise exception 'Payment reference is required.';
  end if;
  if p_vendor_id is null then
    raise exception 'Payment identity mismatch.';
  end if;

  incoming_amount := greatest(coalesce(p_amount_cents, 0), 0);
  perform pg_advisory_xact_lock(hashtextextended(p_reference, 0));
  perform public.assert_payment_amount_identity(p_reference, incoming_amount);

  select vendor_id, reconciliation_status, outcome, amount_cents
    into existing_vendor, existing_status, existing_outcome, existing_amount
  from public.held_plan_payments
  where provider_reference = p_reference
  for update;

  if existing_status is null then
    raise exception 'Could not record the plan payment.';
  end if;
  if existing_vendor is distinct from p_vendor_id
     or existing_amount is distinct from incoming_amount then
    raise exception 'Payment identity mismatch.';
  end if;
  if existing_status in ('refund_pending', 'refunded', 'resolved') then
    return existing_status || ':' || existing_outcome;
  end if;
  if existing_outcome = 'activated' then
    return existing_status || ':' || existing_outcome;
  end if;
  if existing_outcome is distinct from 'pending' then
    raise exception 'Could not record the plan payment.';
  end if;

  update public.held_plan_payments
  set
    outcome = 'activated',
    reconciliation_status = 'resolved',
    updated_at = now()
  where provider_reference = p_reference
    and vendor_id is not distinct from p_vendor_id
    and amount_cents = incoming_amount
    and outcome = 'pending'
    and reconciliation_status = 'open';

  select vendor_id, reconciliation_status, outcome, amount_cents
    into existing_vendor, existing_status, existing_outcome, existing_amount
  from public.held_plan_payments
  where provider_reference = p_reference
  for update;

  if existing_outcome is distinct from 'activated'
     or existing_status is distinct from 'resolved' then
    raise exception 'Could not record the plan payment.';
  end if;

  return existing_status || ':' || existing_outcome;
end;
$$;

revoke all on function public.assert_payment_amount_identity(text, integer) from public;
revoke all on function public.claim_payment_reference_identity(text, text, uuid, text, integer) from public;
revoke all on function public.record_orphan_payment(text, text, integer, uuid, jsonb) from public;
revoke all on function public.record_held_plan_payment(text, text, integer, uuid, text, text, timestamptz, text, jsonb) from public;
revoke all on function public.mark_held_plan_payment_activated(text, uuid, integer) from public;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on function public.assert_payment_amount_identity(text, integer) from anon;
    revoke all on function public.claim_payment_reference_identity(text, text, uuid, text, integer) from anon;
    revoke all on function public.record_orphan_payment(text, text, integer, uuid, jsonb) from anon;
    revoke all on function public.record_held_plan_payment(text, text, integer, uuid, text, text, timestamptz, text, jsonb) from anon;
    revoke all on function public.mark_held_plan_payment_activated(text, uuid, integer) from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on function public.assert_payment_amount_identity(text, integer) from authenticated;
    revoke all on function public.claim_payment_reference_identity(text, text, uuid, text, integer) from authenticated;
    revoke all on function public.record_orphan_payment(text, text, integer, uuid, jsonb) from authenticated;
    revoke all on function public.record_held_plan_payment(text, text, integer, uuid, text, text, timestamptz, text, jsonb) from authenticated;
    revoke all on function public.mark_held_plan_payment_activated(text, uuid, integer) from authenticated;
  end if;
end $$;

grant execute on function public.assert_payment_amount_identity(text, integer) to service_role;
grant execute on function public.record_orphan_payment(text, text, integer, uuid, jsonb) to service_role;
grant execute on function public.record_held_plan_payment(text, text, integer, uuid, text, text, timestamptz, text, jsonb) to service_role;
grant execute on function public.mark_held_plan_payment_activated(text, uuid, integer) to service_role;
