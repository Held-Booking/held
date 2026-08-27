-- Client portal magic links. Run after 016.
-- Supabase: Project → SQL Editor → New query → paste → Run.

create table if not exists public.client_sessions (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  token_hash text not null unique,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index if not exists client_sessions_email_idx
  on public.client_sessions (email, created_at desc);

create index if not exists bookings_customer_email_idx
  on public.bookings (lower(customer_email));

alter table public.client_sessions enable row level security;
