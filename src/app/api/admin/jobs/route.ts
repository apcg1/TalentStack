import { NextResponse } from 'next/server';
import { getSessionAdminContext, recordAdminAudit } from '@/lib/security/admin';
import { isStrictUsLocation } from '@/lib/jobs/usa';
import { sendTransactionalEmail } from '@/lib/email/resend';
import { notifySearchEnginesForJob } from '@/lib/seo/indexing';

export const dynamic = 'force-dynamic';

export interface AdminModeratedJob {
  id: string;
  title: string;
  companyName: string;
  employerId: string | null;
  employerEmail: string | null;
  location: string;
  salaryRange: string | null;
  status: string;
  isExternal: boolean;
  externalSource: string | null;
  externalApplyUrl: string | null;
  isUsValid: boolean;
  isFlagged: boolean;
  flagReason: string | null;
  warningCount: number;
  lastWarningReason: string | null;
  moderationStatus: string;
  removedByAdmin: boolean;
  removalReason: string | null;
  createdAt: string;
}

export async function GET(req: Request) {
  try {
    const ctx = await getSessionAdminContext(new URL(req.url).origin);
    if (!ctx.isAuthenticated) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (!ctx.isOwner || !ctx.adminDb) {
      return NextResponse.json(
        { error: 'Forbidden: Only the sole platform owner may access posting moderation.' },
        { status: 403 }
      );
    }

    const [{ data: rawJobs, error: jobsErr }, authUsersRes] = await Promise.all([
      ctx.adminDb.from('jobs').select('*').order('created_at', { ascending: false }).limit(300),
      ctx.adminDb.auth.admin.listUsers({ page: 1, perPage: 250 }),
    ]);

    if (jobsErr) {
      return NextResponse.json({ error: jobsErr.message }, { status: 500 });
    }

    const emailById = new Map<string, string>();
    for (const u of authUsersRes.data?.users || []) {
      if (u.id && u.email) emailById.set(u.id, u.email);
    }

    const jobs: AdminModeratedJob[] = ((rawJobs || []) as Array<Record<string, unknown>>).map(
      (r) => {
        const loc = String(r.location || '');
        const sal = r.salary_range ? String(r.salary_range) : null;
        const empId = r.employer_id ? String(r.employer_id) : null;
        return {
          id: String(r.id || ''),
          title: String(r.title || 'Untitled Role'),
          companyName: String(r.company_name || 'Hiring Partner'),
          employerId: empId,
          employerEmail: empId ? emailById.get(empId) || null : null,
          location: loc,
          salaryRange: sal,
          status: String(r.status || 'open'),
          isExternal: Boolean(r.is_external),
          externalSource: r.external_source ? String(r.external_source) : null,
          externalApplyUrl:
            typeof r.external_apply_url === 'string'
              ? r.external_apply_url
              : typeof r.external_url === 'string'
                ? r.external_url
                : null,
          isUsValid: isStrictUsLocation(loc, sal),
          isFlagged: Boolean(r.is_flagged),
          flagReason: r.flag_reason ? String(r.flag_reason) : null,
          warningCount: Number(r.warning_count ?? 0),
          lastWarningReason: r.last_warning_reason ? String(r.last_warning_reason) : null,
          moderationStatus: String(r.moderation_status || 'active'),
          removedByAdmin: Boolean(r.removed_by_admin),
          removalReason: r.removal_reason ? String(r.removal_reason) : null,
          createdAt: String(r.created_at || new Date().toISOString()),
        };
      }
    );

    return NextResponse.json({
      ok: true,
      jobs,
      counts: {
        total: jobs.length,
        directOpen: jobs.filter((j) => !j.isExternal && j.status === 'open' && !j.removedByAdmin)
          .length,
        externalOpen: jobs.filter((j) => j.isExternal && j.status === 'open').length,
        flagged: jobs.filter((j) => j.isFlagged).length,
        warned: jobs.filter((j) => j.warningCount > 0).length,
        removed: jobs.filter((j) => j.removedByAdmin).length,
        nonUs: jobs.filter((j) => !j.isUsValid).length,
      },
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed loading moderated postings.' },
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
    if (!ctx.isOwner || !ctx.adminDb) {
      return NextResponse.json(
        { error: 'Forbidden: Only the sole platform owner may flag, warn, or remove postings.' },
        { status: 403 }
      );
    }

    const body = (await req.json()) as {
      action?:
        | 'flag_job'
        | 'unflag_job'
        | 'warn_job'
        | 'remove_job'
        | 'restore_job'
        | 'delete_job'
        | 'purge_non_us_external';
      jobId?: string;
      reason?: string;
    };

    const db = ctx.adminDb;

    if (body.action === 'purge_non_us_external') {
      const { data: extRows, error: extErr } = await db
        .from('jobs')
        .select('id, location, salary_range, is_external')
        .limit(1000);

      if (extErr) return NextResponse.json({ error: extErr.message }, { status: 500 });

      const nonUsIds = (extRows || [])
        .filter((r) => Boolean(r.is_external) && !isStrictUsLocation(r.location, r.salary_range))
        .map((r) => String(r.id));

      if (nonUsIds.length > 0) {
        const { error: delErr } = await db.from('jobs').delete().in('id', nonUsIds);
        if (delErr) return NextResponse.json({ error: delErr.message }, { status: 500 });
      }

      await recordAdminAudit(db, {
        adminId: ctx.userId,
        adminEmail: ctx.email,
        action: 'purge_non_us_jobs',
        targetInfo: `${nonUsIds.length} non-US external jobs deleted`,
      });

      return NextResponse.json({ ok: true, purged: nonUsIds.length });
    }

    const jobId = (body.jobId || '').trim();
    if (!jobId) return NextResponse.json({ error: 'Missing jobId.' }, { status: 400 });

    const { data: targetJob, error: lookupErr } = await db
      .from('jobs')
      .select('*')
      .eq('id', jobId)
      .maybeSingle();

    if (lookupErr || !targetJob) {
      return NextResponse.json({ error: 'Job posting not found.' }, { status: 404 });
    }

    const reason = (body.reason || '').trim() || 'Flagged for owner compliance review.';
    const jobRec = targetJob as Record<string, unknown>;
    const jobTitle = String(jobRec.title || 'Job Posting');
    const companyName = String(jobRec.company_name || 'Employer');
    const employerId = jobRec.employer_id ? String(jobRec.employer_id) : null;

    if (body.action === 'flag_job' || body.action === 'unflag_job') {
      const flagging = body.action === 'flag_job';
      const { error: flagErr } = await db
        .from('jobs')
        .update({
          is_flagged: flagging,
          flag_reason: flagging ? reason : null,
          flagged_at: flagging ? new Date().toISOString() : null,
          moderation_status: flagging
            ? 'flagged'
            : Boolean(jobRec.removed_by_admin)
              ? 'removed'
              : 'active',
        })
        .eq('id', jobId);

      if (flagErr) {
        return NextResponse.json(
          {
            error: flagErr.message.includes('is_flagged')
              ? 'Run supabase/migration_v5_usa_and_owner_moderation.sql in Supabase SQL Editor first.'
              : flagErr.message,
          },
          { status: 400 }
        );
      }

      await recordAdminAudit(db, {
        adminId: ctx.userId,
        adminEmail: ctx.email,
        action: flagging ? 'flag_posting' : 'unflag_posting',
        targetInfo: `${jobTitle} (${companyName})`,
      });

      return NextResponse.json({ ok: true });
    }

    if (body.action === 'warn_job') {
      const nextWarnCount = Number(jobRec.warning_count ?? 0) + 1;
      const nowIso = new Date().toISOString();

      const { error: warnErr } = await db
        .from('jobs')
        .update({
          is_flagged: true,
          flag_reason: reason,
          flagged_at: nowIso,
          warning_count: nextWarnCount,
          last_warning_reason: reason,
          last_warned_at: nowIso,
          moderation_status: 'warned',
        })
        .eq('id', jobId);

      if (warnErr) {
        return NextResponse.json(
          {
            error: warnErr.message.includes('warning_count')
              ? 'Run supabase/migration_v5_usa_and_owner_moderation.sql in Supabase SQL Editor first.'
              : warnErr.message,
          },
          { status: 400 }
        );
      }

      let emailedEmployer = false;
      if (employerId) {
        const [{ data: empProf }, authUserRes] = await Promise.all([
          db.from('profiles').select('billing_email, warning_count').eq('id', employerId).maybeSingle(),
          db.auth.admin.getUserById(employerId),
        ]);

        const nextAcctWarns = Number(empProf?.warning_count ?? 0) + 1;
        await db
          .from('profiles')
          .update({
            warning_count: nextAcctWarns,
            last_warning_reason: `Listing "${jobTitle}": ${reason}`,
            last_warned_at: nowIso,
          })
          .eq('id', employerId);

        const recipient = empProf?.billing_email || authUserRes.data.user?.email || '';
        if (recipient && ctx.env.resendApiKey) {
          const mailRes = await sendTransactionalEmail(ctx.env, {
            to: recipient,
            subject: `[Action Needed] Compliance Notice for Listing: ${jobTitle}`,
            html: `<div style="padding:24px;background:#0c142c;color:#f8fafc;font-family:system-ui,sans-serif;border-radius:14px;">
              <h2 style="margin:0 0 10px;color:#ffffff;">Listing Policy Warning (#${nextWarnCount})</h2>
              <p style="font-size:14px;color:#e2e8f0;">Please review your listing <strong>${jobTitle}</strong> (${companyName}):</p>
              <div style="padding:12px 16px;margin:14px 0;background:#060b19;border-left:3px solid #38bdf8;color:#fef3c7;">${reason}</div>
              <p style="font-size:12px;color:#cbd5e1;">Update the role details in your Employer Workspace promptly to keep your posting active.</p>
            </div>`,
          });
          emailedEmployer = mailRes.ok;
        }
      }

      await recordAdminAudit(db, {
        adminId: ctx.userId,
        adminEmail: ctx.email,
        action: 'warn_job_posting',
        targetInfo: `${jobTitle} (${companyName})`,
        metadata: { reason, emailedEmployer },
      });

      return NextResponse.json({ ok: true, emailedEmployer });
    }

    if (body.action === 'remove_job') {
      const nowIso = new Date().toISOString();
      const { error: remErr } = await db
        .from('jobs')
        .update({
          status: 'closed',
          removed_by_admin: true,
          removal_reason: reason,
          removed_at: nowIso,
          moderation_status: 'removed',
        })
        .eq('id', jobId);

      if (remErr && remErr.message.includes('removed_by_admin')) {
        await db.from('jobs').update({ status: 'closed' }).eq('id', jobId);
      } else if (remErr) {
        return NextResponse.json({ error: remErr.message }, { status: 500 });
      }

      if (employerId && ctx.env.resendApiKey) {
        const [{ data: empProf }, authUserRes] = await Promise.all([
          db.from('profiles').select('billing_email').eq('id', employerId).maybeSingle(),
          db.auth.admin.getUserById(employerId),
        ]);
        const recipient = empProf?.billing_email || authUserRes.data.user?.email || '';
        if (recipient) {
          await sendTransactionalEmail(ctx.env, {
            to: recipient,
            subject: `Listing Unpublished by Moderation: ${jobTitle}`,
            html: `<div style="padding:24px;background:#0c142c;color:#f8fafc;font-family:system-ui,sans-serif;border-radius:14px;">
              <h2 style="margin:0 0 10px;color:#ffffff;">Listing Unpublished</h2>
              <p style="font-size:14px;color:#e2e8f0;">Your listing <strong>${jobTitle}</strong> (${companyName}) was unpublished by platform moderation:</p>
              <div style="padding:12px 16px;margin:14px 0;background:#060b19;border-left:3px solid #f87171;color:#fecaca;">${reason}</div>
            </div>`,
          });
        }
      }

      if (!Boolean(jobRec.is_external)) {
        notifySearchEnginesForJob(ctx.env, jobId, 'URL_DELETED').catch(() => {});
      }

      await recordAdminAudit(db, {
        adminId: ctx.userId,
        adminEmail: ctx.email,
        action: 'remove_job_posting',
        targetInfo: `${jobTitle} (${companyName})`,
      });

      return NextResponse.json({ ok: true });
    }

    if (body.action === 'restore_job') {
      const { error: restErr } = await db
        .from('jobs')
        .update({
          status: 'open',
          is_flagged: false,
          flag_reason: null,
          removed_by_admin: false,
          removal_reason: null,
          moderation_status: 'active',
        })
        .eq('id', jobId);

      if (restErr) {
        await db.from('jobs').update({ status: 'open' }).eq('id', jobId);
      }

      if (!Boolean(jobRec.is_external)) {
        notifySearchEnginesForJob(ctx.env, jobId, 'URL_UPDATED').catch(() => {});
      }

      await recordAdminAudit(db, {
        adminId: ctx.userId,
        adminEmail: ctx.email,
        action: 'restore_job_posting',
        targetInfo: `${jobTitle} (${companyName})`,
      });

      return NextResponse.json({ ok: true });
    }

    if (body.action === 'delete_job') {
      const { error: delErr } = await db.from('jobs').delete().eq('id', jobId);
      if (delErr) return NextResponse.json({ error: delErr.message }, { status: 500 });

      if (!Boolean(jobRec.is_external)) {
        notifySearchEnginesForJob(ctx.env, jobId, 'URL_DELETED').catch(() => {});
      }

      await recordAdminAudit(db, {
        adminId: ctx.userId,
        adminEmail: ctx.email,
        action: 'delete_job_posting',
        targetInfo: `${jobTitle} (${companyName})`,
      });

      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: 'Unknown moderation action.' }, { status: 400 });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Moderation failed.' },
      { status: 500 }
    );
  }
}
