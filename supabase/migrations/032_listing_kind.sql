-- Appointments (timed slots) vs services (deliverable / project dates).
-- Default keeps existing packages in the appointment list.

alter table public.services
  add column if not exists listing_kind text not null default 'appointment';

alter table public.services
  drop constraint if exists services_listing_kind_check;

alter table public.services
  add constraint services_listing_kind_check
  check (listing_kind in ('appointment', 'service'));

comment on column public.services.listing_kind is
  'appointment = timed slot; service = deliverable or project with a booked date';
