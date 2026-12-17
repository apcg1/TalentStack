-- ============================================================================
-- TALENTSTACK V6: USER PREFERRED US LOCATION & SAVED DEFAULT LISTING FILTERS
-- Safe & Idempotent: Run in Supabase SQL Editor (Project: njdwrexfhregijvovclf)
-- ============================================================================

alter table public.profiles
  add column if not exists preferred_location text,
  add column if not exists default_job_filters jsonb not null default '{}'::jsonb,
  add column if not exists default_employer_filters jsonb not null default '{}'::jsonb;
