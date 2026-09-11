-- Security hardening: lock down profile secrets and stop anon booking inserts.
-- Run in Supabase SQL editor after 026_pro_tools.sql.

-- 1) Secrets off the public profiles table (anon/authenticated could SELECT via profiles_public_read).
create table if not exists public.profile_secrets (
  vendor_id uuid primary key references public.profiles (id) on delete cascade,
  google_refresh_token text,
  zoom_refresh_token text,
  paystack_customer_code text,
  paystack_subscription_code text,
  paystack_email_token text,
  updated_at timestamptz not null default now()
);

alter table public.profile_secrets enable row level security;

drop policy if exists "profile_secrets_own" on public.profile_secrets;
create policy "profile_secrets_own"
  on public.profile_secrets for all
  using (auth.uid() = vendor_id)
  with check (auth.uid() = vendor_id);

revoke all on public.profile_secrets from anon;
grant select, insert, update, delete on public.profile_secrets to authenticated;

insert into public.profile_secrets (
  vendor_id,
  google_refresh_token,
  zoom_refresh_token,
  paystack_customer_code,
  paystack_subscription_code,
  paystack_email_token
)
select
  id,
  google_refresh_token,
  zoom_refresh_token,
  paystack_customer_code,
  paystack_subscription_code,
  paystack_email_token
from public.profiles
on conflict (vendor_id) do update set
  google_refresh_token = coalesce(
    excluded.google_refresh_token,
    public.profile_secrets.google_refresh_token
  ),
  zoom_refresh_token = coalesce(
    excluded.zoom_refresh_token,
    public.profile_secrets.zoom_refresh_token
  ),
  paystack_customer_code = coalesce(
    excluded.paystack_customer_code,
    public.profile_secrets.paystack_customer_code
  ),
  paystack_subscription_code = coalesce(
    excluded.paystack_subscription_code,
    public.profile_secrets.paystack_subscription_code
  ),
  paystack_email_token = coalesce(
    excluded.paystack_email_token,
    public.profile_secrets.paystack_email_token
  ),
  updated_at = now();

-- Strip secrets from the public-readable profiles row.
update public.profiles
set
  google_refresh_token = null,
  zoom_refresh_token = null,
  paystack_customer_code = null,
  paystack_subscription_code = null,
  paystack_email_token = null
where
  google_refresh_token is not null
  or zoom_refresh_token is not null
  or paystack_customer_code is not null
  or paystack_subscription_code is not null
  or paystack_email_token is not null;

revoke select (
  google_refresh_token,
  zoom_refresh_token,
  paystack_customer_code,
  paystack_subscription_code,
  paystack_email_token
) on public.profiles from anon;

revoke select (
  google_refresh_token,
  zoom_refresh_token,
  paystack_customer_code,
  paystack_subscription_code,
  paystack_email_token
) on public.profiles from authenticated;

revoke update (
  google_refresh_token,
  zoom_refresh_token,
  paystack_customer_code,
  paystack_subscription_code,
  paystack_email_token
) on public.profiles from authenticated;

grant all on public.profile_secrets to service_role;

-- 2) Bookings: only the service role / authenticated vendors create rows.
-- Public checkout uses SUPABASE_SERVICE_ROLE_KEY, not anon insert.
drop policy if exists "bookings_insert_public" on public.bookings;
revoke insert on public.bookings from anon;
