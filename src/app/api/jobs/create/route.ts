import { NextResponse } from 'next/server';
import { createClient as createAdminClient } from '@supabase/supabase-js';
import { createClient as createServerSupabase } from '@/lib/supabase/server';
import { getRuntimeEnv } from '@/lib/env';
import type { AssessmentQuestion } from '@/lib/ai/engine';
import { TERMS_VERSION } from '@/lib/legal/constants';
import { normalizeUsJobLocation } from '@/lib/jobs/usa';
import { loadSyndicationConfig } from '@/lib/ai/config';
import { notifySearchEnginesForJob } from '@/lib/seo/indexing';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const supabaseUser = await createServerSupabase();
    const {
      data: { user },
    } = await supabaseUser.auth.getUser();
    if (!user) return NextResponse.json({ error: 'Please sign in first.' }, { status: 401 });

    const body = (await req.json()) as {
      title?: string;
      companyName?: string;
      location?: string;
      workMode?: string;
      employmentType?: string;
      payMin?: number;
      payMax?: number;
      payUnit?: 'year' | 'hour';
      benefitsSummary?: string;
      description?: string;
      requiredSkills?: string[];
      requiredLicense?: string;
      assessmentEnabled?: boolean;
      logicEnabled?: boolean;
      passingScore?: number;
      roleCategory?: string;
      logicRecommended?: boolean;
      questions?: AssessmentQuestion[];
      huntMode?: 'off' | 'copilot' | 'autonomous';
      huntMinFit?: number;
      huntMinKnowledge?: number;
      huntMinLogic?: number;
      employerAttested?: boolean;
    };

    const title = (body.title || '').trim();
    const companyName = (body.companyName || '').trim();
    const location = (body.location || '').trim();
    const description = (body.description || '').trim();

    if (body.employerAttested !== true) {
      return NextResponse.json(
        { error: 'Please check the Employer Compliance Attestation box before publishing.' },
        { status: 400 }
      );
    }

    if (!title || !companyName || !location || !description) {
      return NextResponse.json(
        { error: 'Job title, company name, location, and description are required.' },
        { status: 400 }
      );
    }

    const normalizedUsLocation = normalizeUsJobLocation(location, true);
    if (!normalizedUsLocation) {
      return NextResponse.json(
        {
          error:
            'TalentStack exclusively lists United States roles. Enter a U.S. City and State (e.g. "Clark, NJ") or "Remote (United States)".',
        },
        { status: 400 }
      );
    }

    const origin = new URL(req.url).origin;
    const env = await getRuntimeEnv(origin);
    const admin = createAdminClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
      auth: { persistSession: false },
    });

    const { data: company } = await admin
      .from('companies')
      .select('slug, logo_url')
      .eq('owner_id', user.id)
      .maybeSingle();

    const payUnitLabel = body.payUnit === 'hour' ? '/hr' : '/yr';
    const salaryRange =
      body.payMin && body.payMax
        ? body.payUnit === 'hour'
          ? `$${body.payMin}–$${body.payMax}${payUnitLabel}`
          : `$${Number(body.payMin).toLocaleString()}–$${Number(body.payMax).toLocaleString()}${payUnitLabel}`
        : null;

    const fullDescription = body.benefitsSummary
      ? `${description}\n\nBenefits & Perks:\n${body.benefitsSummary}`
      : description;

    const baseJobInsert: Record<string, unknown> = {
        employer_id: user.id,
        title,
        company_name: companyName,
        company_slug: company?.slug || null,
        company_logo_url: company?.logo_url || null,
        location: normalizedUsLocation,
        work_mode: body.workMode || 'onsite',
        employment_type: body.employmentType || 'FULL_TIME',
        salary_range: salaryRange,
        pay_min: body.payMin || null,
        pay_max: body.payMax || null,
        benefits_summary: body.benefitsSummary || null,
        description: fullDescription,
        required_skills: (body.requiredSkills || []).filter(Boolean),
        required_license: (body.requiredLicense || '').trim() || null,
        assessment_enabled: body.assessmentEnabled !== false,
        logic_enabled: Boolean(body.logicEnabled),
        hunt_mode: body.huntMode || 'off',
        hunt_min_fit: body.huntMinFit ?? 75,
        hunt_min_knowledge: body.huntMinKnowledge ?? 70,
        hunt_min_logic: body.huntMinLogic ?? 70,
        is_external: false,
        status: 'open',
      };

    let { data: createdJob, error: jobErr } = await admin
      .from('jobs')
      .insert({
        ...baseJobInsert,
        employer_attested_at: new Date().toISOString(),
        terms_version: TERMS_VERSION,
      })
      .select('id')
      .single();

    if (jobErr && (jobErr.message.includes('employer_attested_at') || jobErr.message.includes('terms_version'))) {
      const retryJob = await admin
        .from('jobs')
        .insert(baseJobInsert)
        .select('id')
        .single();
      createdJob = retryJob.data;
      jobErr = retryJob.error;
    }

    if (jobErr || !createdJob) {
      const msg = jobErr?.message || 'Unable to publish job.';
      const needsUpgrade = /slot|pricing|credit|plan/i.test(msg);
      return NextResponse.json(
        { error: msg, redirectToPricing: needsUpgrade },
        { status: needsUpgrade ? 402 : 500 }
      );
    }

    if (body.assessmentEnabled !== false && Array.isArray(body.questions) && body.questions.length > 0) {
      const activeQuestions = body.questions.filter(
        (q) => body.logicEnabled || q.section !== 'logic'
      );
      await admin.from('job_assessments').upsert(
        {
          job_id: createdJob.id,
          employer_id: user.id,
          role_category: body.roleCategory || 'general',
          logic_recommended: Boolean(body.logicRecommended),
          logic_enabled: Boolean(body.logicEnabled),
          passing_score: body.passingScore ?? 70,
          questions: activeQuestions,
        },
        { onConflict: 'job_id' }
      );
    }

    // Auto-notify Google Web Search Indexing API & IndexNow non-blocking for instant organic discovery
    loadSyndicationConfig(env)
      .then((sCfg) => {
        if (sCfg.autoNotifySearchEngines) {
          return notifySearchEnginesForJob(env, createdJob.id, 'URL_UPDATED');
        }
        return null;
      })
      .catch(() => {});

    // Fire initial Autonomous AI Hunt sweep non-blocking if enabled
    if (body.huntMode && body.huntMode !== 'off' && env.syncSecret) {
      fetch(`${origin}/api/hunt/run`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${env.syncSecret}`,
        },
        body: JSON.stringify({ jobId: createdJob.id }),
      }).catch(() => {});
    }

    return NextResponse.json({ ok: true, jobId: createdJob.id });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Job creation failed.' },
      { status: 500 }
    );
  }
}
