-- Storefront blocks on the public booking page. Run after 014.
-- Supabase: Project → SQL Editor → New query → paste → Run.

alter table public.profiles
  add column if not exists hero_line text;

alter table public.profiles
  add column if not exists about_body text;

create table if not exists public.page_testimonials (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references public.profiles (id) on delete cascade,
  quote text not null,
  attribution text not null,
  detail text not null default '',
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists page_testimonials_vendor_idx
  on public.page_testimonials (vendor_id, sort_order);

create table if not exists public.page_faqs (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references public.profiles (id) on delete cascade,
  question text not null,
  answer text not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists page_faqs_vendor_idx
  on public.page_faqs (vendor_id, sort_order);

alter table public.page_testimonials enable row level security;
alter table public.page_faqs enable row level security;

drop policy if exists "page_testimonials_own" on public.page_testimonials;
create policy "page_testimonials_own"
  on public.page_testimonials for all
  using (auth.uid() = vendor_id)
  with check (auth.uid() = vendor_id);

drop policy if exists "page_testimonials_public_read" on public.page_testimonials;
create policy "page_testimonials_public_read"
  on public.page_testimonials for select
  using (
    exists (
      select 1 from public.profiles p
      where p.id = vendor_id and p.slug is not null
    )
  );

drop policy if exists "page_faqs_own" on public.page_faqs;
create policy "page_faqs_own"
  on public.page_faqs for all
  using (auth.uid() = vendor_id)
  with check (auth.uid() = vendor_id);

drop policy if exists "page_faqs_public_read" on public.page_faqs;
create policy "page_faqs_public_read"
  on public.page_faqs for select
  using (
    exists (
      select 1 from public.profiles p
      where p.id = vendor_id and p.slug is not null
    )
  );

drop policy if exists "service_categories_public_read" on public.service_categories;
create policy "service_categories_public_read"
  on public.service_categories for select
  using (
    exists (
      select 1 from public.profiles p
      where p.id = vendor_id and p.slug is not null
    )
  );
