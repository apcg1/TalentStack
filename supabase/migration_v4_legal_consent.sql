-- ============================================================================
-- TALENTSTACK V4: CLICKWRAP LEGAL CONSENT & EMPLOYER ATTESTATION AUDIT TRAIL
-- Safe & Idempotent: Run in Supabase SQL Editor (Project: njdwrexfhregijvovclf)
-- ============================================================================

alter table public.profiles
  add column if not exists terms_accepted_at timestamptz,
  add column if not exists terms_version text;

alter table public.applications
  add column if not exists terms_accepted_at timestamptz,
  add column if not exists terms_version text;

alter table public.jobs
  add column if not exists employer_attested_at timestamptz,
  add column if not exists terms_version text;
