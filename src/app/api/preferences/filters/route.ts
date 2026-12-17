import { NextResponse } from 'next/server';
import { createClient as createAdminClient } from '@supabase/supabase-js';
import { createClient as createServerSupabase } from '@/lib/supabase/server';
import { getRuntimeEnv } from '@/lib/env';
import {
  DEFAULT_EMPLOYER_VAULT_FILTERS,
  DEFAULT_JOB_FILTER_PREFERENCES,
  sanitizeJobFilterPreferences,
  type EmployerVaultFilterDefaults,
  type JobFilterPreferences,
} from '@/lib/jobs/us-geo';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const supabaseUser = await createServerSupabase();
    const {
      data: { user },
    } = await supabaseUser.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: 'Sign in to sync default filters across devices (saved locally in this browser).' },
        { status: 401 }
      );
    }

    const body = (await req.json()) as {
      action?: 'save_job_defaults' | 'reset_job_defaults' | 'save_employer_defaults';
      filters?: Partial<JobFilterPreferences>;
      preferredLocation?: string;
      employerFilters?: Partial<EmployerVaultFilterDefaults>;
    };

    const env = await getRuntimeEnv(new URL(req.url).origin);
    if (!env.supabaseUrl || !env.supabaseServiceRoleKey) {
      return NextResponse.json({ error: 'Database configuration missing.' }, { status: 500 });
    }

    const adminDb = createAdminClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
      auth: { persistSession: false },
    });

    if (body.action === 'save_employer_defaults') {
      const empRaw = body.employerFilters || {};
      const cleanEmp: EmployerVaultFilterDefaults = {
        stageFilter:
          typeof empRaw.stageFilter === 'string' ? empRaw.stageFilter : DEFAULT_EMPLOYER_VAULT_FILTERS.stageFilter,
        jobFilter:
          typeof empRaw.jobFilter === 'string' ? empRaw.jobFilter : DEFAULT_EMPLOYER_VAULT_FILTERS.jobFilter,
        minFitScore: Math.max(0, Math.min(95, Math.round(Number(empRaw.minFitScore || 0)))),
        sortBy:
          empRaw.sortBy === 'newest' || empRaw.sortBy === 'rating_desc'
            ? empRaw.sortBy
            : 'score_desc',
      };

      const { error: dbErr } = await adminDb
        .from('profiles')
        .update({ default_employer_filters: cleanEmp })
        .eq('id', user.id);

      await adminDb.auth.admin.updateUserById(user.id, {
        user_metadata: {
          ...(user.user_metadata || {}),
          default_employer_filters: cleanEmp,
        },
      });

      return NextResponse.json({
        ok: true,
        persistedToProfile: !dbErr,
        employerFilters: cleanEmp,
      });
    }

    const isReset = body.action === 'reset_job_defaults';
    const nextFilters = isReset
      ? DEFAULT_JOB_FILTER_PREFERENCES
      : sanitizeJobFilterPreferences(body.filters);

    const nextLocation = isReset
      ? null
      : (body.preferredLocation ?? nextFilters.anchorLocation ?? '').trim() || null;

    const { error: profErr } = await adminDb
      .from('profiles')
      .update({
        preferred_location: nextLocation,
        default_job_filters: isReset ? {} : nextFilters,
      })
      .eq('id', user.id);

    // Also mirror into user_metadata so defaults persist even before running migration_v6 SQL
    await adminDb.auth.admin.updateUserById(user.id, {
      user_metadata: {
        ...(user.user_metadata || {}),
        preferred_location: nextLocation,
        default_job_filters: isReset ? {} : nextFilters,
      },
    });

    return NextResponse.json({
      ok: true,
      persistedToProfile: !profErr,
      filters: nextFilters,
      preferredLocation: nextLocation,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unable to save default filters.' },
      { status: 500 }
    );
  }
}
