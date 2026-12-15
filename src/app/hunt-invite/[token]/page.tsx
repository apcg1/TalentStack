import { notFound } from 'next/navigation';
import { createClient } from '@supabase/supabase-js';
import { DollarSign, MapPin, Zap } from 'lucide-react';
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
            <Zap className="w-3.5 h-3.5 text-sky-300" />
            VIP Fast-Track Shortlist Invitation for {prospect.full_name}
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white">
            {job.title} at {job.company_name}
          </h1>
          <div className="flex flex-wrap gap-3 text-xs text-slate-300">
            <span className="inline-flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5 text-sky-400" />
              {job.location}
            </span>
            {job.salary_range && (
              <span className="inline-flex items-center gap-1 text-sky-300 font-bold">
                <DollarSign className="w-3.5 h-3.5" />
                {job.salary_range}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-300 leading-relaxed pt-1">
            Our AI recruiting engine matched your profile directly to this opening. Confirm your
            experience below and complete the 3-minute Role &amp; Logic check—passing sends your
            executive dossier straight to {job.company_name}&apos;s hiring manager.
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
