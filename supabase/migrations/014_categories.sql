-- Package categories for the public page. Run after 013.
-- Supabase: Project → SQL Editor → New query → paste → Run.

create table if not exists public.service_categories (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references public.profiles (id) on delete cascade,
  name text not null,
  icon text not null default '',
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists service_categories_vendor_idx
  on public.service_categories (vendor_id, sort_order);

alter table public.services
  add column if not exists category_id uuid references public.service_categories (id) on delete set null;

create index if not exists services_category_idx
  on public.services (category_id);

alter table public.service_categories enable row level security;

drop policy if exists "service_categories_own" on public.service_categories;
create policy "service_categories_own"
  on public.service_categories for all
  using (auth.uid() = vendor_id)
  with check (auth.uid() = vendor_id);
