import { NextResponse } from 'next/server';
import { getSessionAdminContext, recordAdminAudit } from '@/lib/security/admin';
import {
  hasGoogleIndexingCredentials,
  notifyGoogleIndexing,
  notifyIndexNow,
  type IndexingNotificationType,
} from '@/lib/seo/indexing';

export const dynamic = 'force-dynamic';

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
      action?: 'push_open_jobs' | 'push_single_job';
      jobId?: string;
      notificationType?: IndexingNotificationType;
    };

    const hasGoogle = hasGoogleIndexingCredentials(ctx.env);
    const hasIndexNow = Boolean(ctx.env.indexNowApiKey);

    if (!hasGoogle && !hasIndexNow) {
      return NextResponse.json(
        {
          error:
            'Add GOOGLE_SERVICE_ACCOUNT_JSON (or GOOGLE_INDEXING_CLIENT_EMAIL + GOOGLE_INDEXING_PRIVATE_KEY) and/or INDEXNOW_API_KEY in Cloudflare Variables & Secrets first.',
        },
        { status: 400 }
      );
    }

    if (body.action === 'push_single_job' && body.jobId) {
      const targetUrl = `${ctx.env.siteUrl}/jobs/${body.jobId.trim()}`;
      const nType = body.notificationType || 'URL_UPDATED';
      const [gRes, iRes] = await Promise.all([
        notifyGoogleIndexing(ctx.env, targetUrl, nType),
        notifyIndexNow(ctx.env, [targetUrl]),
      ]);

      await recordAdminAudit(ctx.adminDb, {
        adminId: ctx.userId,
        adminEmail: ctx.email,
        action: 'push_single_job_indexing',
        targetInfo: targetUrl,
        metadata: { google: gRes, indexNow: iRes },
      });

      return NextResponse.json({
        ok: true,
        url: targetUrl,
        google: gRes,
        indexNow: iRes,
      });
    }

    // Default: Bulk push up to 35 open, unflagged, unremoved direct employer US jobs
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
