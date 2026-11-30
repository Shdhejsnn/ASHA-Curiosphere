-- Phase 3: keep the full rule hits on each alert (reason and action in English
-- and Hindi, rule id, level) so the alert screen and supervisors can show them
-- without re-running the rules.
alter table public.alerts add column if not exists details jsonb not null default '[]'::jsonb;

-- Incentive lines point at the person too, so one-time items can be checked.
alter table public.incentive_entries add column if not exists member_id uuid references public.members(id);
alter table public.incentive_entries add column if not exists rate_ref text;

create index if not exists incentive_entries_month_idx on public.incentive_entries (asha_id, claim_month);
create index if not exists alerts_member_idx on public.alerts (member_id, status);
