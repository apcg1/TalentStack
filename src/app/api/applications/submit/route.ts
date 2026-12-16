import { NextResponse } from 'next/server';
import { createClient as createAdminClient } from '@supabase/supabase-js';
import { createClient as createServerSupabase } from '@/lib/supabase/server';
import { getRuntimeEnv } from '@/lib/env';
import { scoreResumeAgainstJob, type AssessmentQuestion } from '@/lib/ai/engine';
import { buildApplicantDossierEmail, sendTransactionalEmail } from '@/lib/email/resend';
import { signAssessmentToken } from '@/lib/security/tokens';
import { TERMS_VERSION } from '@/lib/legal/constants';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      jobId?: string;
      candidateName?: string;
      candidateEmail?: string;
      candidatePhone?: string;
      smsOptIn?: boolean;
      termsAccepted?: boolean;
      resumeText?: string;
      resumeUrl?: string;
      inviteToken?: string;
    };

    const jobId = (body.jobId || '').trim();
    const candidateName = (body.candidateName || '').trim();
    const candidateEmail = (body.candidateEmail || '').trim().toLowerCase();
    const resumeText = (body.resumeText || '').trim();

    if (body.termsAccepted !== true) {
      return NextResponse.json(
        { error: 'Please accept the Terms of Service, Privacy Policy, and Pre-Screen Disclosure to apply.' },
        { status: 400 }
      );
    }

    if (!jobId || !candidateName || !candidateEmail.includes('@') || resumeText.length < 20) {
      return NextResponse.json(
        { error: 'Name, valid email, and resume summary/experience (20+ chars) are required.' },
        { status: 400 }
      );
    }

    let userId: string | null = null;
    try {
      const supabaseUser = await createServerSupabase();
      const { data } = await supabaseUser.auth.getUser();
      userId = data.user?.id ?? null;
    } catch {
      userId = null;
    }

    const origin = new URL(req.url).origin;
    const env = await getRuntimeEnv(origin);
    const admin = createAdminClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
      auth: { persistSession: false },
    });

    const { data: job } = await admin
      .from('jobs')
      .select(
        'id, employer_id, title, company_name, description, required_skills, status, is_external, expires_at, assessment_enabled, logic_enabled, hunt_min_fit'
      )
      .eq('id', jobId)
      .maybeSingle();

    if (!job) {
      return NextResponse.json({ error: 'Job listing not found.' }, { status: 404 });
    }

    if (job.is_external) {
      return NextResponse.json(
        { error: 'External syndicated listings must be applied to on the employer site.' },
        { status: 400 }
      );
    }

    if (job.status !== 'open') {
      return NextResponse.json(
        { error: 'This job listing is closed and no longer accepting applications.' },
        { status: 400 }
      );
    }

    if (job.expires_at && new Date(job.expires_at).getTime() <= Date.now()) {
      return NextResponse.json(
        { error: 'This job listing has expired and is no longer accepting applications.' },
        { status: 400 }
      );
    }

    let huntProspectId: string | null = null;
    let sourceChannel = 'direct';

    if (body.inviteToken) {
      const { data: prospect } = await admin
        .from('hunt_prospects')
        .select('id, job_id')
        .eq('invite_token', body.inviteToken)
        .eq('job_id', jobId)
        .maybeSingle();
      if (prospect) {
        huntProspectId = prospect.id;
        sourceChannel = 'autonomous_hunt';
        await admin
          .from('hunt_prospects')
          .update({
            outreach_status: 'screening_started',
            phone: (body.candidatePhone || '').trim() || undefined,
            sms_consent: Boolean(body.smsOptIn),
            sms_consented_at: body.smsOptIn ? new Date().toISOString() : undefined,
          })
          .eq('id', prospect.id);
      }
    }

    if (userId && body.smsOptIn) {
      await admin
        .from('profiles')
        .update({
          phone: (body.candidatePhone || '').trim() || null,
          sms_opt_in: true,
          sms_opt_in_at: new Date().toISOString(),
        })
        .eq('id', userId);
    }

    const aiFit = await scoreResumeAgainstJob(env, {
      jobTitle: job.title,
      jobDescription: job.description || '',
      requiredSkills: job.required_skills || [],
      candidateName,
      resumeText,
    });

    const { data: assessment } = await admin
      .from('job_assessments')
      .select('questions, passing_score, logic_enabled')
      .eq('job_id', jobId)
      .maybeSingle();

    const rawQuestions = ((assessment?.questions || []) as AssessmentQuestion[]).filter(
      (q) => (assessment?.logic_enabled ?? job.logic_enabled) || q.section !== 'logic'
    );
    const requiresAssessment = job.assessment_enabled !== false && rawQuestions.length > 0;

    const baseAppPayload: Record<string, unknown> = {
      job_id: jobId,
      candidate_id: userId,
      candidate_name: candidateName,
      candidate_email: candidateEmail,
      candidate_phone: (body.candidatePhone || '').trim() || null,
      resume_text: resumeText,
      resume_url: body.resumeUrl || null,
      match_score: aiFit.matchScore,
      combined_score: aiFit.matchScore,
      ai_brief: aiFit.brief,
      screening_status: requiresAssessment ? 'pending' : 'skipped',
      pipeline_stage: requiresAssessment ? 'new' : 'screened',
      source_channel: sourceChannel,
      hunt_prospect_id: huntProspectId,
      meets_employer_standards:
        sourceChannel === 'autonomous_hunt'
          ? aiFit.matchScore >= (job.hunt_min_fit ?? 75)
          : true,
    };

    let { data: appRow, error: appErr } = await admin
      .from('applications')
      .insert({
        ...baseAppPayload,
        terms_accepted_at: new Date().toISOString(),
        terms_version: TERMS_VERSION,
      })
      .select('id')
      .single();

    if (appErr && appErr.message.includes('terms_')) {
      const retry = await admin
        .from('applications')
        .insert(baseAppPayload)
        .select('id')
        .single();
      appRow = retry.data;
      appErr = retry.error;
    }

    if (appErr || !appRow) {
      return NextResponse.json(
        { error: appErr?.message || 'Unable to save application.' },
        { status: 500 }
      );
    }

    if (huntProspectId) {
      await admin
        .from('hunt_prospects')
        .update({ application_id: appRow.id, profile_fit_score: aiFit.matchScore })
        .eq('id', huntProspectId);
    }

    if (!requiresAssessment && job.employer_id) {
      const { data: empProfile } = await admin
        .from('profiles')
        .select('billing_email')
        .eq('id', job.employer_id)
        .maybeSingle();
      const { data: authOwner } = await admin.auth.admin.getUserById(job.employer_id);
      const employerEmail = empProfile?.billing_email || authOwner.user?.email || '';

      if (employerEmail) {
        await sendTransactionalEmail(env, {
          to: employerEmail,
          replyTo: candidateEmail,
          subject: `[New Applicant • ${aiFit.matchScore}% Fit] ${candidateName} for ${job.title}`,
          html: buildApplicantDossierEmail({
            candidateName,
            candidateEmail,
            jobTitle: job.title,
            sourceChannel,
            matchScore: aiFit.matchScore,
            knowledgeScore: null,
            logicScore: null,
            integrityFlag: 'Resume Screen Only',
            briefBullets: aiFit.brief,
            dashboardUrl: `${env.siteUrl}/dashboard/employer?app=${appRow.id}`,
          }),
        });
      }
    }

    const clientQuestions = rawQuestions.map((q) => ({
      id: q.id,
      section: q.section,
      type: q.type,
      prompt: q.prompt,
      options: q.options,
    }));

    const signingSecret = env.supabaseServiceRoleKey || env.syncSecret;
    const assessmentToken = requiresAssessment
      ? await signAssessmentToken(appRow.id, signingSecret)
      : null;

    return NextResponse.json({
      ok: true,
      applicationId: appRow.id,
      assessmentToken,
      matchScore: aiFit.matchScore,
      requiresAssessment,
      questions: clientQuestions,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Application failed.' },
      { status: 500 }
    );
  }
}
