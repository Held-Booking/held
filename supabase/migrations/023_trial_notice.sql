-- Trial midpoint notice. Sent once when seven days or fewer remain.

alter table public.profiles
  add column if not exists trial_notice_sent_at timestamptz;
