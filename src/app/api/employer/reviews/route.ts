import { NextResponse } from 'next/server';
import { createClient as createAdminClient } from '@supabase/supabase-js';
import { createClient as createServerSupabase } from '@/lib/supabase/server';
import { getRuntimeEnv } from '@/lib/env';
import { notifySearchEnginesForJob } from '@/lib/seo/indexing';

export const dynamic = 'force-dynamic';

const ALLOWED_STAGES = new Set([
  'new',
  'screened',
  'interviewing',
  'offer',
  'hired',
  'archived',
]);

export async function POST(req: Request) {
  try {
    const supabaseUser = await createServerSupabase();
    const {
      data: { user },
    } = await supabaseUser.auth.getUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const body = (await req.json()) as {
      action?: 'save_review' | 'update_stage' | 'toggle_job_status';
      applicationId?: string;
      jobId?: string;
      jobStatus?: 'open' | 'closed';
      pipelineStage?: string;
      candidateName?: string;
      candidateEmail?: string;
      skillsStars?: number;
      experienceStars?: number;
      screeningStars?: number;
      communicationStars?: number;
      tags?: string[];
      privateNotes?: string;
    };

    const env = await getRuntimeEnv(new URL(req.url).origin);
    const admin = createAdminClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
      auth: { persistSession: false },
    });

    if (body.action === 'toggle_job_status' && body.jobId && body.jobStatus) {
      const { data: targetJob } = await admin
        .from('jobs')
        .select('*')
        .eq('id', body.jobId)
        .eq('employer_id', user.id)
        .maybeSingle();

      if (!targetJob) {
        return NextResponse.json({ error: 'Forbidden: Job not owned by requester.' }, { status: 403 });
      }

      const rawTarget = targetJob as Record<string, unknown>;
      if (
        body.jobStatus === 'open' &&
        (Boolean(rawTarget.removed_by_admin) || rawTarget.moderation_status === 'removed')
      ) {
        return NextResponse.json(
          {
            error:
              'This listing was unpublished by platform moderation and cannot be reopened without owner review.',
          },
          { status: 403 }
        );
      }

      if (body.jobStatus === 'open' && targetJob.status !== 'open') {
        const [{ data: prof }, { count: openCount }] = await Promise.all([
          admin
            .from('profiles')
            .select('active_job_slots, subscription_status')
            .eq('id', user.id)
            .maybeSingle(),
          admin
            .from('jobs')
            .select('id', { count: 'exact', head: true })
            .eq('employer_id', user.id)
            .eq('is_external', false)
            .eq('status', 'open'),
        ]);

        const slots = prof?.active_job_slots ?? 0;
        if ((openCount ?? 0) >= slots) {
          return NextResponse.json(
            {
              error: `All ${slots} active job slots are in use. Close another role first or upgrade at /pricing.`,
            },
            { status: 402 }
          );
        }
      }

      const { error } = await admin
        .from('jobs')
        .update({ status: body.jobStatus, paused_by_billing: false })
        .eq('id', targetJob.id)
        .eq('employer_id', user.id);

      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      notifySearchEnginesForJob(
        env,
        String(targetJob.id),
        body.jobStatus === 'open' ? 'URL_UPDATED' : 'URL_DELETED'
      ).catch(() => {});
      return NextResponse.json({ ok: true });
    }

    if (!body.applicationId) {
      return NextResponse.json({ error: 'Missing applicationId' }, { status: 400 });
    }

    // Verify application belongs to a job owned by the authenticated employer
    const { data: ownedApp } = await admin
      .from('applications')
      .select('id, job_id, jobs!inner(id, employer_id)')
      .eq('id', body.applicationId)
      .maybeSingle();

    const jobRecord = ownedApp
      ? Array.isArray(ownedApp.jobs)
        ? ownedApp.jobs[0]
        : ownedApp.jobs
      : null;

    if (!ownedApp || !jobRecord || jobRecord.employer_id !== user.id) {
      return NextResponse.json(
        { error: 'Forbidden: Application does not belong to your employer account.' },
        { status: 403 }
      );
    }

    if (body.pipelineStage) {
      if (!ALLOWED_STAGES.has(body.pipelineStage)) {
        return NextResponse.json({ error: 'Invalid pipeline stage.' }, { status: 400 });
      }
      const { error: stageErr } = await admin
        .from('applications')
        .update({ pipeline_stage: body.pipelineStage })
        .eq('id', ownedApp.id)
        .eq('job_id', ownedApp.job_id);

      if (stageErr) return NextResponse.json({ error: stageErr.message }, { status: 500 });
    }

    if (body.action === 'update_stage') {
      return NextResponse.json({ ok: true });
    }

    const s1 = Math.max(0, Math.min(5, Number(body.skillsStars || 0)));
    const s2 = Math.max(0, Math.min(5, Number(body.experienceStars || 0)));
    const s3 = Math.max(0, Math.min(5, Number(body.screeningStars || 0)));
    const s4 = Math.max(0, Math.min(5, Number(body.communicationStars || 0)));
    const filled = [s1, s2, s3, s4].filter((n) => n > 0);
    const overall =
      filled.length > 0
        ? Number((filled.reduce((a, b) => a + b, 0) / filled.length).toFixed(2))
        : 0;

    const { data, error } = await admin
      .from('candidate_reviews')
      .upsert(
        {
          employer_id: user.id,
          application_id: ownedApp.id,
          job_id: ownedApp.job_id,
          candidate_name: body.candidateName || null,
          candidate_email: body.candidateEmail || null,
          skills_stars: s1,
          experience_stars: s2,
          screening_stars: s3,
          communication_stars: s4,
          overall_rating: overall,
          tags: (body.tags || []).map((t) => t.trim()).filter(Boolean),
          private_notes: body.privateNotes || null,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'employer_id,application_id' }
      )
      .select('*')
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true, review: data });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unable to save candidate review.' },
      { status: 500 }
    );
  }
}
