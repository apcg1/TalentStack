import { NextResponse } from 'next/server';
import { createClient as createAdminClient } from '@supabase/supabase-js';
import { createClient as createServerSupabase } from '@/lib/supabase/server';
import { getRuntimeEnv } from '@/lib/env';
import {
  generateCandidateInterviewKit,
  type InterviewQuestionItem,
} from '@/lib/ai/engine';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    const supabaseUser = await createServerSupabase();
    const {
      data: { user },
    } = await supabaseUser.auth.getUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const url = new URL(req.url);
    const applicationId = (url.searchParams.get('applicationId') || '').trim();
    const regenerate = url.searchParams.get('regenerate') === 'true';

    if (!applicationId) {
      return NextResponse.json({ error: 'Missing applicationId' }, { status: 400 });
    }

    const env = await getRuntimeEnv(url.origin);
    const admin = createAdminClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
      auth: { persistSession: false },
    });

    if (!regenerate) {
      const { data: existing } = await admin
        .from('interview_kits')
        .select('*')
        .eq('application_id', applicationId)
        .eq('employer_id', user.id)
        .maybeSingle();

      if (existing) {
        return NextResponse.json({ kit: existing });
      }
    }

    const { data: app } = await admin
      .from('applications')
      .select(
        'id, job_id, candidate_name, resume_text, knowledge_score, logic_score, jobs!inner(id, employer_id, title, required_skills)'
      )
      .eq('id', applicationId)
      .maybeSingle();

    if (!app) return NextResponse.json({ error: 'Application not found' }, { status: 404 });

    const jobRecord = Array.isArray(app.jobs) ? app.jobs[0] : app.jobs;
    if (!jobRecord || jobRecord.employer_id !== user.id) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const { data: sub } = await admin
      .from('assessment_submissions')
      .select('graded_breakdown')
      .eq('application_id', applicationId)
      .maybeSingle();

    const breakdown = (sub?.graded_breakdown || []) as Array<{
      prompt?: string;
      score?: number;
    }>;
    const missedPrompts = breakdown
      .filter((b) => typeof b.score === 'number' && b.score < 70 && b.prompt)
      .map((b) => b.prompt!);

    const generated = await generateCandidateInterviewKit(env, {
      jobTitle: jobRecord.title,
      requiredSkills: jobRecord.required_skills || [],
      candidateName: app.candidate_name || 'Candidate',
      resumeText: app.resume_text || '',
      missedPrompts,
      knowledgeScore: app.knowledge_score ?? null,
      logicScore: app.logic_score ?? null,
    });

    const { data: saved, error } = await admin
      .from('interview_kits')
      .upsert(
        {
          application_id: applicationId,
          job_id: app.job_id,
          employer_id: user.id,
          focus_summary: generated.focusSummary,
          questions: generated.questions,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'application_id' }
      )
      .select('*')
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ kit: saved });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to build interview kit.' },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const supabaseUser = await createServerSupabase();
    const {
      data: { user },
    } = await supabaseUser.auth.getUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const body = (await req.json()) as {
      applicationId: string;
      focusSummary?: string;
      questions?: InterviewQuestionItem[];
      debriefNotes?: string;
      recommendation?: string;
    };

    const env = await getRuntimeEnv(new URL(req.url).origin);
    const admin = createAdminClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
      auth: { persistSession: false },
    });

    const qs = body.questions || [];
    const scored = qs.filter((q) => q.score > 0);
    const avg =
      scored.length > 0
        ? (scored.reduce((acc, q) => acc + q.score, 0) / scored.length).toFixed(1)
        : null;

    const aiDebrief = avg
      ? `Structured Interview Average: ${avg}/5.0 across ${scored.length} evaluated competencies. Decision: ${(
          body.recommendation || 'pending'
        ).toUpperCase()}. ${body.debriefNotes || ''}`.trim()
      : body.debriefNotes || '';

    const { data, error } = await admin
      .from('interview_kits')
      .update({
        focus_summary: body.focusSummary,
        questions: qs,
        debrief_notes: body.debriefNotes || null,
        ai_debrief_summary: aiDebrief,
        recommendation: body.recommendation || 'pending',
        updated_at: new Date().toISOString(),
      })
      .eq('application_id', body.applicationId)
      .eq('employer_id', user.id)
      .select('*')
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true, kit: data });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to save interview kit.' },
      { status: 500 }
    );
  }
}
