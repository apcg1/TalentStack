import { NextResponse } from 'next/server';
import { getSessionAdminContext, recordAdminAudit } from '@/lib/security/admin';
import {
  DEFAULT_AI_CONFIG,
  DEFAULT_GENERAL_SETTINGS,
  DEFAULT_LAUNCH_CHECKLIST,
  DEFAULT_SYNDICATION_CONFIG,
  invalidateAiConfigCache,
  sanitizeAiConfig,
  sanitizeSyndicationConfig,
  type AiEngineConfig,
  type LaunchChecklistState,
  type PlatformGeneralSettings,
  type SyndicationConfig,
} from '@/lib/ai/config';
import { getGoogleIndexingServiceEmail, hasGoogleIndexingCredentials } from '@/lib/seo/indexing';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    const ctx = await getSessionAdminContext(new URL(req.url).origin);
    if (!ctx.isAuthenticated) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (!ctx.isOwner || !ctx.adminDb) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const { data, error } = await ctx.adminDb
      .from('platform_settings')
      .select('*')
      .eq('id', 'global')
      .maybeSingle();

    const rowRec = (data || {}) as Record<string, unknown>;
    const rawSettingsBag = (rowRec.settings || {}) as Record<string, unknown>;
    const rawSettings = rawSettingsBag as Partial<PlatformGeneralSettings>;
    const rawAi = (rowRec.ai_config || {}) as Partial<AiEngineConfig>;
    const rawChecklist = (rowRec.launch_checklist || {}) as Partial<LaunchChecklistState>;

    const rawSyndication =
      (rowRec.syndication_config as Partial<SyndicationConfig> | undefined) &&
      Object.keys((rowRec.syndication_config as Record<string, unknown>) || {}).length > 0
        ? (rowRec.syndication_config as Partial<SyndicationConfig>)
        : ((rawSettingsBag.syndicationConfig || {}) as Partial<SyndicationConfig>);

    const settings: PlatformGeneralSettings = {
      ...DEFAULT_GENERAL_SETTINGS,
      adminNotificationEmail:
        ctx.env.adminAlertEmail || DEFAULT_GENERAL_SETTINGS.adminNotificationEmail,
      ...rawSettings,
    };

    const aiConfig = sanitizeAiConfig({ ...DEFAULT_AI_CONFIG, ...rawAi });
    const syndicationConfig = sanitizeSyndicationConfig({
      ...DEFAULT_SYNDICATION_CONFIG,
      ...rawSyndication,
    });

    const isCustomDomain =
      !ctx.env.siteUrl.includes('.workers.dev') && !ctx.env.siteUrl.includes('localhost');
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
      updatedAt: rowRec.updated_at || null,
      settings,
      aiConfig,
      syndicationConfig,
      launchChecklist,
      liveEnvFlags: {
        hasSquareApplicationId: Boolean(ctx.env.squareApplicationId),
        hasSquareAccessToken: Boolean(ctx.env.squareAccessToken),
        hasResendApiKey: Boolean(ctx.env.resendApiKey),
        hasAdzunaKeys: Boolean(ctx.env.adzunaAppId && ctx.env.adzunaAppKey),
        hasJoobleKey: Boolean(ctx.env.joobleApiKey),
        hasUsajobsKey: Boolean(ctx.env.usajobsApiKey),
        hasCareerjetKey: Boolean(ctx.env.careerjetApiKey),
        hasJsearchKey: Boolean(ctx.env.jsearchApiKey),
        hasMuseKey: Boolean(ctx.env.theMuseApiKey),
        hasTalentComFeed: Boolean(
          ctx.env.talentComFeedUrl || ctx.env.talentComApiKey || ctx.env.partnerFeedUrls
        ),
        hasGoogleIndexing: hasGoogleIndexingCredentials(ctx.env),
        googleServiceEmail: getGoogleIndexingServiceEmail(ctx.env),
        hasIndexNowKey: Boolean(ctx.env.indexNowApiKey),
        resendFromEmail: ctx.env.resendFromEmail,
        siteUrl: ctx.env.siteUrl,
        isCustomDomain,
      },
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load settings.' },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const ctx = await getSessionAdminContext(new URL(req.url).origin);
    if (!ctx.isAuthenticated) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (!ctx.isOwner || !ctx.adminDb) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const body = (await req.json()) as {
      settings?: Partial<PlatformGeneralSettings>;
      aiConfig?: Partial<AiEngineConfig>;
      syndicationConfig?: Partial<SyndicationConfig>;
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
            'Run supabase/migration_v3_admin_ai.sql in Supabase SQL Editor first to enable platform_settings.',
        },
        { status: 400 }
      );
    }

    const existingRec = (existing || {}) as Record<string, unknown>;
    const existingSettingsBag = (existingRec.settings || {}) as Record<string, unknown>;
    const existingSyndication =
      (existingRec.syndication_config as Partial<SyndicationConfig> | undefined) &&
      Object.keys((existingRec.syndication_config as Record<string, unknown>) || {}).length > 0
        ? (existingRec.syndication_config as Partial<SyndicationConfig>)
        : ((existingSettingsBag.syndicationConfig || {}) as Partial<SyndicationConfig>);

    const mergedSyndication = sanitizeSyndicationConfig({
      ...DEFAULT_SYNDICATION_CONFIG,
      ...existingSyndication,
      ...(body.syndicationConfig || {}),
    });

    const mergedSettings: PlatformGeneralSettings & { syndicationConfig?: SyndicationConfig } = {
      ...DEFAULT_GENERAL_SETTINGS,
      ...(existingSettingsBag as Partial<PlatformGeneralSettings>),
      ...(body.settings || {}),
      syndicationConfig: mergedSyndication,
    };

    const mergedAiConfig = sanitizeAiConfig({
      ...DEFAULT_AI_CONFIG,
      ...((existingRec.ai_config || {}) as Partial<AiEngineConfig>),
      ...(body.aiConfig || {}),
    });

    const mergedChecklist: LaunchChecklistState = {
      ...DEFAULT_LAUNCH_CHECKLIST,
      ...((existingRec.launch_checklist || {}) as Partial<LaunchChecklistState>),
      ...(body.launchChecklist || {}),
    };

    let { error: saveErr } = await ctx.adminDb.from('platform_settings').upsert(
      {
        id: 'global',
        settings: mergedSettings,
        ai_config: mergedAiConfig,
        syndication_config: mergedSyndication,
        launch_checklist: mergedChecklist,
        updated_by: ctx.userId,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' }
    );

    if (saveErr && saveErr.message.includes('syndication_config')) {
      const retry = await ctx.adminDb.from('platform_settings').upsert(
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
      saveErr = retry.error;
    }

    if (saveErr) return NextResponse.json({ error: saveErr.message }, { status: 500 });

    invalidateAiConfigCache();

    await recordAdminAudit(ctx.adminDb, {
      adminId: ctx.userId,
      adminEmail: ctx.email,
      action: 'save_platform_settings',
      targetInfo: 'global',
    });

    return NextResponse.json({
      ok: true,
      settings: mergedSettings,
      aiConfig: mergedAiConfig,
      syndicationConfig: mergedSyndication,
      launchChecklist: mergedChecklist,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unable to save settings.' },
      { status: 500 }
    );
  }
}
