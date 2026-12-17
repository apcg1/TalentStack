-- ============================================================================
-- TALENTSTACK V5: USA-ONLY SYNDICATION & SOLE-OWNER MODERATION / ACCOUNT LOCKS
-- Run in Supabase SQL Editor (Project: njdwrexfhregijvovclf)
-- ============================================================================

-- 1. JOBS: Source Label, Flagging, Warning & Owner Takedown Columns
alter table public.jobs
  add column if not exists external_source text,
  add column if not exists is_flagged boolean not null default false,
  add column if not exists flag_reason text,
  add column if not exists flagged_at timestamptz,
  add column if not exists warning_count integer not null default 0,
  add column if not exists last_warning_reason text,
  add column if not exists last_warned_at timestamptz,
  add column if not exists moderation_status text not null default 'active',
  add column if not exists removed_by_admin boolean not null default false,
  add column if not exists removal_reason text,
  add column if not exists removed_at timestamptz;

create index if not exists idx_jobs_moderation_state
  on public.jobs(moderation_status, is_flagged, removed_by_admin);

-- 2. PROFILES: Account Policy Warning Columns
alter table public.profiles
  add column if not exists warning_count integer not null default 0,
  add column if not exists last_warning_reason text,
  add column if not exists last_warned_at timestamptz;

-- 3. PLATFORM SETTINGS: Syndication Configuration Column
alter table public.platform_settings
  add column if not exists syndication_config jsonb not null default '{}'::jsonb;

-- 4. ENSURE ONLY THE SOLE OWNER ACCOUNT HOLDS ADMIN PRIVILEGES
update public.profiles p
set
  is_admin = false,
  role = case when p.role = 'admin' then 'employer' else p.role end
where (p.is_admin = true or p.role = 'admin')
  and not exists (
    select 1
    from auth.users u
    where u.id = p.id
      and lower(u.email) = 'allpowernj@gmail.com'
  );

-- 5. DB TRIGGER: ONLY SERVICE-ROLE (OWNER ADMIN API) MAY DELETE PROFILES OR CHANGE ADMIN/WARNING FIELDS
create or replace function public.enforce_owner_only_profile_controls()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
declare
  v_jwt_role text := coalesce(current_setting('request.jwt.claim.role', true), '');
  v_is_service boolean := false;
begin
  if v_jwt_role = 'service_role' or current_user in ('postgres', 'supabase_admin', 'service_role') then
    v_is_service := true;
  end if;

  if tg_op = 'DELETE' then
    if not v_is_service then
      raise exception 'Forbidden: Only the platform owner may delete user accounts.';
    end if;
    return old;
  end if;

  if not v_is_service then
    if tg_op = 'INSERT' then
      new.is_admin := false;
      if coalesce(new.role, 'candidate') = 'admin' then
        new.role := 'candidate';
      end if;
      new.warning_count := 0;
      new.last_warning_reason := null;
      new.last_warned_at := null;
    elsif tg_op = 'UPDATE' then
      new.is_admin := old.is_admin;
      if coalesce(new.role, 'candidate') = 'admin' and coalesce(old.role, 'candidate') <> 'admin' then
        new.role := old.role;
      end if;
      new.warning_count := old.warning_count;
      new.last_warning_reason := old.last_warning_reason;
      new.last_warned_at := old.last_warned_at;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_owner_only_profile_controls on public.profiles;
create trigger trg_owner_only_profile_controls
  before insert or update or delete on public.profiles
  for each row
  execute function public.enforce_owner_only_profile_controls();

-- 6. DB TRIGGER: ONLY SERVICE-ROLE (OWNER ADMIN API) MAY DELETE JOBS OR ALTER MODERATION / REOPEN REMOVED JOBS
create or replace function public.enforce_owner_only_job_moderation()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
declare
  v_jwt_role text := coalesce(current_setting('request.jwt.claim.role', true), '');
  v_is_service boolean := false;
begin
  if v_jwt_role = 'service_role' or current_user in ('postgres', 'supabase_admin', 'service_role') then
    v_is_service := true;
  end if;

  if tg_op = 'DELETE' then
    if not v_is_service then
      raise exception 'Forbidden: Only the platform owner may delete job postings.';
    end if;
    return old;
  end if;

  if tg_op = 'UPDATE' and not v_is_service then
    new.is_flagged := old.is_flagged;
    new.flag_reason := old.flag_reason;
    new.flagged_at := old.flagged_at;
    new.warning_count := old.warning_count;
    new.last_warning_reason := old.last_warning_reason;
    new.last_warned_at := old.last_warned_at;
    new.moderation_status := old.moderation_status;
    new.removed_by_admin := old.removed_by_admin;
    new.removal_reason := old.removal_reason;
    new.removed_at := old.removed_at;

    if old.removed_by_admin = true and coalesce(new.status, 'closed') = 'open' then
      raise exception 'Forbidden: This posting was removed by the platform owner and cannot be reopened.';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_owner_only_job_moderation on public.jobs;
create trigger trg_owner_only_job_moderation
  before update or delete on public.jobs
  for each row
  execute function public.enforce_owner_only_job_moderation();

-- 7. REMOVE EXISTING EXTERNAL JOBS THAT DO NOT MATCH STRICT UNITED STATES ALLOWLIST
delete from public.jobs
where is_external = true
  and (
    location is null
    or trim(location) = ''
    or location ~* '\m(worldwide|anywhere|global|international|emea|latam|apac|europe|canada|united kingdom|uk)\M'
    or coalesce(salary_range, '') ~ '(€|£|₹|\mEUR\M|\mGBP\M|\mCAD\M|\mAUD\M)'
    or not (
      location ~* '\m(usa|u\.s\.a\.|united states|u\.s\.|us only|usa only|us remote|alabama|alaska|arizona|arkansas|california|colorado|connecticut|delaware|florida|georgia|hawaii|idaho|illinois|indiana|iowa|kansas|kentucky|louisiana|maine|maryland|massachusetts|michigan|minnesota|mississippi|missouri|montana|nebraska|nevada|new hampshire|new jersey|new mexico|new york|north carolina|north dakota|ohio|oklahoma|oregon|pennsylvania|rhode island|south carolina|south dakota|tennessee|texas|utah|vermont|virginia|washington|west virginia|wisconsin|wyoming|district of columbia|puerto rico)\M'
      or location ~ ',\s*(AL|AK|AZ|AR|CA|CO|CT|DE|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY|DC|PR|US)(\M|$)'
      or trim(upper(location)) in ('US', 'USA')
    )
  );
