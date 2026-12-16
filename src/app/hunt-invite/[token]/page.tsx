import { notFound } from 'next/navigation';
import { createClient } from '@supabase/supabase-js';
import { DollarSign, MapPin, Sparkles } from 'lucide-react';
import { getRuntimeEnv } from '@/lib/env';
import JobApplyAssessmentWidget from '@/components/JobApplyAssessmentWidget';

export const dynamic = 'force-dynamic';

export default async function HuntFastTrackPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const env = await getRuntimeEnv();
  const admin = createClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
    auth: { persistSession: false },
  });

  const { data: prospect } = await admin
    .from('hunt_prospects')
    .select('*, jobs!inner(id, title, company_name, location, salary_range, description)')
    .eq('invite_token', token)
    .maybeSingle();

  if (!prospect) notFound();
  const job = Array.isArray(prospect.jobs) ? prospect.jobs[0] : prospect.jobs;

  return (
    <div className="min-h-screen power-room-bg text-slate-100">
      <main className="max-w-4xl mx-auto px-6 py-12 space-y-8">
        <div className="cobalt-card-featured p-7 rounded-2xl space-y-3">
          <div className="cobalt-pill inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold">
            <Sparkles className="w-3.5 h-3.5 text-sky-300" />
            Priority Shortlist Invitation for {prospect.full_name}
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white">
            {job.title} at {job.company_name}
          </h1>
          <div className="flex flex-wrap gap-3 text-xs text-slate-200">
            <span className="inline-flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5 text-sky-300" />
              {job.location}
            </span>
            {job.salary_range && (
              <span className="inline-flex items-center gap-1 text-sky-200 font-bold">
                <DollarSign className="w-3.5 h-3.5" />
                {job.salary_range}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-100 leading-relaxed pt-1">
            You have been invited to fast-track directly to the hiring team&apos;s shortlist for{' '}
            {job.title}. Confirm your experience below to complete your priority application.
          </p>
        </div>

        <JobApplyAssessmentWidget
          jobId={job.id}
          jobTitle={job.title}
          companyName={job.company_name}
          inviteToken={token}
          prefillName={prospect.full_name || ''}
          prefillEmail={prospect.email || ''}
          prefillPhone={prospect.phone || ''}
        />
      </main>
    </div>
  );
}
