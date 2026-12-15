import { redirect } from 'next/navigation';
import { createClient as createAdminClient } from '@supabase/supabase-js';
import { createClient as createServerSupabase } from '@/lib/supabase/server';
import { getRuntimeEnv } from '@/lib/env';
import EmployerPortalClient from '@/components/EmployerPortalClient';

export const dynamic = 'force-dynamic';

export default async function EmployerDashboardPage() {
  const supabaseUser = await createServerSupabase();
  const {
    data: { user },
  } = await supabaseUser.auth.getUser();

  if (!user) {
    redirect('/login?next=/dashboard/employer');
  }

  const env = await getRuntimeEnv();
  const admin = createAdminClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
    auth: { persistSession: false },
  });

  const [
    { data: profile },
    { data: jobs },
    { data: reviews },
    { data: prospects },
    { data: company },
  ] = await Promise.all([
    admin
      .from('profiles')
      .select('active_job_slots, monthly_hunt_quota, hunts_used_this_period, scheduling_url')
      .eq('id', user.id)
      .maybeSingle(),
    admin
      .from('jobs')
      .select('id, title, location, status, hunt_mode, logic_enabled, created_at')
      .eq('employer_id', user.id)
      .eq('is_external', false)
      .order('created_at', { ascending: false }),
    admin
      .from('candidate_reviews')
      .select('*')
      .eq('employer_id', user.id),
    admin
      .from('hunt_prospects')
      .select('*')
      .eq('employer_id', user.id)
      .order('created_at', { ascending: false })
      .limit(100),
    admin
      .from('companies')
      .select('*')
      .eq('owner_id', user.id)
      .maybeSingle(),
  ]);

  const jobIds = (jobs || []).map((j) => j.id);
  const jobTitleMap = new Map((jobs || []).map((j) => [j.id, j.title]));

  let formattedApps: Array<{
    id: string;
    job_id: string;
    job_title: string;
    candidate_name: string;
    candidate_email: string;
    candidate_phone: string | null;
    resume_text: string | null;
    match_score: number | null;
    knowledge_score: number | null;
    logic_score: number | null;
    combined_score: number | null;
    ai_brief: string[];
    pipeline_stage: string;
    source_channel: string;
    integrity_flag: string;
    meets_employer_standards: boolean;
    created_at: string;
  }> = [];

  if (jobIds.length > 0) {
    const { data: rawApps } = await admin
      .from('applications')
      .select('*')
      .in('job_id', jobIds)
      .order('combined_score', { ascending: false, nullsFirst: false })
      .order('created_at', { ascending: false });

    formattedApps = (rawApps || []).map((a) => ({
      id: a.id,
      job_id: a.job_id,
      job_title: jobTitleMap.get(a.job_id) || 'Open Role',
      candidate_name: a.candidate_name || 'Applicant',
      candidate_email: a.candidate_email || '',
      candidate_phone: a.candidate_phone || null,
      resume_text: a.resume_text || null,
      match_score: a.match_score ?? null,
      knowledge_score: a.knowledge_score ?? null,
      logic_score: a.logic_score ?? null,
      combined_score: a.combined_score ?? null,
      ai_brief: Array.isArray(a.ai_brief) ? a.ai_brief : [],
      pipeline_stage: a.pipeline_stage || 'new',
      source_channel: a.source_channel || 'direct',
      integrity_flag: a.integrity_flag || 'Natural Pace',
      meets_employer_standards: a.meets_employer_standards !== false,
      created_at: a.created_at,
    }));
  }

  return (
    <EmployerPortalClient
      userId={user.id}
      schedulingUrl={profile?.scheduling_url || ''}
      activeSlots={profile?.active_job_slots ?? 0}
      huntQuota={profile?.monthly_hunt_quota ?? 0}
      huntsUsed={profile?.hunts_used_this_period ?? 0}
      jobs={
        (jobs || []).map((j) => ({
          id: j.id,
          title: j.title,
          location: j.location,
          status: j.status,
          hunt_mode: j.hunt_mode || 'off',
          logic_enabled: Boolean(j.logic_enabled),
          created_at: j.created_at,
        }))
      }
      applications={formattedApps}
      reviews={reviews || []}
      huntProspects={prospects || []}
      company={company}
    />
  );
}
