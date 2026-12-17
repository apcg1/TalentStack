import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { createClient as createAdminClient } from '@supabase/supabase-js';
import { createClient as createServerSupabase } from '@/lib/supabase/server';
import { getRuntimeEnv } from '@/lib/env';
import {
  DEFAULT_JOB_FILTER_PREFERENCES,
  extractCloudflareEdgeUsLocation,
  getClosestTargetUsCities,
  resolveUsLocationCoordinates,
  sanitizeJobFilterPreferences,
  type JobFilterPreferences,
  type NearbyCityOption,
} from '@/lib/jobs/us-geo';
import CandidateWorkspaceClient, {
  type CandidateApplicationRow,
} from '@/components/CandidateWorkspaceClient';

export const dynamic = 'force-dynamic';

export default async function CandidateDashboardPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const initialTab = params.tab === 'resume' ? 'resume' : 'applications';

  const supabaseUser = await createServerSupabase();
  const {
    data: { user },
  } = await supabaseUser.auth.getUser();

  if (!user) {
    redirect('/login?next=/dashboard/candidate');
  }

  const hdrs = await headers();
  const edge = await extractCloudflareEdgeUsLocation(hdrs);

  const env = await getRuntimeEnv();
  const applications: CandidateApplicationRow[] = [];
  let savedFilters: JobFilterPreferences = DEFAULT_JOB_FILTER_PREFERENCES;
  let preferredLoc = edge.locationLabel || '';

  if (env.supabaseUrl && env.supabaseServiceRoleKey) {
    const admin = createAdminClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
      auth: { persistSession: false },
    });

    const filterExpr = user.email
      ? `candidate_id.eq.${user.id},candidate_email.ilike.${user.email}`
      : `candidate_id.eq.${user.id}`;

    const [{ data: rawApps }, { data: prof }] = await Promise.all([
      admin
        .from('applications')
        .select(
          'id, job_id, pipeline_stage, screening_status, created_at, jobs(title, company_name, location)'
        )
        .or(filterExpr)
        .order('created_at', { ascending: false })
        .limit(50),
      admin.from('profiles').select('*').eq('id', user.id).maybeSingle(),
    ]);

    for (const row of rawApps || []) {
      const jobInfo = Array.isArray(row.jobs) ? row.jobs[0] : row.jobs;
      applications.push({
        id: String(row.id),
        jobId: String(row.job_id),
        jobTitle: jobInfo?.title || 'Open Role',
        companyName: jobInfo?.company_name || 'Employer',
        location: jobInfo?.location || 'United States',
        stage: row.pipeline_stage || 'new',
        screeningStatus: row.screening_status || 'completed',
        createdAt: row.created_at,
      });
    }

    const profRec = (prof || {}) as Record<string, unknown>;
    const dbFilters = profRec.default_job_filters as Partial<JobFilterPreferences> | undefined;
    const metaFilters = user.user_metadata?.default_job_filters as
      | Partial<JobFilterPreferences>
      | undefined;

    const chosenFilters =
      dbFilters && Object.keys(dbFilters).length > 0 ? dbFilters : metaFilters;
    if (chosenFilters && Object.keys(chosenFilters).length > 0) {
      savedFilters = sanitizeJobFilterPreferences(chosenFilters);
    }

    const savedLoc =
      (typeof profRec.preferred_location === 'string' && profRec.preferred_location.trim()) ||
      (typeof user.user_metadata?.preferred_location === 'string' &&
        user.user_metadata.preferred_location.trim()) ||
      '';

    if (!savedFilters.useAutoLocation && savedFilters.anchorLocation.trim()) {
      preferredLoc = savedFilters.anchorLocation.trim();
    } else if (savedLoc) {
      preferredLoc = savedLoc;
    }
  }

  const anchorPoint = resolveUsLocationCoordinates(preferredLoc);
  const closestCities: NearbyCityOption[] =
    anchorPoint.lat !== null && anchorPoint.lon !== null
      ? getClosestTargetUsCities(anchorPoint.lat, anchorPoint.lon, 6, 180)
      : [];

  return (
    <CandidateWorkspaceClient
      userEmail={user.email || ''}
      initialTab={initialTab}
      applications={applications}
      initialLocation={preferredLoc || 'United States'}
      detectedEdgeLocation={edge.locationLabel || ''}
      initialClosestCities={closestCities}
      initialDefaultFilters={savedFilters}
    />
  );
}
