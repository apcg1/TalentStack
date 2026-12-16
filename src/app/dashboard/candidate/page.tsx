import { redirect } from 'next/navigation';
import { createClient as createAdminClient } from '@supabase/supabase-js';
import { createClient as createServerSupabase } from '@/lib/supabase/server';
import { getRuntimeEnv } from '@/lib/env';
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

  const env = await getRuntimeEnv();
  const applications: CandidateApplicationRow[] = [];

  if (env.supabaseUrl && env.supabaseServiceRoleKey) {
    const admin = createAdminClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
      auth: { persistSession: false },
    });

    const filterExpr = user.email
      ? `candidate_id.eq.${user.id},candidate_email.ilike.${user.email}`
      : `candidate_id.eq.${user.id}`;

    const { data: rawApps } = await admin
      .from('applications')
      .select('id, job_id, pipeline_stage, screening_status, created_at, jobs(title, company_name, location)')
      .or(filterExpr)
      .order('created_at', { ascending: false })
      .limit(50);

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
  }

  return (
    <CandidateWorkspaceClient
      userEmail={user.email || ''}
      initialTab={initialTab}
      applications={applications}
    />
  );
}
