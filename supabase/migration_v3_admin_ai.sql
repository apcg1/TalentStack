-- ============================================================================
-- TALENTSTACK V3: SUPER-ADMIN CONSOLE, GLOBAL SETTINGS & AI LOGIC TRAINING LAB
-- Safe & Idempotent: Run in Supabase SQL Editor (Project: njdwrexfhregijvovclf)
-- ============================================================================

create extension if not exists pgcrypto;

-- 1. PROFILES: Super-Admin Flag & Display Name
alter table public.profiles
  add column if not exists is_admin boolean not null default false,
  add column if not exists full_name text;

create index if not exists idx_profiles_is_admin on public.profiles(is_admin) where is_admin = true;

-- Allow Super-Admins to post & test jobs without consuming paid Square slots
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
  v_role text;
  v_is_admin boolean := false;
  v_period_end timestamptz;
  v_grace_until timestamptz;
  v_open_count integer;
  v_has_active_sub boolean := false;
begin
  if new.is_external = true or new.employer_id is null then
    return new;
  end if;

  if coalesce(new.status, 'open') <> 'open' then
    return new;
  end if;

  select
    coalesce(job_credits, 0),
    coalesce(active_job_slots, 0),
    coalesce(subscription_tier, 'none'),
    coalesce(subscription_status, 'inactive'),
    coalesce(role, 'candidate'),
    coalesce(is_admin, false),
    current_period_end,
    grace_period_until
  into v_credits, v_slots, v_tier, v_status, v_role, v_is_admin, v_period_end, v_grace_until
  from public.profiles
  where id = new.employer_id
  for update;

  if v_is_admin = true or v_role = 'admin' then
    if new.expires_at is null then
      new.expires_at := now() + interval '30 days';
    end if;
    return new;
  end if;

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

-- 2. GLOBAL PLATFORM SETTINGS, AI ENGINE CONFIG & LAUNCH VAULT
create table if not exists public.platform_settings (
  id text primary key default 'global',
  settings jsonb not null default '{}'::jsonb,
  ai_config jsonb not null default '{}'::jsonb,
  launch_checklist jsonb not null default '{}'::jsonb,
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);

alter table public.platform_settings enable row level security;

insert into public.platform_settings (id)
values ('global')
on conflict (id) do nothing;

-- 3. AI FEW-SHOT CALIBRATION & BENCHMARK VAULT
create table if not exists public.ai_training_examples (
  id uuid primary key default gen_random_uuid(),
  task_type text not null default 'resume_fit'
    check (task_type in ('resume_fit', 'logic_assessment', 'short_answer_grading', 'interview_kit')),
  role_context text not null,
  input_sample text not null,
  expected_output text not null,
  target_score integer check (target_score is null or (target_score between 0 and 100)),
  coaching_note text,
  is_active boolean not null default true,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.ai_training_examples enable row level security;

create index if not exists idx_ai_training_examples_active
  on public.ai_training_examples(task_type, is_active, created_at desc);

-- 4. ADMIN AUDIT LOGS
create table if not exists public.admin_audit_logs (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid references public.profiles(id) on delete set null,
  admin_email text,
  action text not null,
  target_info text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.admin_audit_logs enable row level security;

create index if not exists idx_admin_audit_logs_created
  on public.admin_audit_logs(created_at desc);

-- 5. AUTO-PROMOTE EXISTING OWNER ACCOUNT (IF ALREADY REGISTERED IN AUTH.USERS)
insert into public.profiles (id, role, is_admin, active_job_slots, subscription_tier, subscription_status)
select
  u.id,
  'admin',
  true,
  99,
  'enterprise',
  'active'
from auth.users u
where lower(u.email) = 'allpowernj@gmail.com'
on conflict (id) do update
  set is_admin = true,
      active_job_slots = greatest(public.profiles.active_job_slots, 99);
