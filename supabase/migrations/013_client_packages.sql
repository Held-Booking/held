-- Multi-session packages. Remaining = total - used - open confirmed bookings.
-- Run in Supabase: Project → SQL Editor → New query → paste → Run.

alter table public.services
  add column if not exists session_count integer not null default 1;

alter table public.services
  drop constraint if exists services_session_count_check;

alter table public.services
  add constraint services_session_count_check
  check (session_count >= 1 and session_count <= 99);

create table if not exists public.client_packages (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references public.profiles (id) on delete cascade,
  service_id uuid not null references public.services (id) on delete cascade,
  customer_email text not null,
  customer_name text,
  customer_phone text,
  total_sessions integer not null check (total_sessions >= 1),
  used_sessions integer not null default 0 check (used_sessions >= 0),
  status text not null default 'active',
  created_at timestamptz not null default now(),
  check (used_sessions <= total_sessions)
);

create index if not exists client_packages_vendor_email_idx
  on public.client_packages (vendor_id, customer_email);

alter table public.bookings
  add column if not exists client_package_id uuid references public.client_packages (id) on delete set null;

create index if not exists bookings_client_package_idx
  on public.bookings (client_package_id);

alter table public.client_packages enable row level security;

drop policy if exists "client_packages_own" on public.client_packages;
create policy "client_packages_own"
  on public.client_packages for all
  using (auth.uid() = vendor_id)
  with check (auth.uid() = vendor_id);
