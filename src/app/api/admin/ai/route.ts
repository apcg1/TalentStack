import { NextResponse } from 'next/server';
import { getSessionAdminContext, recordAdminAudit } from '@/lib/security/admin';
import {
  invalidateAiConfigCache,
  loadActiveAiContext,
  sanitizeAiConfig,
  type AiEngineConfig,
  type AiTaskType,
} from '@/lib/ai/config';
import {
  generateAdaptiveAssessment,
  gradeShortAnswer,
  scoreResumeAgainstJob,
} from '@/lib/ai/engine';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    const ctx = await getSessionAdminContext(new URL(req.url).origin);
    if (!ctx.isAuthenticated) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (!ctx.isOwner || !ctx.adminDb) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const [aiContext, allExamplesRes, openJobsRes] = await Promise.all([
      loadActiveAiContext(ctx.env, true),
      ctx.adminDb
        .from('ai_training_examples')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(100),
      ctx.adminDb
        .from('jobs')
        .select('id, title, company_name, status, hunt_mode, logic_enabled')
        .eq('is_external', false)
        .eq('status', 'open')
        .order('created_at', { ascending: false })
        .limit(50),
    ]);

    return NextResponse.json({
      ok: true,
      hasWorkersAi: Boolean(ctx.env.aiBinding),
      examplesTableReady: !allExamplesRes.error,
      config: aiContext.config,
      examples: allExamplesRes.data || [],
      openJobs: openJobsRes.data || [],
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unable to load AI studio.' },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const origin = new URL(req.url).origin;
    const ctx = await getSessionAdminContext(origin);
    if (!ctx.isAuthenticated) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (!ctx.isOwner || !ctx.adminDb) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const body = (await req.json()) as {
      action?:
        | 'run_sandbox'
        | 'save_example'
        | 'toggle_example'
        | 'delete_example'
        | 'run_matching_pipeline'
        | 'run_job_sync'
        | 'rescore_applications';
      draftConfig?: Partial<AiEngineConfig>;
      sandboxTask?: 'resume_fit' | 'logic_assessment' | 'short_answer_grading';
      jobTitle?: string;
      jobDescription?: string;
      skillsCsv?: string;
      candidateName?: string;
      resumeText?: string;
      forceLogic?: boolean;
      questionPrompt?: string;
      rubric?: string;
      candidateAnswer?: string;
      // Calibration example fields
      exampleId?: string;
      taskType?: AiTaskType;
      roleContext?: string;
      inputSample?: string;
      expectedOutput?: string;
      targetScore?: number | null;
      coachingNote?: string;
      isActive?: boolean;
      // Batch runner target
      jobId?: string;
    };

    const db = ctx.adminDb;

    // 1. LIVE AI SANDBOX RUNNER (Tests Draft or Saved Directives + Calibration Examples)
    if (body.action === 'run_sandbox') {
      const t0 = Date.now();
      const loaded = await loadActiveAiContext(ctx.env, true);
      const effectiveConfig = body.draftConfig
        ? sanitizeAiConfig({ ...loaded.config, ...body.draftConfig })
        : loaded.config;

      const runtimeContext = {
        config: effectiveConfig,
        examples: loaded.examples,
      };

      const skills = (body.skillsCsv || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      if (body.sandboxTask === 'logic_assessment') {
        const plan = await generateAdaptiveAssessment(
          ctx.env,
          {
            title: body.jobTitle || 'Operations Manager',
            description: body.jobDescription || '',
            skills,
            forceLogic: body.forceLogic,
          },
          runtimeContext
        );
        return NextResponse.json({
          ok: true,
          latencyMs: Date.now() - t0,
          modelUsed: ctx.env.aiBinding ? effectiveConfig.model : 'deterministic-fallback',
          result: plan,
        });
      }

      if (body.sandboxTask === 'short_answer_grading') {
        const graded = await gradeShortAnswer(
          ctx.env,
          {
            prompt:
              body.questionPrompt ||
              'Describe how you diagnosed and resolved an urgent operational bottleneck.',
            rubric:
              body.rubric ||
              'Look for specific ownership, root-cause diagnosis, and measurable impact.',
            answer: body.candidateAnswer || '',
          },
          runtimeContext
        );
        return NextResponse.json({
          ok: true,
          latencyMs: Date.now() - t0,
          modelUsed: ctx.env.aiBinding ? effectiveConfig.model : 'deterministic-fallback',
          result: graded,
        });
      }

      const fit = await scoreResumeAgainstJob(
        ctx.env,
        {
          jobTitle: body.jobTitle || 'Operations Coordinator',
          jobDescription: body.jobDescription || '',
          requiredSkills: skills,
          candidateName: body.candidateName || 'Sample Candidate',
          resumeText: body.resumeText || '',
        },
        runtimeContext
      );

      return NextResponse.json({
        ok: true,
        latencyMs: Date.now() - t0,
        modelUsed: ctx.env.aiBinding ? effectiveConfig.model : 'deterministic-fallback',
        result: fit,
      });
    }

    // 2. SAVE CALIBRATION / TRAINING EXAMPLE
    if (body.action === 'save_example') {
      const roleContext = (body.roleContext || '').trim();
      const inputSample = (body.inputSample || '').trim();
      const expectedOutput = (body.expectedOutput || '').trim();

      if (!roleContext || !inputSample || !expectedOutput) {
        return NextResponse.json(
          { error: 'Role context, sample input, and expected output are required.' },
          { status: 400 }
        );
      }

      const { data: inserted, error: insErr } = await db
        .from('ai_training_examples')
        .insert({
          task_type: body.taskType || 'resume_fit',
          role_context: roleContext,
          input_sample: inputSample,
          expected_output: expectedOutput,
          target_score:
            typeof body.targetScore === 'number'
              ? Math.max(0, Math.min(100, Math.round(body.targetScore)))
              : null,
          coaching_note: (body.coachingNote || '').trim() || null,
          is_active: true,
          created_by: ctx.userId,
        })
        .select('*')
        .single();

      if (insErr) {
        return NextResponse.json(
          {
            error:
              insErr.message.includes('ai_training_examples')
                ? 'Run supabase/migration_v3_admin_ai.sql in Supabase first to store calibration examples.'
                : insErr.message,
          },
          { status: 400 }
        );
      }

      invalidateAiConfigCache();
      await recordAdminAudit(db, {
        adminId: ctx.userId,
        adminEmail: ctx.email,
        action: 'add_ai_training_example',
        targetInfo: `${body.taskType || 'resume_fit'}: ${roleContext}`,
      });

      return NextResponse.json({ ok: true, example: inserted });
    }

    // 3. TOGGLE TRAINING EXAMPLE ACTIVE / INACTIVE
    if (body.action === 'toggle_example' && body.exampleId) {
      const { error } = await db
        .from('ai_training_examples')
        .update({ is_active: Boolean(body.isActive) })
        .eq('id', body.exampleId);

      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      invalidateAiConfigCache();
      return NextResponse.json({ ok: true });
    }

    // 4. DELETE TRAINING EXAMPLE
    if (body.action === 'delete_example' && body.exampleId) {
      const { error } = await db
        .from('ai_training_examples')
        .delete()
        .eq('id', body.exampleId);

      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      invalidateAiConfigCache();
      return NextResponse.json({ ok: true });
    }

    // 5. RUN LIVE BACKGROUND CANDIDATE MATCHING PIPELINE NOW
    if (body.action === 'run_matching_pipeline') {
      if (!ctx.env.syncSecret) {
        return NextResponse.json(
          { error: 'SYNC_SECRET is missing in Cloudflare Variables and Secrets.' },
          { status: 500 }
        );
      }

      const res = await fetch(`${origin}/api/hunt/run`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${ctx.env.syncSecret}`,
        },
        body: JSON.stringify(body.jobId ? { jobId: body.jobId } : {}),
      });
      const data = await res.json();

      await recordAdminAudit(db, {
        adminId: ctx.userId,
        adminEmail: ctx.email,
        action: 'run_matching_pipeline',
        targetInfo: body.jobId || 'all_open_jobs',
        metadata: data,
      });

      return NextResponse.json({ ok: res.ok, ...data }, { status: res.ok ? 200 : res.status });
    }

    // 6. RUN PARTNER JOB FEED SYNC NOW
    if (body.action === 'run_job_sync') {
      if (!ctx.env.syncSecret) {
        return NextResponse.json(
          { error: 'SYNC_SECRET is missing in Cloudflare Variables and Secrets.' },
          { status: 500 }
        );
      }

      const res = await fetch(`${origin}/api/sync-jobs?limit=20`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${ctx.env.syncSecret}`,
        },
      });
      const text = await res.text();
      let parsed: Record<string, unknown> = { raw: text };
      try {
        parsed = JSON.parse(text) as Record<string, unknown>;
      } catch {
        // non-json response
      }

      await recordAdminAudit(db, {
        adminId: ctx.userId,
        adminEmail: ctx.email,
        action: 'run_partner_job_sync',
        metadata: { status: res.status },
      });

      return NextResponse.json(
        { ok: res.ok, status: res.status, result: parsed },
        { status: res.ok ? 200 : 502 }
      );
    }

    // 7. RE-SCORE RECENT APPLICATIONS WITH NEWLY TRAINED AI LOGIC & WEIGHTS
    if (body.action === 'rescore_applications') {
      const aiCtx = await loadActiveAiContext(ctx.env, true);
      let appQuery = db
        .from('applications')
        .select(
          'id, job_id, candidate_name, resume_text, knowledge_score, logic_score, jobs!inner(title, description, required_skills)'
        )
        .order('created_at', { ascending: false })
        .limit(20);

      if (body.jobId) {
        appQuery = appQuery.eq('job_id', body.jobId);
      }

      const { data: apps, error: appsErr } = await appQuery;
      if (appsErr) {
        return NextResponse.json({ error: appsErr.message }, { status: 500 });
      }

      let rescored = 0;
      const wFit = aiCtx.config.weightFit || 40;
      const wKn = aiCtx.config.weightKnowledge || 35;
      const wLg = aiCtx.config.weightLogic || 25;

      for (const app of apps || []) {
        const resumeText = String(app.resume_text || '').trim();
        if (resumeText.length < 15) continue;

        const jobRec = Array.isArray(app.jobs) ? app.jobs[0] : app.jobs;
        if (!jobRec) continue;

        const fit = await scoreResumeAgainstJob(
          ctx.env,
          {
            jobTitle: String(jobRec.title || 'Open Role'),
            jobDescription: String(jobRec.description || ''),
            requiredSkills: Array.isArray(jobRec.required_skills) ? jobRec.required_skills : [],
            candidateName: String(app.candidate_name || 'Candidate'),
            resumeText,
          },
          aiCtx
        );

        const kn = typeof app.knowledge_score === 'number' ? app.knowledge_score : null;
        const lg = typeof app.logic_score === 'number' ? app.logic_score : null;

        let combined = fit.matchScore;
        if (kn !== null && lg !== null) {
          combined = Math.round(
            (fit.matchScore * wFit + kn * wKn + lg * wLg) / Math.max(1, wFit + wKn + wLg)
          );
        } else if (kn !== null) {
          combined = Math.round(
            (fit.matchScore * wFit + kn * wKn) / Math.max(1, wFit + wKn)
          );
        }

        const { error: updErr } = await db
          .from('applications')
          .update({
            match_score: fit.matchScore,
            combined_score: combined,
            ai_brief: fit.brief,
          })
          .eq('id', app.id);

        if (!updErr) rescored++;
      }

      await recordAdminAudit(db, {
        adminId: ctx.userId,
        adminEmail: ctx.email,
        action: 'rescore_applications',
        targetInfo: body.jobId || 'recent_20',
        metadata: { rescored },
      });

      return NextResponse.json({ ok: true, rescored });
    }

    return NextResponse.json({ error: 'Unknown AI admin action.' }, { status: 400 });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'AI studio request failed.' },
      { status: 500 }
    );
  }
}
