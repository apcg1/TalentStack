import { NextResponse } from 'next/server';
import { getSessionAdminContext, recordAdminAudit } from '@/lib/security/admin';
import {
  DEFAULT_AI_CONFIG,
  DEFAULT_GENERAL_SETTINGS,
  DEFAULT_LAUNCH_CHECKLIST,
  invalidateAiConfigCache,
  sanitizeAiConfig,
  type AiEngineConfig,
  type LaunchChecklistState,
  type PlatformGeneralSettings,
} from '@/lib/ai/config';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    const ctx = await getSessionAdminContext(new URL(req.url).origin);
    if (!ctx.isAuthenticated) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (!ctx.isAdmin || !ctx.adminDb) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const { data, error } = await ctx.adminDb
      .from('platform_settings')
      .select('*')
      .eq('id', 'global')
      .maybeSingle();

    const rawSettings = (data?.settings || {}) as Partial<PlatformGeneralSettings>;
    const rawAi = (data?.ai_config || {}) as Partial<AiEngineConfig>;
    const rawChecklist = (data?.launch_checklist || {}) as Partial<LaunchChecklistState>;

    const settings: PlatformGeneralSettings = {
      ...DEFAULT_GENERAL_SETTINGS,
      adminNotificationEmail: ctx.env.adminAlertEmail || DEFAULT_GENERAL_SETTINGS.adminNotificationEmail,
      ...rawSettings,
    };

    const aiConfig = sanitizeAiConfig({ ...DEFAULT_AI_CONFIG, ...rawAi });

    const isCustomDomain = !ctx.env.siteUrl.includes('.workers.dev') && !ctx.env.siteUrl.includes('localhost');
    const hasSquareAndResend = Boolean(ctx.env.squareApplicationId && ctx.env.resendApiKey);

    const launchChecklist: LaunchChecklistState = {
      ...DEFAULT_LAUNCH_CHECKLIST,
      ...rawChecklist,
      squareAndResendSecretsSaved:
        Boolean(rawChecklist.squareAndResendSecretsSaved) || hasSquareAndResend,
      customDomainAndSenderVerified:
        Boolean(rawChecklist.customDomainAndSenderVerified) || isCustomDomain,
    };

    return NextResponse.json({
      ok: true,
      tableReady: !error,
      updatedAt: data?.updated_at || null,
      settings,
      aiConfig,
      launchChecklist,
      liveEnvFlags: {
        hasSquareApplicationId: Boolean(ctx.env.squareApplicationId),
        hasSquareAccessToken: Boolean(ctx.env.squareAccessToken),
        hasResendApiKey: Boolean(ctx.env.resendApiKey),
        resendFromEmail: ctx.env.resendFromEmail,
        siteUrl: ctx.env.siteUrl,
        isCustomDomain,
      },
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load platform settings.' },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const ctx = await getSessionAdminContext(new URL(req.url).origin);
    if (!ctx.isAuthenticated) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (!ctx.isAdmin || !ctx.adminDb) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const body = (await req.json()) as {
      settings?: Partial<PlatformGeneralSettings>;
      aiConfig?: Partial<AiEngineConfig>;
      launchChecklist?: Partial<LaunchChecklistState>;
    };

    const { data: existing, error: readErr } = await ctx.adminDb
      .from('platform_settings')
      .select('*')
      .eq('id', 'global')
      .maybeSingle();

    if (readErr) {
      return NextResponse.json(
        {
          error:
            'Run supabase/migration_v3_admin_ai.sql in Supabase SQL Editor first to enable persistent platform_settings.',
        },
        { status: 400 }
      );
    }

    const mergedSettings: PlatformGeneralSettings = {
      ...DEFAULT_GENERAL_SETTINGS,
      ...((existing?.settings || {}) as Partial<PlatformGeneralSettings>),
      ...(body.settings || {}),
    };

    const mergedAiConfig = sanitizeAiConfig({
      ...DEFAULT_AI_CONFIG,
      ...((existing?.ai_config || {}) as Partial<AiEngineConfig>),
      ...(body.aiConfig || {}),
    });

    const mergedChecklist: LaunchChecklistState = {
      ...DEFAULT_LAUNCH_CHECKLIST,
      ...((existing?.launch_checklist || {}) as Partial<LaunchChecklistState>),
      ...(body.launchChecklist || {}),
    };

    const { error: saveErr } = await ctx.adminDb.from('platform_settings').upsert(
      {
        id: 'global',
        settings: mergedSettings,
        ai_config: mergedAiConfig,
        launch_checklist: mergedChecklist,
        updated_by: ctx.userId,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' }
    );

    if (saveErr) {
      return NextResponse.json({ error: saveErr.message }, { status: 500 });
    }

    invalidateAiConfigCache();

    await recordAdminAudit(ctx.adminDb, {
      adminId: ctx.userId,
      adminEmail: ctx.email,
      action: 'save_platform_settings',
      targetInfo: 'global',
      metadata: {
        updatedSettings: Boolean(body.settings),
        updatedAiConfig: Boolean(body.aiConfig),
        updatedChecklist: Boolean(body.launchChecklist),
      },
    });

    return NextResponse.json({
      ok: true,
      settings: mergedSettings,
      aiConfig: mergedAiConfig,
      launchChecklist: mergedChecklist,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unable to save platform settings.' },
      { status: 500 }
    );
  }
}
