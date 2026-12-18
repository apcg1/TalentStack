import { NextResponse } from 'next/server';
import { getSessionAdminContext, recordAdminAudit } from '@/lib/security/admin';
import {
  getGoogleIndexingMetadata,
  getGoogleIndexingServiceEmail,
  hasGoogleIndexingCredentials,
  notifyGoogleIndexing,
  notifyIndexNow,
  type IndexingNotificationType,
} from '@/lib/seo/indexing';

export const dynamic = 'force-dynamic';

function resolveTargetJobUrl(siteUrl: string, rawInput: string): string {
  const trimmed = rawInput.trim();
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  const cleanId = trimmed.replace(/^\/+/, '').replace(/^jobs\//i, '');
  return `${siteUrl}/jobs/${cleanId}`;
}

export async function POST(req: Request) {
  try {
    const origin = new URL(req.url).origin;
    const ctx = await getSessionAdminContext(origin);
    if (!ctx.isAuthenticated) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (!ctx.isOwner || !ctx.adminDb) {
      return NextResponse.json(
        { error: 'Forbidden: Only the sole platform owner may trigger search indexing.' },
        { status: 403 }
      );
    }

    const body = (await req.json().catch(() => ({}))) as {
      action?: 'push_open_jobs' | 'push_single_job' | 'inspect_metadata';
      jobIdOrUrl?: string;
      jobId?: string;
      notificationType?: IndexingNotificationType;
    };

    const hasGoogle = hasGoogleIndexingCredentials(ctx.env);
    const hasIndexNow = Boolean(ctx.env.indexNowApiKey);
    const serviceEmail = getGoogleIndexingServiceEmail(ctx.env);

    // 1. INSPECT GOOGLE INDEXING METADATA FOR A SINGLE JOB URL
    if (body.action === 'inspect_metadata') {
      const targetRaw = (body.jobIdOrUrl || body.jobId || '').trim();
      if (!targetRaw) {
        return NextResponse.json(
          { error: 'Enter a direct job ID or /jobs/[id] URL to inspect.' },
          { status: 400 }
        );
      }
      if (!hasGoogle) {
        return NextResponse.json(
          {
            error:
              'Add GOOGLE_SERVICE_ACCOUNT_JSON in Cloudflare Variables & Secrets to query Google Indexing metadata.',
          },
          { status: 400 }
        );
      }

      const targetUrl = resolveTargetJobUrl(ctx.env.siteUrl, targetRaw);
      const meta = await getGoogleIndexingMetadata(ctx.env, targetUrl);
      return NextResponse.json({
        ok: meta.ok,
        serviceEmail,
        url: targetUrl,
        metadata: meta,
        error: meta.error,
      });
    }

    if (!hasGoogle && !hasIndexNow) {
      return NextResponse.json(
        {
          error:
            'Add GOOGLE_SERVICE_ACCOUNT_JSON (or GOOGLE_INDEXING_CLIENT_EMAIL + GOOGLE_INDEXING_PRIVATE_KEY) and/or INDEXNOW_API_KEY in Cloudflare Variables & Secrets first.',
        },
        { status: 400 }
      );
    }

    // 2. PUSH SINGLE JOB URL (URL_UPDATED OR URL_DELETED)
    const singleTarget = (body.jobIdOrUrl || body.jobId || '').trim();
    if (body.action === 'push_single_job' && singleTarget) {
      const targetUrl = resolveTargetJobUrl(ctx.env.siteUrl, singleTarget);
      const nType = body.notificationType || 'URL_UPDATED';
      const [gRes, iRes] = await Promise.all([
        notifyGoogleIndexing(ctx.env, targetUrl, nType),
        notifyIndexNow(ctx.env, [targetUrl]),
      ]);

      await recordAdminAudit(ctx.adminDb, {
        adminId: ctx.userId,
        adminEmail: ctx.email,
        action: 'push_single_job_indexing',
        targetInfo: `${nType} → ${targetUrl}`,
        metadata: { google: gRes, indexNow: iRes },
      });

      return NextResponse.json({
        ok: true,
        serviceEmail,
        url: targetUrl,
        notificationType: nType,
        google: gRes,
        indexNow: iRes,
      });
    }

    // 3. BULK PUSH OPEN DIRECT US EMPLOYER JOBS (Excludes external redirects & flagged/removed jobs)
    const { data: openJobs, error: jobsErr } = await ctx.adminDb
      .from('jobs')
      .select('*')
      .eq('status', 'open')
      .eq('is_external', false)
      .order('created_at', { ascending: false })
      .limit(35);

    if (jobsErr) {
      return NextResponse.json({ error: jobsErr.message }, { status: 500 });
    }

    const eligibleUrls = ((openJobs || []) as Array<Record<string, unknown>>)
      .filter((j) => !Boolean(j.removed_by_admin) && !Boolean(j.is_flagged))
      .map((j) => `${ctx.env.siteUrl}/jobs/${String(j.id)}`);

    let googleSuccessCount = 0;
    let googleLastError = '';

    if (hasGoogle) {
      for (const u of eligibleUrls.slice(0, 25)) {
        const res = await notifyGoogleIndexing(ctx.env, u, 'URL_UPDATED');
        if (res.ok) {
          googleSuccessCount++;
        } else if (res.error) {
          googleLastError = res.error;
        }
      }
    }

    const indexNowRes = hasIndexNow
      ? await notifyIndexNow(ctx.env, eligibleUrls)
      : { ok: false, skipped: true };

    await recordAdminAudit(ctx.adminDb, {
      adminId: ctx.userId,
      adminEmail: ctx.email,
      action: 'bulk_push_search_indexing',
      targetInfo: `${eligibleUrls.length} direct job URL(s)`,
      metadata: {
        googleSuccessCount,
        googleLastError: googleLastError || null,
        indexNowOk: indexNowRes.ok,
      },
    });

    return NextResponse.json({
      ok: true,
      serviceEmail,
      eligibleDirectJobs: eligibleUrls.length,
      googlePushed: googleSuccessCount,
      googleSkipped: !hasGoogle,
      googleError: googleLastError || null,
      indexNowPushed: indexNowRes.ok ? eligibleUrls.length : 0,
      indexNowSkipped: !hasIndexNow,
      indexNowError: 'error' in indexNowRes ? indexNowRes.error || null : null,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Search indexing push failed.' },
      { status: 500 }
    );
  }
}
