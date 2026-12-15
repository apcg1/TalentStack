import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import CandidateDashboardClient, {
  type CandidateApplicationItem,
  type CandidateProfileData,
} from '@/components/CandidateDashboardClient';

export const dynamic = 'force-dynamic';

interface CandidateAppQueryRow {
  id: string;
  status: string | null;
  created_at: string;
  job_id: string;
  jobs:
    | { title?: string; company_name?: string; location?: string }
    | Array<{ title?: string; company_name?: string; location?: string }>
    | null;
}

export default async function CandidateDashboardPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login');
  }

  const [{ data: baseProfile }, { data: candidateProfile }] = await Promise.all([
    supabase.from('profiles').select('full_name, role').eq('id', user.id).maybeSingle(),
    supabase.from('candidate_profiles').select('*').eq('id', user.id).maybeSingle(),
  ]);

  let applications: CandidateApplicationItem[] = [];
  try {
    const { data: appRows } = await supabase
      .from('applications')
      .select('id, status, created_at, job_id, jobs(title, company_name, location)')
      .eq('candidate_id', user.id)
      .order('created_at', { ascending: false });

    if (appRows) {
      applications = (appRows as unknown as CandidateAppQueryRow[]).map((row) => {
        const jobObj = Array.isArray(row.jobs) ? row.jobs[0] : row.jobs;
        return {
          id: row.id,
          status: row.status || 'submitted',
          created_at: row.created_at,
          job_id: row.job_id,
          job_title: jobObj?.title || 'Role',
          company_name: jobObj?.company_name || 'Employer',
          location: jobObj?.location || '',
        };
      });
    }
  } catch {
    applications = [];
  }

  return (
    <CandidateDashboardClient
      userId={user.id}
      userEmail={user.email || ''}
      fullName={baseProfile?.full_name || ''}
      initialProfile={(candidateProfile as CandidateProfileData | null) ?? null}
      initialApplications={applications}
    />
  );
}
