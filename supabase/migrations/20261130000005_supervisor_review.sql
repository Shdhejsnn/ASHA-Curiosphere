-- Phase 4: supervisor review.
-- A note when a form is returned to the ASHA, or an incentive line is rejected.
alter table public.form_submissions add column if not exists review_note text;
alter table public.incentive_entries add column if not exists review_note text;
alter table public.incentive_entries add column if not exists verified_by uuid references public.app_users(id);
alter table public.incentive_entries add column if not exists verified_at timestamptz;
-- When an alert was closed, and by whom.
alter table public.alerts add column if not exists closed_by uuid references public.app_users(id);
alter table public.alerts add column if not exists closed_at timestamptz;

create index if not exists form_submissions_status_idx on public.form_submissions (status, submitted_at desc);
