-- Recurring booking series. Run after 019.
-- Supabase: Project → SQL Editor → New query → paste → Run.

alter table public.services
  add column if not exists repeat_kind text;

alter table public.services
  add column if not exists repeat_count integer not null default 1;

create table if not exists public.booking_series (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references public.profiles (id) on delete cascade,
  service_id uuid not null references public.services (id) on delete cascade,
  customer_email text not null,
  customer_name text,
  customer_phone text,
  repeat_kind text not null,
  occurrence_count integer not null,
  status text not null default 'active',
  created_at timestamptz not null default now()
);

create index if not exists booking_series_vendor_idx
  on public.booking_series (vendor_id, status);

alter table public.bookings
  add column if not exists series_id uuid references public.booking_series (id) on delete set null;

alter table public.bookings
  add column if not exists series_index integer;

create index if not exists bookings_series_idx
  on public.bookings (series_id);

alter table public.booking_series enable row level security;

drop policy if exists "booking_series_own" on public.booking_series;
create policy "booking_series_own"
  on public.booking_series for all
  using (auth.uid() = vendor_id)
  with check (auth.uid() = vendor_id);
