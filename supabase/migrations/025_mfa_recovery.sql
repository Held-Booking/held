-- One-time recovery codes for the optional authenticator lock.
-- Hashes only. Plain codes are shown once in Settings.
-- Run in Supabase: Project → SQL Editor → paste → Run.
-- Also turn on TOTP under Authentication → Multi-Factor.

create table if not exists public.mfa_recovery_codes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  code_hash text not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);

create unique index if not exists mfa_recovery_codes_hash_idx
  on public.mfa_recovery_codes (user_id, code_hash);

create index if not exists mfa_recovery_codes_user_idx
  on public.mfa_recovery_codes (user_id)
  where used_at is null;

alter table public.mfa_recovery_codes enable row level security;

revoke all on public.mfa_recovery_codes from anon, authenticated;
grant all on public.mfa_recovery_codes to service_role;
