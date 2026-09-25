-- Free ($0 + 5% Held fee) / Pro ($12/mo + 0% Held fee).
-- Maps legacy starter|growth → pro when they are paid subscriptions.
-- Converts ALL trialing accounts to Free (trials are no longer a product).
-- Historical Paystack settlements are unchanged; this only updates plan labels.
-- Run in Supabase: Project → SQL Editor → New query → paste → Run.

alter table public.profiles
  drop constraint if exists profiles_plan_tier_check;

-- Every trial becomes Free forever (no monthly charge; 5% Held fee on payments).
update public.profiles
  set
    plan_tier = 'free',
    plan_status = 'active',
    plan_expires_at = '2099-12-31T00:00:00.000Z'
  where plan_status = 'trialing'
     or plan_tier is null
     or plan_tier not in ('free', 'pro', 'starter', 'growth');

-- Paid Starter/Growth subscribers map onto Pro (keep status + expiry).
update public.profiles
  set plan_tier = 'pro'
  where plan_tier in ('starter', 'growth')
    and plan_status in ('active', 'canceled', 'past_due');

-- Any leftover starter/growth rows (edge cases) → Free.
update public.profiles
  set plan_tier = 'free'
  where plan_tier in ('starter', 'growth');

alter table public.profiles
  alter column plan_tier set default 'free';

alter table public.profiles
  add constraint profiles_plan_tier_check
  check (plan_tier in ('free', 'pro'));

-- Snapshot of Held platform fee at payment time (for history; not recalculated on plan change).
alter table public.payments
  add column if not exists held_fee_cents integer,
  add column if not exists held_fee_percent integer;
