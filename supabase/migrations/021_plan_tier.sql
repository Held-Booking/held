-- Starter $12 / Growth $29. Existing paid pages stay on Starter.
-- Trial still uses plan_status = trialing (Growth features while the trial is live).
-- Run in Supabase: Project → SQL Editor → New query → paste → Run.

alter table public.profiles
  add column if not exists plan_tier text not null default 'starter';

alter table public.profiles
  drop constraint if exists profiles_plan_tier_check;

alter table public.profiles
  add constraint profiles_plan_tier_check
  check (plan_tier in ('starter', 'growth'));
