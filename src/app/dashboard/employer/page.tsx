import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import EmployerDashboardClient, {
  type ApplicantAiBrief,
  type DashboardApplicant,
  type DashboardCompany,
  type DashboardJob,
} from '@/components/EmployerDashboardClient';

export const dynamic = 'force-dynamic';

interface EmployerAppQueryRow {
  id: string;
  job_id: string;
  candidate_id: string;
  candidate_name: string | null;
  candidate_email: string | null;
  candidate_headline: string | null;
  cover_note: string | null;
  resume_url: string | null;
  resume_filename: string | null;
  ai_match_score: number | null;
  ai_brief: ApplicantAiBrief | null;
  status: string | null;
  created_at: string;
}

export default async function EmployerDashboardPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login');
  }

  const [{ data: profile }, { data: company }, { data: jobs }] = await Promise.all([
    supabase
      .from('profiles')
      .select('full_name, company_name, role')
      .eq('id', user.id)
      .maybeSingle(),
    supabase
      .from('companies')
      .select('*')
      .eq('owner_id', user.id)
      .limit(1)
      .maybeSingle(),
    supabase
      .from('jobs')
      .select('id, title, company_name, location, salary_range, work_mode, status, created_at')
      .eq('employer_id', user.id)
      .order('created_at', { ascending: false }),
  ]);

  const employerJobs = (jobs as DashboardJob[]) || [];
  const jobIds = employerJobs.map((j) => j.id);
  const jobTitleMap = new Map(employerJobs.map((j) => [j.id, j.title]));

  let applicants: DashboardApplicant[] = [];

  if (jobIds.length > 0) {
    const { data: appRows } = await supabase
      .from('applications')
      .select(
        'id, job_id, candidate_id, candidate_name, candidate_email, candidate_headline, cover_note, resume_url, resume_filename, ai_match_score, ai_brief, status, created_at'
      )
      .in('job_id', jobIds)
      .order('ai_match_score', { ascending: false, nullsFirst: false })
      .order('created_at', { ascending: false });

    if (appRows) {
      applicants = (appRows as unknown as EmployerAppQueryRow[]).map((row) => ({
        id: row.id,
        job_id: row.job_id,
        job_title: jobTitleMap.get(row.job_id) || 'Role',
        candidate_id: row.candidate_id,
        candidate_name: row.candidate_name || 'Candidate',
        candidate_email: row.candidate_email || null,
        candidate_headline: row.candidate_headline || null,
        cover_note: row.cover_note || null,
        resume_url: row.resume_url || null,
        resume_filename: row.resume_filename || null,
        ai_match_score: typeof row.ai_match_score === 'number' ? row.ai_match_score : null,
        ai_brief: row.ai_brief || null,
        status: row.status || 'submitted',
        created_at: row.created_at,
      }));
    }
  }

  return (
    <EmployerDashboardClient
      userId={user.id}
      userEmail={user.email || ''}
      defaultCompanyName={profile?.company_name || ''}
      initialCompany={(company as DashboardCompany | null) ?? null}
      initialJobs={employerJobs}
      initialApplicants={applicants}
    />
  );
}
