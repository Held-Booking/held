-- Lock plan billing fields and integration secrets.
-- Run in Supabase SQL editor after 032_listing_kind.sql.
-- The app must be deployed with this migration: plan changes and secret
-- reads now go through the service role only.

create or replace function public.protect_profile_plan_columns()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  jwt_role text := coalesce(auth.role(), '');
begin
  if jwt_role = 'service_role' or current_user in ('postgres', 'supabase_admin') then
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.plan_tier := 'free';
    new.plan_status := 'active';
    new.plan_interval := null;
    new.plan_expires_at := timestamptz '2099-12-31 00:00:00+00';
    return new;
  end if;

  if new.plan_tier is distinct from old.plan_tier
     or new.plan_status is distinct from old.plan_status
     or new.plan_interval is distinct from old.plan_interval
     or new.plan_expires_at is distinct from old.plan_expires_at then
    raise exception 'Plan fields can only be changed by Held billing.';
  end if;

  return new;
end;
$$;

drop trigger if exists protect_profile_plan_columns on public.profiles;
create trigger protect_profile_plan_columns
  before insert or update on public.profiles
  for each row execute function public.protect_profile_plan_columns();

revoke update (
  plan_tier,
  plan_status,
  plan_interval,
  plan_expires_at
) on public.profiles from authenticated;

alter table public.profiles
  alter column plan_status set default 'active',
  alter column plan_expires_at set default timestamptz '2099-12-31 00:00:00+00';

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, plan_tier, plan_status, plan_expires_at)
  values (new.id, 'free', 'active', timestamptz '2099-12-31 00:00:00+00');
  return new;
end;
$$;

drop policy if exists "profile_secrets_own" on public.profile_secrets;
revoke all on public.profile_secrets from anon, authenticated;
grant all on public.profile_secrets to service_role;
