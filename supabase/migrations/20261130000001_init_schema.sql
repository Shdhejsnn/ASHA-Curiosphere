-- ASHA Awaaz: core schema (Phase 0)
-- Households and members are the backbone; every form the ASHA fills is stored
-- as one row in form_submissions, keyed by a form code (F1..F14) and holding the
-- field values as JSON, so new or state-specific forms need no schema change.

create extension if not exists "pgcrypto";

-- Places ------------------------------------------------------------------
create table public.villages (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  hamlet text,
  sub_centre text not null,
  phc text not null,
  block text not null,
  district text not null,
  state text not null,
  created_at timestamptz not null default now()
);

-- People who use the app (demo logins; real auth comes in a later phase) ---
create table public.app_users (
  id uuid primary key default gen_random_uuid(),
  role text not null check (role in ('asha', 'anm', 'facilitator', 'cho', 'mo')),
  name text not null,
  phone text,
  language text not null default 'hi',
  village_id uuid references public.villages(id),
  supervisor_id uuid references public.app_users(id),
  demo_pin text, -- demo only; replaced by proper authentication before any pilot
  created_at timestamptz not null default now()
);

-- F1: household and family folder -----------------------------------------
create table public.households (
  id uuid primary key default gen_random_uuid(),
  village_id uuid not null references public.villages(id),
  asha_id uuid not null references public.app_users(id),
  household_no int not null,
  head_name text not null,
  house_type text,
  toilet text,
  drinking_water text,
  electricity text,
  motor_vehicle text,
  cooking_fuel text,
  phone text,
  landmark text,
  last_survey_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (village_id, household_no)
);

create table public.members (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  name text not null,
  sex text check (sex in ('F', 'M', 'O')),
  date_of_birth date,
  age_years int,
  relation_to_head text,
  marital_status text,
  phone text,
  health_insurance text,
  residence_status text not null default 'resident'
    check (residence_status in ('resident', 'migrated_for_work', 'migrated_out', 'deceased')),
  -- quick flags used by due lists; the source of truth stays in form_submissions
  is_pregnant boolean not null default false,
  lmp_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Every submitted form ------------------------------------------------------
create table public.form_submissions (
  id uuid primary key default gen_random_uuid(),
  form_code text not null,           -- F1..F14, see the build plan
  form_version text not null default 'national-v1',
  visit_label text,                  -- e.g. 'day-7' for HBNC, '9-months' for HBYC
  household_id uuid references public.households(id),
  member_id uuid references public.members(id),
  asha_id uuid not null references public.app_users(id),
  data jsonb not null default '{}'::jsonb,       -- field values
  field_meta jsonb not null default '{}'::jsonb, -- per field: source, confidence, confirmed
  transcript text,
  audio_path text,
  risk_level text check (risk_level in ('green', 'amber', 'red')),
  triggered_rules text[] not null default '{}',
  status text not null default 'submitted'
    check (status in ('draft', 'submitted', 'verified', 'returned')),
  submitted_at timestamptz,
  verified_by uuid references public.app_users(id),
  verified_at timestamptz,
  created_at timestamptz not null default now()
);
create index form_submissions_member_idx on public.form_submissions (member_id, form_code);
create index form_submissions_asha_idx on public.form_submissions (asha_id, submitted_at desc);

-- Due items (next HBNC day, next vaccine, next CBAC...) ----------------------
create table public.schedule_items (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members(id) on delete cascade,
  form_code text not null,
  item text not null,
  due_date date not null,
  grace_end date,
  status text not null default 'due' check (status in ('due', 'done', 'missed', 'cancelled')),
  submission_id uuid references public.form_submissions(id),
  created_at timestamptz not null default now()
);
create index schedule_items_due_idx on public.schedule_items (status, due_date);

-- Danger alerts and referrals ------------------------------------------------
create table public.alerts (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid references public.form_submissions(id),
  member_id uuid references public.members(id),
  asha_id uuid not null references public.app_users(id),
  level text not null check (level in ('amber', 'red')),
  rules text[] not null default '{}',
  reason text not null,
  status text not null default 'open' check (status in ('open', 'acknowledged', 'escalated', 'closed')),
  referral_decision text check (referral_decision in ('referred', 'refused', 'already_at_facility')),
  refusal_reason text,
  referral_facility text,
  outcome text,
  acknowledged_by uuid references public.app_users(id),
  acknowledged_at timestamptz,
  escalated_at timestamptz,
  created_at timestamptz not null default now()
);
create index alerts_open_idx on public.alerts (status, created_at desc);

-- Incentive ledger -------------------------------------------------------------
create table public.incentive_entries (
  id uuid primary key default gen_random_uuid(),
  asha_id uuid not null references public.app_users(id),
  activity_code text not null,
  description text not null,
  amount_inr int not null,
  claim_month date not null, -- first day of the month
  submission_id uuid references public.form_submissions(id),
  status text not null default 'logged' check (status in ('logged', 'claimed', 'verified', 'rejected', 'paid')),
  created_at timestamptz not null default now()
);

-- Row level security --------------------------------------------------------------
-- DEMO ONLY: the hackathon build runs with the publishable key and synthetic data,
-- so the anon role may read and write these tables. Replace with per-user policies
-- (Supabase Auth + area checks) before any real data is stored.
do $$
declare t text;
begin
  foreach t in array array['villages','app_users','households','members','form_submissions',
                           'schedule_items','alerts','incentive_entries']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "demo anon full access" on public.%I for all to anon, authenticated using (true) with check (true)', t);
  end loop;
end $$;

-- Live updates for the supervisor dashboard
alter publication supabase_realtime add table public.alerts;
alter publication supabase_realtime add table public.form_submissions;
