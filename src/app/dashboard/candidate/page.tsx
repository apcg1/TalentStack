import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import CandidateDashboardClient, {
  type CandidateApplicationItem,
  type CandidateProfileData,
} from '@/components/CandidateDashboardClient';

export const dynamic = 'force-dynamic';

export default async function CandidateDashboardPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login');
  }

  const [{ data: baseProfile }, { data: candidateProfile }] = await Promise.all([
    supabase
      .from('profiles')
      .select('full_name, role')
      .eq('id', user.id)
      .maybeSingle(),
    supabase
      .from('candidate_profiles')
      .select('*')
      .eq('id', user.id)
      .maybeSingle(),
  ]);

  let applications: CandidateApplicationItem[] = [];
  try {
    const { data: appRows } = await supabase
      .from('applications')
      .select('id, status, created_at, job_id, jobs(title, company_name, location)')
      .eq('candidate_id', user.id)
      .order('created_at', { ascending: false });

    if (appRows) {
      applications = appRows.map((row: any) => ({
        id: row.id,
        status: row.status || 'submitted',
        created_at: row.created_at,
        job_id: row.job_id,
        job_title: row.jobs?.title || 'Role',
        company_name: row.jobs?.company_name || 'Employer',
        location: row.jobs?.location || '',
      }));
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
