import { NextResponse } from 'next/server';
import { getSessionAdminContext, recordAdminAudit } from '@/lib/security/admin';
import { buildEnterpriseOwnerAlertEmail, sendTransactionalEmail } from '@/lib/email/resend';
import { hasGoogleIndexingCredentials } from '@/lib/seo/indexing';

export const dynamic = 'force-dynamic';

export interface DiagnosticCheckResult {
  id: string;
  name: string;
  status: 'pass' | 'warn' | 'fail';
  latencyMs: number;
  summary: string;
  detail: string;
}

export async function GET(req: Request) {
  try {
    const ctx = await getSessionAdminContext(new URL(req.url).origin);
    if (!ctx.isAuthenticated) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (!ctx.isOwner || !ctx.adminDb) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const checks: DiagnosticCheckResult[] = [];
    const env = ctx.env;
    const db = ctx.adminDb;

    // 1. SUPABASE DATABASE & TABLES PROBE
    const tDb = Date.now();
    const [
      profCount,
      jobsCount,
      appsCount,
      ordersCount,
      prospectsCount,
      v3SettingsCheck,
      v3ExamplesCheck,
    ] = await Promise.all([
      db.from('profiles').select('id', { count: 'exact', head: true }),
      db.from('jobs').select('id', { count: 'exact', head: true }),
      db.from('applications').select('id', { count: 'exact', head: true }),
      db.from('square_orders').select('id', { count: 'exact', head: true }),
      db.from('hunt_prospects').select('id', { count: 'exact', head: true }),
      db.from('platform_settings').select('id').eq('id', 'global').maybeSingle(),
      db.from('ai_training_examples').select('id', { count: 'exact', head: true }),
    ]);
    const dbLatency = Date.now() - tDb;

    const v3Ready = !v3SettingsCheck.error && !v3ExamplesCheck.error && ctx.v3SchemaReady;
    checks.push({
      id: 'supabase_db',
      name: 'Supabase Database & Schema',
      status: profCount.error ? 'fail' : v3Ready ? 'pass' : 'warn',
      latencyMs: dbLatency,
      summary: profCount.error
        ? 'Database query failed'
        : v3Ready
          ? `Connected (${profCount.count ?? 0} profiles, ${jobsCount.count ?? 0} jobs, ${appsCount.count ?? 0} apps)`
          : 'Core V2 live — V3 Admin SQL migration pending',
      detail: profCount.error
        ? profCount.error.message
        : v3Ready
          ? `Orders: ${ordersCount.count ?? 0} • Matched Leads: ${prospectsCount.count ?? 0} • AI Calibration Examples: ${v3ExamplesCheck.count ?? 0}`
          : 'Run supabase/migration_v3_admin_ai.sql in Supabase SQL Editor to enable persistent platform_settings, ai_training_examples, and admin_audit_logs.',
    });

    // 2. SUPABASE STORAGE BUCKET CHECK
    const tSt = Date.now();
    const { data: buckets, error: bucketErr } = await db.storage.listBuckets();
    const hasMediaBucket = (buckets || []).some((b) => b.id === 'company-media');
    checks.push({
      id: 'supabase_storage',
      name: 'Company Media Storage Bucket',
      status: bucketErr ? 'fail' : hasMediaBucket ? 'pass' : 'warn',
      latencyMs: Date.now() - tSt,
      summary: hasMediaBucket
        ? 'Bucket "company-media" online & public'
        : 'Bucket "company-media" not found',
      detail: bucketErr
        ? bucketErr.message
        : hasMediaBucket
          ? 'Employer logo and banner uploads are operational.'
          : 'Run migration_v2_enterprise.sql in Supabase to create the company-media storage bucket.',
    });

    // 3. CLOUDFLARE WORKERS AI LIVE INFERENCE CHECK
    const tAi = Date.now();
    if (!env.aiBinding) {
      checks.push({
        id: 'workers_ai',
        name: 'Cloudflare Workers AI Binding (env.AI)',
        status: 'warn',
        latencyMs: 0,
        summary: 'Workers AI binding not attached (running deterministic fallback)',
        detail:
          'Add Workers AI binding named "AI" in Cloudflare Dashboard → Workers & Pages → talentstack → Settings → Bindings.',
      });
    } else {
      try {
        const aiOut = (await env.aiBinding.run('@cf/meta/llama-3.1-8b-instruct', {
          messages: [
            { role: 'system', content: 'Reply with exact JSON: {"status":"ONLINE"}' },
            { role: 'user', content: 'Health check' },
          ],
          temperature: 0.1,
          max_tokens: 32,
        })) as { response?: string };

        checks.push({
          id: 'workers_ai',
          name: 'Cloudflare Workers AI Binding (env.AI)',
          status: 'pass',
          latencyMs: Date.now() - tAi,
          summary: 'Live LLM inference healthy',
          detail: `Model @cf/meta/llama-3.1-8b-instruct responded: ${(aiOut?.response || 'OK').trim().slice(0, 80)}`,
        });
      } catch (aiErr: unknown) {
        checks.push({
          id: 'workers_ai',
          name: 'Cloudflare Workers AI Binding (env.AI)',
          status: 'fail',
          latencyMs: Date.now() - tAi,
          summary: 'Workers AI binding threw an error',
          detail: aiErr instanceof Error ? aiErr.message : 'Unknown Workers AI error',
        });
      }
    }

    // 4. SQUARE BILLING & CARD VAULT PROBE
    const tSq = Date.now();
    if (!env.squareAccessToken || !env.squareLocationId) {
      checks.push({
        id: 'square_billing',
        name: 'Square Billing & Card-on-File Vault',
        status: 'fail',
        latencyMs: 0,
        summary: 'SQUARE_ACCESS_TOKEN or SQUARE_LOCATION_ID missing',
        detail: 'Configure Square credentials in Cloudflare Variables and Secrets.',
      });
    } else {
      try {
        const sqRes = await fetch(
          `${env.squareBaseUrl}/v2/locations/${encodeURIComponent(env.squareLocationId)}`,
          {
            headers: {
              'Square-Version': '2026-11-18',
              Authorization: `Bearer ${env.squareAccessToken}`,
              Accept: 'application/json',
            },
          }
        );
        const sqJson = (await sqRes.json()) as {
          location?: { name?: string; status?: string };
          errors?: Array<{ detail?: string }>;
        };
        const hasVaultAppId = Boolean(env.squareApplicationId);
        const hasWebhookSig = Boolean(env.squareWebhookSignatureKey);

        checks.push({
          id: 'square_billing',
          name: 'Square Billing & Card-on-File Vault',
          status: !sqRes.ok ? 'fail' : hasVaultAppId && hasWebhookSig ? 'pass' : 'warn',
          latencyMs: Date.now() - tSq,
          summary: !sqRes.ok
            ? `Square API HTTP ${sqRes.status}`
            : `Location "${sqJson.location?.name || env.squareLocationId}" (${env.squareEnv.toUpperCase()})`,
          detail: !sqRes.ok
            ? sqJson.errors?.[0]?.detail || 'Verify SQUARE_ACCESS_TOKEN and SQUARE_ENVIRONMENT.'
            : `Card Vault App ID: ${hasVaultAppId ? 'Configured' : 'MISSING (add SQUARE_APPLICATION_ID)'} • Webhook Signature Key: ${hasWebhookSig ? 'Configured' : 'MISSING'}`,
        });
      } catch (sqErr: unknown) {
        checks.push({
          id: 'square_billing',
          name: 'Square Billing & Card-on-File Vault',
          status: 'fail',
          latencyMs: Date.now() - tSq,
          summary: 'Network failure reaching Square API',
          detail: sqErr instanceof Error ? sqErr.message : 'Square connection error',
        });
      }
    }

    // 5. RESEND TRANSACTIONAL EMAIL CHECK
    checks.push({
      id: 'resend_email',
      name: 'Resend Transactional Email & Alerts',
      status: env.resendApiKey ? 'pass' : 'warn',
      latencyMs: 1,
      summary: env.resendApiKey
        ? `Configured • Sender: ${env.resendFromEmail}`
        : 'RESEND_API_KEY not saved in Cloudflare yet',
      detail: env.resendApiKey
        ? `Admin alerts route to ${env.adminAlertEmail}. Use "Send Test Alert Email" to verify live inbox delivery.`
        : 'Add RESEND_API_KEY and RESEND_FROM_EMAIL in Cloudflare Variables & Secrets before launch.',
    });

    // 5B. JOB BOARD SYNDICATION APIS & SEARCH ENGINE INDEXING
    const activeFeedKeys = [
      env.joobleApiKey ? 'Jooble' : '',
      env.adzunaAppId && env.adzunaAppKey ? 'Adzuna' : '',
      env.usajobsApiKey ? 'USAJOBS' : '',
      env.careerjetApiKey ? 'Careerjet' : '',
      env.jsearchApiKey ? 'JSearch' : '',
      env.talentComFeedUrl || env.partnerFeedUrls ? 'PartnerFeeds' : '',
    ].filter(Boolean);
    const googleIdxReady = hasGoogleIndexingCredentials(env);
    const indexNowReady = Boolean(env.indexNowApiKey);
    checks.push({
      id: 'syndication_apis',
      name: 'Job Board APIs, Direct ATS & Search Indexing',
      status: 'pass',
      latencyMs: 1,
      summary: `Built-In: Muse/Remotive/Greenhouse/Ashby • API Keys: ${activeFeedKeys.length > 0 ? activeFeedKeys.join(', ') : 'Optional'}`,
      detail: `Google Indexing API: ${googleIdxReady ? 'Connected' : 'Optional'} • IndexNow: ${indexNowReady ? 'Connected' : 'Optional'} • Outbound XML: /api/feeds/jobs.xml`,
    });

    // 6. AUTOMATION, MATCHING & SMS INTEGRATIONS
    const hasSync = Boolean(env.syncSecret);
    const hasSearch = Boolean(env.serperApiKey || env.exaApiKey);
    const hasTwilio = Boolean(env.twilioAccountSid && env.twilioAuthToken && env.twilioPhoneNumber);
    checks.push({
      id: 'automation_connectors',
      name: 'Cron Sync, External Matching & SMS Connectors',
      status: hasSync ? 'pass' : 'warn',
      latencyMs: 1,
      summary: `SYNC_SECRET: ${hasSync ? 'Active' : 'Missing'} • Web Matching: ${hasSearch ? 'Enabled' : 'Internal Pool Only'} • SMS: ${hasTwilio ? 'Enabled' : 'Standby'}`,
      detail: `Serper: ${env.serperApiKey ? 'Ready' : 'Off'} • Exa: ${env.exaApiKey ? 'Ready' : 'Off'} • Twilio 10DLC: ${hasTwilio ? 'Ready' : 'Optional / Standby'}`,
    });

    // 7. DOMAIN & LAUNCH READINESS CHECK
    const onWorkersDev = env.siteUrl.includes('.workers.dev');
    checks.push({
      id: 'launch_domain',
      name: 'Production Domain & Launch Readiness',
      status: !onWorkersDev && env.squareApplicationId && env.resendApiKey ? 'pass' : 'warn',
      latencyMs: 1,
      summary: onWorkersDev
        ? `Staging URL active (${env.siteUrl})`
        : `Custom production domain active (${env.siteUrl})`,
      detail: onWorkersDev
        ? 'Before public launch: connect custom domain on Cloudflare + Resend, update NEXT_PUBLIC_SITE_URL, and run 1 live Card-on-File + Enterprise quote test.'
        : 'Custom domain configured. Verify Square Webhook and Supabase Auth redirect URLs match.',
    });

    // Recent audit logs
    let auditLogs: Array<Record<string, unknown>> = [];
    const { data: logsData } = await db
      .from('admin_audit_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(20);
    if (logsData) {
      auditLogs = logsData as Array<Record<string, unknown>>;
    }

    return NextResponse.json({
      ok: true,
      checkedAt: new Date().toISOString(),
      checks,
      metrics: {
        profiles: profCount.count ?? 0,
        jobs: jobsCount.count ?? 0,
        applications: appsCount.count ?? 0,
        orders: ordersCount.count ?? 0,
        prospects: prospectsCount.count ?? 0,
        trainingExamples: v3ExamplesCheck.count ?? 0,
      },
      auditLogs,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Diagnostics failed.' },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const ctx = await getSessionAdminContext(new URL(req.url).origin);
    if (!ctx.isAuthenticated || !ctx.isOwner) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const body = (await req.json().catch(() => ({}))) as {
      action?: 'send_test_email' | 'send_test_enterprise_quote';
      recipient?: string;
    };

    const targetRecipient = (body.recipient || ctx.env.adminAlertEmail || ctx.email).trim();

    if (body.action === 'send_test_enterprise_quote') {
      const res = await sendTransactionalEmail(ctx.env, {
        to: targetRecipient,
        subject: '[LAUNCH TEST] Enterprise Plan Request: Tri-State Operations Group',
        html: buildEnterpriseOwnerAlertEmail({
          companyName: 'Tri-State Operations Group (Launch Verification)',
          contactName: 'Launch Readiness Diagnostic',
          workEmail: targetRecipient,
          phone: '(732) 555-0199',
          targetSlots: '16–30 Active Slots',
          notes: 'Automated pre-launch verification from TalentStack Admin Command Center.',
        }),
      });

      if (!res.ok) {
        return NextResponse.json({ ok: false, error: res.error }, { status: 502 });
      }

      await recordAdminAudit(ctx.adminDb, {
        adminId: ctx.userId,
        adminEmail: ctx.email,
        action: 'test_enterprise_quote_alert',
        targetInfo: targetRecipient,
      });

      return NextResponse.json({ ok: true, id: res.id, recipient: targetRecipient });
    }

    const res = await sendTransactionalEmail(ctx.env, {
      to: targetRecipient,
      subject: 'TalentStack Diagnostics: Outbound Email Verified',
      html: `<!DOCTYPE html>
<html>
<body style="margin:0;padding:24px;background:#060b19;color:#f8fafc;font-family:system-ui,sans-serif;">
  <div style="max-width:540px;margin:0 auto;padding:24px;background:#0c142c;border:1px solid rgba(96,165,250,0.35);border-radius:16px;">
    <h2 style="margin:0 0 10px;color:#ffffff;">Resend Delivery Verified</h2>
    <p style="font-size:14px;color:#e2e8f0;line-height:1.6;">
      Your TalentStack Cloudflare Worker delivered this diagnostic email cleanly from <strong>${ctx.env.resendFromEmail}</strong>.
    </p>
  </div>
</body>
</html>`,
    });

    if (!res.ok) {
      return NextResponse.json({ ok: false, error: res.error }, { status: 502 });
    }

    await recordAdminAudit(ctx.adminDb, {
      adminId: ctx.userId,
      adminEmail: ctx.email,
      action: 'send_diagnostic_test_email',
      targetInfo: targetRecipient,
    });

    return NextResponse.json({ ok: true, id: res.id, recipient: targetRecipient });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Test email failed.' },
      { status: 500 }
    );
  }
}
