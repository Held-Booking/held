-- Secret for the pending checkout hold. Pay and extend require this column.
-- Run in Supabase: Project → SQL Editor → paste → Run.

alter table public.bookings
  add column if not exists hold_token text;

create index if not exists bookings_hold_token_idx
  on public.bookings (hold_token)
  where hold_token is not null;
