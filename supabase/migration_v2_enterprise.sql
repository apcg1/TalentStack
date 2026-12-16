-- ============================================================================
-- TALENTSTACK V2 ENTERPRISE MIGRATION
-- 30-Day Recurring Subscriptions ($99 / $349 / $799 + Custom Enterprise)
-- Adaptive Knowledge + Applied Logic Assessments, 10x Company Hub + Storage,
-- Employer Candidate Rating Vault, Editable AI Interview Kits, Autonomous Hunt
-- ============================================================================

create extension if not exists pgcrypto;

-- 1. PROFILES: Recurring 30-Day Subscription Slots, Card-on-File & Hunt Quotas
alter table public.profiles
  alter column job_credits set default 0;

alter table public.profiles
  add column if not exists subscription_tier text not null default 'none',
  add column if not exists subscription_status text not null default 'inactive',
  add column if not exists active_job_slots integer not null default 0,
  add column if not exists current_period_end timestamptz,
  add column if not exists grace_period_until timestamptz,
  add column if not exists monthly_hunt_quota integer not null default 0,
  add column if not exists hunts_used_this_period integer not null default 0,
  add column if not exists square_customer_id text,
  add column if not exists default_square_card_id text,
  add column if not exists billing_company text,
  add column if not exists billing_email text,
  add column if not exists billing_postal_code text,
  add column if not exists auto_renew boolean not null default true,
  add column if not exists scheduling_url text,
  add column if not exists phone text,
  add column if not exists sms_opt_in boolean not null default false,
  add column if not exists sms_opt_in_at timestamptz;

-- Remove unpaid free starter credits so 0 free posts are given away
update public.profiles p
set job_credits = 0
where coalesce(p.job_credits, 0) > 0
  and not exists (
    select 1 from public.square_orders o
    where o.employer_id = p.id and o.status = 'completed'
  );

-- Ensure square_orders exists and supports recurring renewals
create table if not exists public.square_orders (
  id uuid primary key default gen_random_uuid(),
  employer_id uuid not null references public.profiles(id) on delete cascade,
  plan_key text not null,
  credits_granted integer not null default 0,
  slots_granted integer not null default 0,
  amount_cents integer not null,
  currency text not null default 'USD',
  square_payment_link_id text,
  square_order_id text,
  square_payment_id text,
  target_job_id uuid,
  is_renewal boolean not null default false,
  status text not null default 'pending',
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

alter table public.square_orders
  add column if not exists slots_granted integer not null default 0,
  add column if not exists is_renewal boolean not null default false;

-- 2. COMPANIES: 10x Branded Storefront Columns + Storage Bucket
create table if not exists public.companies (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  name text not null,
  slug text not null unique,
  verified boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.companies
  add column if not exists logo_url text,
  add column if not exists banner_url text,
  add column if not exists tagline text,
  add column if not exists industry text,
  add column if not exists company_size text,
  add column if not exists hq_location text,
  add column if not exists work_policy text default 'Onsite / Hybrid',
  add column if not exists website_url text,
  add column if not exists why_work_here text,
  add column if not exists benefits jsonb not null default '[]'::jsonb,
  add column if not exists hiring_steps jsonb not null default '[]'::jsonb,
  add column if not exists culture_photos jsonb not null default '[]'::jsonb,
  add column if not exists video_url text,
  add column if not exists updated_at timestamptz not null default now();

-- Public Supabase Storage bucket for Company Logos & Hero Banners
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'company-media',
  'company-media',
  true,
  5242880,
  array['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml']
)
on conflict (id) do update
  set public = true,
      file_size_limit = 5242880;

drop policy if exists "Public can view company media" on storage.objects;
create policy "Public can view company media"
  on storage.objects for select
  using (bucket_id = 'company-media');

drop policy if exists "Authenticated users upload own company media" on storage.objects;
create policy "Authenticated users upload own company media"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'company-media'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Authenticated users update own company media" on storage.objects;
create policy "Authenticated users update own company media"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'company-media'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- 3. JOBS: Pay Transparency, Assessment Flags & Autonomous Hunt Settings
alter table public.jobs
  add column if not exists pay_min numeric,
  add column if not exists pay_max numeric,
  add column if not exists benefits_summary text,
  add column if not exists company_logo_url text,
  add column if not exists company_slug text,
  add column if not exists assessment_enabled boolean not null default true,
  add column if not exists logic_enabled boolean not null default false,
  add column if not exists hunt_mode text not null default 'off',
  add column if not exists hunt_min_fit integer not null default 75,
  add column if not exists hunt_min_knowledge integer not null default 70,
  add column if not exists hunt_min_logic integer not null default 70,
  add column if not exists required_license text,
  add column if not exists paused_by_billing boolean not null default false;

-- Enforce Active 30-Day Subscription Slots (Zero Free Direct Job Posts)
create or replace function public.enforce_employer_job_credits()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
declare
  v_credits integer;
  v_slots integer;
  v_tier text;
  v_status text;
  v_period_end timestamptz;
  v_grace_until timestamptz;
  v_open_count integer;
  v_has_active_sub boolean := false;
begin
  -- External aggregated jobs bypass employer billing
  if new.is_external = true or new.employer_id is null then
    return new;
  end if;

  -- Only enforce when publishing an open job
  if coalesce(new.status, 'open') <> 'open' then
    return new;
  end if;

  select
    coalesce(job_credits, 0),
    coalesce(active_job_slots, 0),
    coalesce(subscription_tier, 'none'),
    coalesce(subscription_status, 'inactive'),
    current_period_end,
    grace_period_until
  into v_credits, v_slots, v_tier, v_status, v_period_end, v_grace_until
  from public.profiles
  where id = new.employer_id
  for update;

  if v_slots > 0 and (
    (v_status = 'active' and v_period_end is not null and v_period_end > now())
    or (v_status = 'past_due' and v_grace_until is not null and v_grace_until > now())
  ) then
    v_has_active_sub := true;
  end if;

  if v_has_active_sub then
    select count(*)
      into v_open_count
      from public.jobs
      where employer_id = new.employer_id
        and is_external = false
        and status = 'open'
        and (tg_op = 'INSERT' or id <> new.id);

    if v_open_count < v_slots then
      if v_tier in ('scale_15', 'enterprise') then
        new.is_featured := true;
      end if;
      if new.expires_at is null then
        new.expires_at := now() + interval '30 days';
      end if;
      return new;
    end if;

    -- Fall through to legacy paid single credits if employer has any banked
    if v_credits > 0 then
      update public.profiles
        set job_credits = job_credits - 1
        where id = new.employer_id;
      return new;
    end if;

    raise exception 'All % active job slots on your current plan are in use. Close a filled role or upgrade your plan at /pricing.', v_slots;
  end if;

  if v_credits > 0 then
    update public.profiles
      set job_credits = job_credits - 1
      where id = new.employer_id;
    return new;
  end if;

  raise exception 'Active 30-day hiring plan required. Visit /pricing to activate a job slot starting at $99/mo.';
end;
$$;

drop trigger if exists trg_enforce_employer_job_credits on public.jobs;
create trigger trg_enforce_employer_job_credits
  before insert on public.jobs
  for each row
  execute function public.enforce_employer_job_credits();

-- 4. JOB ASSESSMENTS (Role Knowledge + Applied Logic Questions)
create table if not exists public.job_assessments (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null unique references public.jobs(id) on delete cascade,
  employer_id uuid not null references public.profiles(id) on delete cascade,
  role_category text not null default 'general',
  logic_recommended boolean not null default false,
  logic_enabled boolean not null default false,
  passing_score integer not null default 70,
  questions jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 5. APPLICATIONS & ASSESSMENT SUBMISSIONS
alter table public.applications
  add column if not exists candidate_name text,
  add column if not exists candidate_email text,
  add column if not exists candidate_phone text,
  add column if not exists resume_text text,
  add column if not exists resume_url text,
  add column if not exists match_score integer,
  add column if not exists knowledge_score integer,
  add column if not exists logic_score integer,
  add column if not exists combined_score integer,
  add column if not exists ai_brief jsonb not null default '[]'::jsonb,
  add column if not exists screening_status text not null default 'pending',
  add column if not exists pipeline_stage text not null default 'new',
  add column if not exists source_channel text not null default 'direct',
  add column if not exists integrity_flag text not null default 'Natural Pace',
  add column if not exists completion_seconds integer,
  add column if not exists paste_count integer not null default 0,
  add column if not exists tab_switches integer not null default 0,
  add column if not exists meets_employer_standards boolean not null default true,
  add column if not exists hunt_prospect_id uuid;

create table if not exists public.assessment_submissions (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null unique references public.applications(id) on delete cascade,
  job_id uuid not null references public.jobs(id) on delete cascade,
  answers jsonb not null default '[]'::jsonb,
  graded_breakdown jsonb not null default '[]'::jsonb,
  knowledge_score integer not null default 0,
  logic_score integer,
  total_score integer not null default 0,
  passed boolean not null default false,
  completion_seconds integer not null default 0,
  paste_count integer not null default 0,
  tab_switches integer not null default 0,
  integrity_flag text not null default 'Natural Pace',
  created_at timestamptz not null default now()
);

-- 6. EMPLOYER CANDIDATE RATING & REVIEW VAULT
create table if not exists public.candidate_reviews (
  id uuid primary key default gen_random_uuid(),
  employer_id uuid not null references public.profiles(id) on delete cascade,
  application_id uuid not null references public.applications(id) on delete cascade,
  job_id uuid references public.jobs(id) on delete set null,
  candidate_email text,
  candidate_name text,
  skills_stars integer not null default 0 check (skills_stars between 0 and 5),
  experience_stars integer not null default 0 check (experience_stars between 0 and 5),
  screening_stars integer not null default 0 check (screening_stars between 0 and 5),
  communication_stars integer not null default 0 check (communication_stars between 0 and 5),
  overall_rating numeric(3,2) not null default 0,
  tags text[] not null default '{}',
  private_notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (employer_id, application_id)
);

-- 7. EDITABLE AI INTERVIEW TOOLKITS
create table if not exists public.interview_kits (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null unique references public.applications(id) on delete cascade,
  job_id uuid not null references public.jobs(id) on delete cascade,
  employer_id uuid not null references public.profiles(id) on delete cascade,
  focus_summary text,
  questions jsonb not null default '[]'::jsonb,
  debrief_notes text,
  ai_debrief_summary text,
  recommendation text not null default 'pending',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 8. CUSTOM ENTERPRISE INQUIRIES (Alerts Owner Immediately)
create table if not exists public.enterprise_inquiries (
  id uuid primary key default gen_random_uuid(),
  employer_id uuid references public.profiles(id) on delete set null,
  company_name text not null,
  contact_name text not null,
  work_email text not null,
  phone text,
  target_slots text not null,
  notes text,
  status text not null default 'new',
  created_at timestamptz not null default now()
);

-- 9. AUTONOMOUS AI HUNT PROSPECTS & GLOBAL OPT-OUT SUPPRESSION
create table if not exists public.hunt_prospects (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.jobs(id) on delete cascade,
  employer_id uuid not null references public.profiles(id) on delete cascade,
  full_name text not null,
  headline text,
  location text,
  source_url text,
  signal_type text not null default 'open_to_work',
  signal_label text not null default '#OpenToWork Signal',
  signal_snippet text,
  email text,
  phone text,
  sms_consent boolean not null default false,
  sms_consented_at timestamptz,
  profile_fit_score integer not null default 0,
  knowledge_score integer,
  logic_score integer,
  combined_score integer,
  outreach_subject text,
  outreach_body text,
  outreach_status text not null default 'discovered',
  invite_token text not null unique default encode(gen_random_bytes(18), 'hex'),
  contacted_at timestamptz,
  nudged_at timestamptz,
  screened_at timestamptz,
  application_id uuid references public.applications(id) on delete set null,
  employer_override boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_hunt_prospects_job on public.hunt_prospects(job_id, outreach_status);
create index if not exists idx_hunt_prospects_token on public.hunt_prospects(invite_token);

create table if not exists public.outreach_suppressions (
  id uuid primary key default gen_random_uuid(),
  email text,
  phone text,
  channel text not null default 'all',
  reason text not null default 'user_opt_out',
  created_at timestamptz not null default now()
);

create index if not exists idx_outreach_suppressions_email on public.outreach_suppressions(lower(email));
create index if not exists idx_outreach_suppressions_phone on public.outreach_suppressions(phone);

-- 10. COMPANY TALENT POOL DROP-BOX & CANDIDATE ALERTS
create table if not exists public.talent_pool_leads (
  id uuid primary key default gen_random_uuid(),
  company_id uuid references public.companies(id) on delete cascade,
  employer_id uuid references public.profiles(id) on delete cascade,
  full_name text not null,
  email text not null,
  phone text,
  sms_consent boolean not null default false,
  target_role text,
  resume_summary text,
  linkedin_url text,
  created_at timestamptz not null default now()
);
