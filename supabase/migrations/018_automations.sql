-- Follow-up, win-back, and balance reminder stamps. Run after 017.
-- Supabase: Project → SQL Editor → New query → paste → Run.

alter table public.bookings
  add column if not exists completed_at timestamptz;

alter table public.bookings
  add column if not exists followup_sent_at timestamptz;

alter table public.bookings
  add column if not exists balance_reminded_at timestamptz;

create table if not exists public.client_winbacks (
  vendor_id uuid not null references public.profiles (id) on delete cascade,
  customer_email text not null,
  sent_at timestamptz not null default now(),
  primary key (vendor_id, customer_email)
);

alter table public.client_winbacks enable row level security;

create index if not exists bookings_completed_at_idx
  on public.bookings (completed_at)
  where completed_at is not null;
