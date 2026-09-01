-- Profession language, scheduling rules. Run after 025.

alter table profiles
  add column if not exists booking_terms text not null default 'service';

alter table profiles
  add column if not exists travel_buffer_min int not null default 0;

alter table profiles
  add column if not exists booking_window_days int not null default 14;

alter table profiles
  add column if not exists same_day_booking boolean not null default true;
