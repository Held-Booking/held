-- Apple Calendar via iCloud CalDAV (app-specific password).
-- Apple has no calendar OAuth. Run in Supabase SQL editor after 021.

alter table public.profiles
  add column if not exists apple_caldav_user text;

alter table public.profiles
  add column if not exists apple_caldav_password text;

alter table public.profiles
  add column if not exists apple_caldav_url text;

alter table public.bookings
  add column if not exists apple_event_href text;

-- App passwords must not leak on the public booking page (anon can read profiles).
revoke select (apple_caldav_user, apple_caldav_password, apple_caldav_url)
  on public.profiles from anon;
