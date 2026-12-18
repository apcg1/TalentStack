import { getCloudflareContext } from '@opennextjs/cloudflare';

export interface RuntimeEnv {
  raw: Record<string, unknown>;
  supabaseUrl: string;
  supabasePublishableKey: string;
  supabaseServiceRoleKey: string;
  syncSecret: string;
  squareEnv: 'production' | 'sandbox';
  squareBaseUrl: string;
  squareAccessToken: string;
  squareApplicationId: string;
  squareLocationId: string;
  squareWebhookSignatureKey: string;
  squareWebhookNotificationUrl: string;
  resendApiKey: string;
  resendFromEmail: string;
  adminAlertEmail: string;
  ownerEmail: string;
  adminEmails: string[];
  mailingAddress: string;
  serperApiKey: string;
  exaApiKey: string;
  apolloApiKey: string;
  // Inbound US Job Board & Backfill APIs
  adzunaAppId: string;
  adzunaAppKey: string;
  joobleApiKey: string;
  usajobsApiKey: string;
  usajobsUserAgent: string;
  theMuseApiKey: string;
  careerjetApiKey: string;
  jsearchApiKey: string;
  talentComApiKey: string;
  talentComPublisherId: string;
  talentComFeedUrl: string;
  partnerFeedUrls: string;
  // Outbound Instant Search Engine Indexing (Google Indexing API v3 + IndexNow)
  googleServiceAccountJson: string;
  googleIndexingClientEmail: string;
  googleIndexingPrivateKey: string;
  indexNowApiKey: string;
  // Optional Twilio Opt-In SMS
  twilioAccountSid: string;
  twilioAuthToken: string;
  twilioPhoneNumber: string;
  twilioWebhookUrl: string;
  siteUrl: string;
  aiBinding: {
    run: (model: string, input: Record<string, unknown>) => Promise<unknown>;
  } | null;
}

function pick(bag: Record<string, unknown>, key: string, fallback = ''): string {
  const val = bag[key] ?? process.env[key];
  return typeof val === 'string' && val.trim() ? val.trim() : fallback;
}

export async function getRuntimeEnv(reqOrigin?: string): Promise<RuntimeEnv> {
  let cfEnv: Record<string, unknown> = {};
  try {
    const ctx = await getCloudflareContext({ async: true });
    cfEnv = (ctx.env || {}) as unknown as Record<string, unknown>;
  } catch {
    cfEnv = {};
  }

  const squareEnvRaw = pick(cfEnv, 'SQUARE_ENVIRONMENT', 'production').toLowerCase();
  const squareEnv: 'production' | 'sandbox' =
    squareEnvRaw === 'sandbox' ? 'sandbox' : 'production';

  const siteUrl =
    pick(cfEnv, 'NEXT_PUBLIC_SITE_URL') ||
    reqOrigin ||
    'https://talentstack.allpowernj.workers.dev';

  const aiCandidate = cfEnv.AI as
    | { run?: (model: string, input: Record<string, unknown>) => Promise<unknown> }
    | undefined;

  const publishableKey =
    pick(cfEnv, 'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY') ||
    pick(cfEnv, 'NEXT_PUBLIC_SUPABASE_ANON_KEY') ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    '';

  const adminAlertEmail = pick(cfEnv, 'ADMIN_ALERT_EMAIL', 'allpowernj@gmail.com');
  const ownerEmail = pick(cfEnv, 'OWNER_ADMIN_EMAIL', adminAlertEmail).toLowerCase();

  return {
    raw: cfEnv,
    supabaseUrl:
      pick(cfEnv, 'NEXT_PUBLIC_SUPABASE_URL') || process.env.NEXT_PUBLIC_SUPABASE_URL || '',
    supabasePublishableKey: publishableKey,
    supabaseServiceRoleKey: pick(cfEnv, 'SUPABASE_SERVICE_ROLE_KEY'),
    syncSecret: pick(cfEnv, 'SYNC_SECRET'),
    squareEnv,
    squareBaseUrl:
      squareEnv === 'production'
        ? 'https://connect.squareup.com'
        : 'https://connect.squareupsandbox.com',
    squareAccessToken: pick(cfEnv, 'SQUARE_ACCESS_TOKEN'),
    squareApplicationId: pick(cfEnv, 'SQUARE_APPLICATION_ID'),
    squareLocationId: pick(cfEnv, 'SQUARE_LOCATION_ID'),
    squareWebhookSignatureKey: pick(cfEnv, 'SQUARE_WEBHOOK_SIGNATURE_KEY'),
    squareWebhookNotificationUrl:
      pick(cfEnv, 'SQUARE_WEBHOOK_NOTIFICATION_URL') ||
      `${siteUrl}/api/billing/square-webhook`,
    resendApiKey: pick(cfEnv, 'RESEND_API_KEY'),
    resendFromEmail: pick(
      cfEnv,
      'RESEND_FROM_EMAIL',
      'TalentStack AI <alerts@notifications.talentstack.io>'
    ),
    adminAlertEmail,
    ownerEmail,
    adminEmails: [ownerEmail],
    mailingAddress: pick(
      cfEnv,
      'COMPANY_MAILING_ADDRESS',
      'TalentStack Hiring Network • Clark, NJ 07066'
    ),
    serperApiKey: pick(cfEnv, 'SERPER_API_KEY'),
    exaApiKey: pick(cfEnv, 'EXA_API_KEY'),
    apolloApiKey: pick(cfEnv, 'APOLLO_API_KEY'),
    adzunaAppId: pick(cfEnv, 'ADZUNA_APP_ID'),
    adzunaAppKey: pick(cfEnv, 'ADZUNA_APP_KEY'),
    joobleApiKey: pick(cfEnv, 'JOOBLE_API_KEY'),
    usajobsApiKey: pick(cfEnv, 'USAJOBS_API_KEY'),
    usajobsUserAgent: pick(cfEnv, 'USAJOBS_USER_AGENT', adminAlertEmail),
    theMuseApiKey: pick(cfEnv, 'THE_MUSE_API_KEY'),
    careerjetApiKey: pick(cfEnv, 'CAREERJET_API_KEY'),
    jsearchApiKey: pick(cfEnv, 'JSEARCH_API_KEY'),
    talentComApiKey: pick(cfEnv, 'TALENT_COM_API_KEY'),
    talentComPublisherId: pick(cfEnv, 'TALENT_COM_PUBLISHER_ID'),
    talentComFeedUrl: pick(cfEnv, 'TALENT_COM_FEED_URL'),
    partnerFeedUrls: pick(cfEnv, 'PARTNER_FEED_URLS'),
    googleServiceAccountJson: pick(cfEnv, 'GOOGLE_SERVICE_ACCOUNT_JSON'),
    googleIndexingClientEmail: pick(cfEnv, 'GOOGLE_INDEXING_CLIENT_EMAIL'),
    googleIndexingPrivateKey: pick(cfEnv, 'GOOGLE_INDEXING_PRIVATE_KEY'),
    indexNowApiKey: pick(cfEnv, 'INDEXNOW_API_KEY'),
    twilioAccountSid: pick(cfEnv, 'TWILIO_ACCOUNT_SID'),
    twilioAuthToken: pick(cfEnv, 'TWILIO_AUTH_TOKEN'),
    twilioPhoneNumber: pick(cfEnv, 'TWILIO_PHONE_NUMBER'),
    twilioWebhookUrl: pick(cfEnv, 'TWILIO_WEBHOOK_URL'),
    siteUrl,
    aiBinding:
      aiCandidate && typeof aiCandidate.run === 'function'
        ? { run: aiCandidate.run.bind(aiCandidate) }
        : null,
  };
}
