import { createClient } from '@supabase/supabase-js';
import type { RuntimeEnv } from '@/lib/env';

export type AiTaskType =
  | 'resume_fit'
  | 'logic_assessment'
  | 'short_answer_grading'
  | 'interview_kit';

export interface AiEngineConfig {
  model: string;
  temperature: number;
  maxTokens: number;
  weightFit: number;
  weightKnowledge: number;
  weightLogic: number;
  defaultPassingScore: number;
  logicTriggerKeywords: string;
  resumeScoringDirective: string;
  assessmentBuilderDirective: string;
  shortAnswerGradingDirective: string;
  interviewKitDirective: string;
}

export interface PlatformGeneralSettings {
  platformName: string;
  maintenanceBanner: string;
  allowNewSignups: boolean;
  allowDirectApplications: boolean;
  showExternalPartnerJobs: boolean;
  defaultHuntMode: 'autonomous' | 'copilot' | 'off';
  defaultMinFit: number;
  defaultMinKnowledge: number;
  defaultMinLogic: number;
  enforceSmsQuietHours: boolean;
  adminNotificationEmail: string;
}


export interface SyndicationConfig {
  inboundEnabled: boolean;
  enableTheMuseUs: boolean;
  enableRemotiveUs: boolean;
  enableAdzunaUs: boolean;
  enableJoobleUs: boolean;
  enableUsajobs: boolean;
  enableCareerjetUs: boolean;
  enableJsearchUs: boolean;
  enablePartnerFeedsUs: boolean;
  partnerFeedUrlsCsv: string;
  enableGreenhouseUs: boolean;
  greenhouseBoardsCsv: string;
  enableLeverUs: boolean;
  leverSitesCsv: string;
  enableAshbyUs: boolean;
  ashbyBoardsCsv: string;
  allowUsRemote: boolean;
  autoTargetUserLocations: boolean;
  autoPurgeNonUsOnSync: boolean;
  targetStatesAndCitiesCsv: string;
  targetKeywordsCsv: string;
  maxJobsPerSync: number;
  outboundXmlEnabled: boolean;
  excludeFlaggedFromOutbound: boolean;
  prioritizeFeaturedInOutbound: boolean;
  autoNotifySearchEngines: boolean;
}

export interface LaunchChecklistState {
  cronWorkflowCommitted: boolean;
  squareAndResendSecretsSaved: boolean;
  customDomainAndSenderVerified: boolean;
  liveCardVaultTestRefunded: boolean;
  enterpriseQuoteAlertTested: boolean;
  webhooksUpdatedToCustomDomain: boolean;
  notes: string;
}

export interface AiTrainingExample {
  id: string;
  task_type: AiTaskType;
  role_context: string;
  input_sample: string;
  expected_output: string;
  target_score: number | null;
  coaching_note: string | null;
  is_active: boolean;
  created_at: string;
}

export interface LoadedAiContext {
  config: AiEngineConfig;
  examples: AiTrainingExample[];
}

export const DEFAULT_AI_CONFIG: AiEngineConfig = {
  model: '@cf/meta/llama-3.1-8b-instruct',
  temperature: 0.25,
  maxTokens: 1600,
  weightFit: 40,
  weightKnowledge: 35,
  weightLogic: 25,
  defaultPassingScore: 70,
  logicTriggerKeywords:
    'engineer, developer, software, data, analyst, finance, accountant, accounting, controller, estimator, dispatch, dispatcher, logistics, operations, manager, director, coordinator, architect, cyber, network, it, diagnostic, technician, electrician, hvac, plc, triage, nurse, rn, pharmacist, planner, underwriter, qa, product, marketing, strategist',
  resumeScoringDirective:
    'Prioritize verifiable hands-on operational tenure, required licenses/certifications, and quantified outcomes over generic buzzwords. Reward clear progression and direct skill matches.',
  assessmentBuilderDirective:
    'Frame every question around practical on-the-job decisions, real operational constraints, numerical accuracy, or fault-isolation rules. Never use abstract brainteasers or protected-class topics.',
  shortAnswerGradingDirective:
    'Require specific action steps, domain fluency, and a clear business or safety outcome to award scores above 80%. Penalize vague one-line answers.',
  interviewKitDirective:
    'Target missed pre-screen concepts first with structured behavioral follow-ups and clear strong-hire vs warning signals.',
};

export const DEFAULT_GENERAL_SETTINGS: PlatformGeneralSettings = {
  platformName: 'TalentStack',
  maintenanceBanner: '',
  allowNewSignups: true,
  allowDirectApplications: true,
  showExternalPartnerJobs: true,
  defaultHuntMode: 'autonomous',
  defaultMinFit: 75,
  defaultMinKnowledge: 70,
  defaultMinLogic: 70,
  enforceSmsQuietHours: true,
  adminNotificationEmail: 'allpowernj@gmail.com',
};


export const DEFAULT_SYNDICATION_CONFIG: SyndicationConfig = {
  inboundEnabled: true,
  enableTheMuseUs: true,
  enableRemotiveUs: true,
  enableAdzunaUs: true,
  enableJoobleUs: true,
  enableUsajobs: true,
  enableCareerjetUs: true,
  enableJsearchUs: true,
  enablePartnerFeedsUs: true,
  partnerFeedUrlsCsv: '',
  enableGreenhouseUs: true,
  greenhouseBoardsCsv: 'cloudflare, datadog, toast, gusto, roku, texasairsystems, aclunj',
  enableLeverUs: true,
  leverSitesCsv: 'palantir, coalfire, provectus, lifestance',
  enableAshbyUs: true,
  ashbyBoardsCsv: 'ramp, linear',
  allowUsRemote: true,
  autoTargetUserLocations: true,
  autoPurgeNonUsOnSync: true,
  targetStatesAndCitiesCsv:
    'United States; Newark, NJ; Jersey City, NJ; New York, NY; Philadelphia, PA; Chicago, IL; Dallas, TX; Atlanta, GA; Miami, FL; Los Angeles, CA',
  targetKeywordsCsv:
    'Operations, Logistics, Project Manager, Technician, Accounting, Sales, Engineering',
  maxJobsPerSync: 30,
  outboundXmlEnabled: true,
  excludeFlaggedFromOutbound: true,
  prioritizeFeaturedInOutbound: true,
  autoNotifySearchEngines: true,
};

export function sanitizeSyndicationConfig(
  raw?: Partial<SyndicationConfig> | null
): SyndicationConfig {
  const src = raw || {};
  return {
    inboundEnabled: src.inboundEnabled !== false,
    enableTheMuseUs: src.enableTheMuseUs !== false,
    enableRemotiveUs: src.enableRemotiveUs !== false,
    enableAdzunaUs: src.enableAdzunaUs !== false,
    enableJoobleUs: src.enableJoobleUs !== false,
    enableUsajobs: src.enableUsajobs !== false,
    enableCareerjetUs: src.enableCareerjetUs !== false,
    enableJsearchUs: src.enableJsearchUs !== false,
    enablePartnerFeedsUs: src.enablePartnerFeedsUs !== false,
    partnerFeedUrlsCsv:
      typeof src.partnerFeedUrlsCsv === 'string' ? src.partnerFeedUrlsCsv.trim() : '',
    enableGreenhouseUs: src.enableGreenhouseUs !== false,
    greenhouseBoardsCsv:
      typeof src.greenhouseBoardsCsv === 'string'
        ? src.greenhouseBoardsCsv.trim()
        : DEFAULT_SYNDICATION_CONFIG.greenhouseBoardsCsv,
    enableLeverUs: src.enableLeverUs !== false,
    leverSitesCsv:
      typeof src.leverSitesCsv === 'string'
        ? src.leverSitesCsv.trim()
        : DEFAULT_SYNDICATION_CONFIG.leverSitesCsv,
    enableAshbyUs: src.enableAshbyUs !== false,
    ashbyBoardsCsv:
      typeof src.ashbyBoardsCsv === 'string'
        ? src.ashbyBoardsCsv.trim()
        : DEFAULT_SYNDICATION_CONFIG.ashbyBoardsCsv,
    allowUsRemote: src.allowUsRemote !== false,
    autoTargetUserLocations: src.autoTargetUserLocations !== false,
    autoPurgeNonUsOnSync: src.autoPurgeNonUsOnSync !== false,
    targetStatesAndCitiesCsv:
      typeof src.targetStatesAndCitiesCsv === 'string' && src.targetStatesAndCitiesCsv.trim()
        ? src.targetStatesAndCitiesCsv.trim()
        : DEFAULT_SYNDICATION_CONFIG.targetStatesAndCitiesCsv,
    targetKeywordsCsv:
      typeof src.targetKeywordsCsv === 'string' && src.targetKeywordsCsv.trim()
        ? src.targetKeywordsCsv.trim()
        : DEFAULT_SYNDICATION_CONFIG.targetKeywordsCsv,
    maxJobsPerSync: Math.max(
      5,
      Math.min(80, Math.round(Number(src.maxJobsPerSync ?? DEFAULT_SYNDICATION_CONFIG.maxJobsPerSync)))
    ),
    outboundXmlEnabled: src.outboundXmlEnabled !== false,
    excludeFlaggedFromOutbound: src.excludeFlaggedFromOutbound !== false,
    prioritizeFeaturedInOutbound: src.prioritizeFeaturedInOutbound !== false,
    autoNotifySearchEngines: src.autoNotifySearchEngines !== false,
  };
}

export async function loadSyndicationConfig(env: RuntimeEnv): Promise<SyndicationConfig> {
  if (!env.supabaseUrl || !env.supabaseServiceRoleKey) {
    return DEFAULT_SYNDICATION_CONFIG;
  }
  try {
    const admin = createClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
      auth: { persistSession: false },
    });
    const { data } = await admin
      .from('platform_settings')
      .select('*')
      .eq('id', 'global')
      .maybeSingle();

    const rowRecord = (data || {}) as Record<string, unknown>;
    const dedicated = rowRecord.syndication_config as Partial<SyndicationConfig> | undefined;
    const settingsBag = (rowRecord.settings || {}) as Record<string, unknown>;
    const fallbackNested = settingsBag.syndicationConfig as Partial<SyndicationConfig> | undefined;

    const merged =
      dedicated && Object.keys(dedicated).length > 0 ? dedicated : fallbackNested || {};

    return sanitizeSyndicationConfig(merged);
  } catch {
    return DEFAULT_SYNDICATION_CONFIG;
  }
}

export const DEFAULT_LAUNCH_CHECKLIST: LaunchChecklistState = {
  cronWorkflowCommitted: false,
  squareAndResendSecretsSaved: false,
  customDomainAndSenderVerified: false,
  liveCardVaultTestRefunded: false,
  enterpriseQuoteAlertTested: false,
  webhooksUpdatedToCustomDomain: false,
  notes:
    'Pre-Launch Reminder: Once daily-platform-cron.yml is committed and SQUARE_APPLICATION_ID + RESEND_API_KEY are saved in Cloudflare, test a live Card-on-File vault + Enterprise quote alert, and connect custom domain on Cloudflare + Resend.',
};

let cachedContext: { expiresAt: number; data: LoadedAiContext } | null = null;

export function invalidateAiConfigCache(): void {
  cachedContext = null;
}

export function sanitizeAiConfig(raw?: Partial<AiEngineConfig> | null): AiEngineConfig {
  const src = raw || {};
  const wFit = Math.max(0, Math.min(100, Number(src.weightFit ?? DEFAULT_AI_CONFIG.weightFit)));
  const wKn = Math.max(
    0,
    Math.min(100, Number(src.weightKnowledge ?? DEFAULT_AI_CONFIG.weightKnowledge))
  );
  const wLg = Math.max(0, Math.min(100, Number(src.weightLogic ?? DEFAULT_AI_CONFIG.weightLogic)));

  return {
    model:
      typeof src.model === 'string' && src.model.trim().startsWith('@cf/')
        ? src.model.trim()
        : DEFAULT_AI_CONFIG.model,
    temperature: Math.max(
      0,
      Math.min(0.9, Number(src.temperature ?? DEFAULT_AI_CONFIG.temperature))
    ),
    maxTokens: Math.max(
      400,
      Math.min(3200, Math.round(Number(src.maxTokens ?? DEFAULT_AI_CONFIG.maxTokens)))
    ),
    weightFit: wFit,
    weightKnowledge: wKn,
    weightLogic: wLg,
    defaultPassingScore: Math.max(
      40,
      Math.min(95, Math.round(Number(src.defaultPassingScore ?? DEFAULT_AI_CONFIG.defaultPassingScore)))
    ),
    logicTriggerKeywords:
      typeof src.logicTriggerKeywords === 'string' && src.logicTriggerKeywords.trim()
        ? src.logicTriggerKeywords.trim()
        : DEFAULT_AI_CONFIG.logicTriggerKeywords,
    resumeScoringDirective:
      typeof src.resumeScoringDirective === 'string'
        ? src.resumeScoringDirective.trim()
        : DEFAULT_AI_CONFIG.resumeScoringDirective,
    assessmentBuilderDirective:
      typeof src.assessmentBuilderDirective === 'string'
        ? src.assessmentBuilderDirective.trim()
        : DEFAULT_AI_CONFIG.assessmentBuilderDirective,
    shortAnswerGradingDirective:
      typeof src.shortAnswerGradingDirective === 'string'
        ? src.shortAnswerGradingDirective.trim()
        : DEFAULT_AI_CONFIG.shortAnswerGradingDirective,
    interviewKitDirective:
      typeof src.interviewKitDirective === 'string'
        ? src.interviewKitDirective.trim()
        : DEFAULT_AI_CONFIG.interviewKitDirective,
  };
}

export async function loadActiveAiContext(
  env: RuntimeEnv,
  bypassCache = false
): Promise<LoadedAiContext> {
  if (!bypassCache && cachedContext && cachedContext.expiresAt > Date.now()) {
    return cachedContext.data;
  }

  if (!env.supabaseUrl || !env.supabaseServiceRoleKey) {
    return { config: DEFAULT_AI_CONFIG, examples: [] };
  }

  try {
    const admin = createClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
      auth: { persistSession: false },
    });

    const [{ data: row }, { data: exRows }] = await Promise.all([
      admin.from('platform_settings').select('ai_config').eq('id', 'global').maybeSingle(),
      admin
        .from('ai_training_examples')
        .select('*')
        .eq('is_active', true)
        .order('created_at', { ascending: false })
        .limit(24),
    ]);

    const config = sanitizeAiConfig((row?.ai_config || {}) as Partial<AiEngineConfig>);
    const examples: AiTrainingExample[] = (exRows || []).map((r) => ({
      id: String(r.id),
      task_type: (r.task_type as AiTaskType) || 'resume_fit',
      role_context: String(r.role_context || ''),
      input_sample: String(r.input_sample || ''),
      expected_output: String(r.expected_output || ''),
      target_score: typeof r.target_score === 'number' ? r.target_score : null,
      coaching_note: r.coaching_note ? String(r.coaching_note) : null,
      is_active: Boolean(r.is_active),
      created_at: String(r.created_at || ''),
    }));

    const loaded = { config, examples };
    cachedContext = { expiresAt: Date.now() + 20_000, data: loaded };
    return loaded;
  } catch {
    return { config: DEFAULT_AI_CONFIG, examples: [] };
  }
}

export function formatFewShotExamples(
  examples: AiTrainingExample[],
  taskType: AiTaskType,
  maxItems = 3
): string {
  const matching = examples.filter((e) => e.is_active && e.task_type === taskType).slice(0, maxItems);
  if (matching.length === 0) return '';

  const blocks = matching.map((ex, idx) => {
    const lines = [
      `Calibration Example #${idx + 1} (${ex.role_context}):`,
      `Input: ${ex.input_sample.slice(0, 500)}`,
      ex.target_score !== null ? `Calibrated Target Score: ${ex.target_score}/100` : '',
      `Expected Output: ${ex.expected_output.slice(0, 500)}`,
      ex.coaching_note ? `Admin Calibration Rule: ${ex.coaching_note}` : '',
    ].filter(Boolean);
    return lines.join('\n');
  });

  return `\n\nADMIN CALIBRATION EXAMPLES (Follow these benchmark standards closely):\n${blocks.join('\n\n')}`;
}
