-- Deposit moat, trust surfaces, CRM-lite, visit reviews. Run after 028.

-- Cancellation / trust copy on the professional page
alter table profiles
  add column if not exists cancel_policy text;

alter table profiles
  add column if not exists expect_body text;

alter table profiles
  add column if not exists cancel_hours int;

-- Smarter deposit overrides on packages (nullable = use deposit_percent)
alter table services
  add column if not exists deposit_short_lead_percent int;

alter table services
  add column if not exists short_lead_days int;

alter table services
  add column if not exists deposit_returning_percent int;

alter table services
  add column if not exists deposit_peak_percent int;

-- No-show outcome tracking (deposit stays with pro unless marked waived/partial)
alter table bookings
  add column if not exists no_show_at timestamptz;

alter table bookings
  add column if not exists no_show_outcome text;

alter table bookings
  add column if not exists no_show_note text;

-- Visit reviews tied to a completed paid booking (not marketing held_reviews)
create table if not exists visit_reviews (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references bookings (id) on delete cascade,
  vendor_id uuid not null references profiles (id) on delete cascade,
  rating int not null check (rating between 1 and 5),
  body text not null check (char_length(body) between 1 and 600),
  display_name text not null check (char_length(display_name) between 1 and 80),
  publish boolean not null default false,
  created_at timestamptz not null default now(),
  unique (booking_id)
);

create index if not exists visit_reviews_vendor_publish_idx
  on visit_reviews (vendor_id, publish, created_at desc);

alter table visit_reviews enable row level security;

drop policy if exists visit_reviews_public_read on visit_reviews;
create policy visit_reviews_public_read on visit_reviews
  for select using (publish = true);

drop policy if exists visit_reviews_vendor_all on visit_reviews;
create policy visit_reviews_vendor_all on visit_reviews
  for all using (auth.uid() = vendor_id) with check (auth.uid() = vendor_id);

-- Portfolio / proof images for visual trades
create table if not exists page_portfolio (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references profiles (id) on delete cascade,
  image_url text not null,
  caption text not null default '',
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists page_portfolio_vendor_idx
  on page_portfolio (vendor_id, sort_order);

alter table page_portfolio enable row level security;

drop policy if exists page_portfolio_public_read on page_portfolio;
create policy page_portfolio_public_read on page_portfolio
  for select using (true);

drop policy if exists page_portfolio_vendor_all on page_portfolio;
create policy page_portfolio_vendor_all on page_portfolio
  for all using (auth.uid() = vendor_id) with check (auth.uid() = vendor_id);

-- CRM-lite client rollup per professional
create table if not exists clients (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references profiles (id) on delete cascade,
  email text not null,
  name text not null default '',
  phone text,
  preferred_service_id uuid references services (id) on delete set null,
  notes text not null default '',
  last_visit_at timestamptz,
  last_booking_id uuid references bookings (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (vendor_id, email)
);

create index if not exists clients_vendor_last_visit_idx
  on clients (vendor_id, last_visit_at desc nulls last);

alter table clients enable row level security;

drop policy if exists clients_vendor_all on clients;
create policy clients_vendor_all on clients
  for all using (auth.uid() = vendor_id) with check (auth.uid() = vendor_id);
