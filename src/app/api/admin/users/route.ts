import { NextResponse } from 'next/server';
import { getSessionAdminContext, recordAdminAudit } from '@/lib/security/admin';
import { sendTransactionalEmail } from '@/lib/email/resend';

export const dynamic = 'force-dynamic';

export interface AdminUserRecord {
  id: string;
  email: string;
  fullName: string;
  role: 'admin' | 'employer' | 'candidate';
  isAdmin: boolean;
  emailConfirmed: boolean;
  isBanned: boolean;
  warningCount: number;
  lastWarningReason: string | null;
  createdAt: string;
  lastSignInAt: string | null;
  subscriptionTier: string;
  subscriptionStatus: string;
  activeJobSlots: number;
  jobCredits: number;
  monthlyHuntQuota: number;
  huntsUsedThisPeriod: number;
  currentPeriodEnd: string | null;
  autoRenew: boolean;
  billingCompany: string;
  companyName: string | null;
  companySlug: string | null;
  openJobsCount: number;
}

export async function GET(req: Request) {
  try {
    const ctx = await getSessionAdminContext(new URL(req.url).origin);
    if (!ctx.isAuthenticated) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (!ctx.isOwner || !ctx.adminDb) {
      return NextResponse.json({ error: 'Forbidden: Super-Admin access required.' }, { status: 403 });
    }

    const [authListRes, profilesRes, companiesRes, openJobsRes] = await Promise.all([
      ctx.adminDb.auth.admin.listUsers({ page: 1, perPage: 250 }),
      ctx.adminDb.from('profiles').select('*'),
      ctx.adminDb.from('companies').select('owner_id, name, slug'),
      ctx.adminDb
        .from('jobs')
        .select('employer_id')
        .eq('is_external', false)
        .eq('status', 'open'),
    ]);

    if (authListRes.error) {
      return NextResponse.json({ error: authListRes.error.message }, { status: 500 });
    }

    const profileMap = new Map<string, Record<string, unknown>>();
    for (const p of (profilesRes.data || []) as Array<Record<string, unknown>>) {
      if (p.id) profileMap.set(String(p.id), p);
    }

    const companyMap = new Map<string, { name: string; slug: string }>();
    for (const c of companiesRes.data || []) {
      if (c.owner_id) {
        companyMap.set(String(c.owner_id), {
          name: String(c.name || ''),
          slug: String(c.slug || ''),
        });
      }
    }

    const openJobsCountMap = new Map<string, number>();
    for (const j of openJobsRes.data || []) {
      if (j.employer_id) {
        const key = String(j.employer_id);
        openJobsCountMap.set(key, (openJobsCountMap.get(key) || 0) + 1);
      }
    }

    const users: AdminUserRecord[] = (authListRes.data.users || []).map((u) => {
      const prof = profileMap.get(u.id) || {};
      const comp = companyMap.get(u.id);
      const emailLower = (u.email || '').toLowerCase();
      const rawRole = String(prof.role || u.user_metadata?.role || 'candidate');
      const isAdmin = Boolean(u.email_confirmed_at) && emailLower === ctx.env.ownerEmail;

      const resolvedRole: 'admin' | 'employer' | 'candidate' = isAdmin
        ? 'admin'
        : rawRole === 'employer'
          ? 'employer'
          : 'candidate';

      const bannedUntil = u.banned_until ? new Date(u.banned_until).getTime() : 0;
      const isBanned = bannedUntil > Date.now();

      const metaName =
        typeof u.user_metadata?.full_name === 'string' ? u.user_metadata.full_name : '';

      return {
        id: u.id,
        email: u.email || '',
        fullName: String(prof.full_name || metaName || ''),
        role: resolvedRole,
        isAdmin,
        emailConfirmed: Boolean(u.email_confirmed_at),
        isBanned,
        warningCount: Number(prof.warning_count ?? 0),
        lastWarningReason: prof.last_warning_reason ? String(prof.last_warning_reason) : null,
        createdAt: u.created_at,
        lastSignInAt: u.last_sign_in_at || null,
        subscriptionTier: String(prof.subscription_tier || 'none'),
        subscriptionStatus: String(prof.subscription_status || 'inactive'),
        activeJobSlots: Number(prof.active_job_slots ?? 0),
        jobCredits: Number(prof.job_credits ?? 0),
        monthlyHuntQuota: Number(prof.monthly_hunt_quota ?? 0),
        huntsUsedThisPeriod: Number(prof.hunts_used_this_period ?? 0),
        currentPeriodEnd: prof.current_period_end ? String(prof.current_period_end) : null,
        autoRenew: prof.auto_renew !== false,
        billingCompany: String(prof.billing_company || ''),
        companyName: comp?.name || null,
        companySlug: comp?.slug || null,
        openJobsCount: openJobsCountMap.get(u.id) || 0,
      };
    });

    users.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    return NextResponse.json({
      ok: true,
      currentAdminId: ctx.userId,
      v3SchemaReady: ctx.v3SchemaReady,
      users,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load users.' },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const origin = new URL(req.url).origin;
    const ctx = await getSessionAdminContext(origin);
    if (!ctx.isAuthenticated) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (!ctx.isOwner || !ctx.adminDb) {
      return NextResponse.json({ error: 'Forbidden: Super-Admin access required.' }, { status: 403 });
    }

    const body = (await req.json()) as {
      action?:
        | 'create_user'
        | 'update_user'
        | 'warn_user'
        | 'set_password'
        | 'send_reset_link'
        | 'toggle_ban'
        | 'delete_user';
      targetUserId?: string;
      email?: string;
      password?: string;
      fullName?: string;
      role?: 'admin' | 'employer' | 'candidate';
      isAdmin?: boolean;
      subscriptionTier?: string;
      subscriptionStatus?: string;
      activeJobSlots?: number;
      jobCredits?: number;
      monthlyHuntQuota?: number;
      autoRenew?: boolean;
      billingCompany?: string;
      extendThirtyDays?: boolean;
      ban?: boolean;
      warningReason?: string;
    };

    const db = ctx.adminDb;

    // 1. CREATE USER / ADMIN
    if (body.action === 'create_user') {
      const email = (body.email || '').trim().toLowerCase();
      const password = body.password || '';
      const isOwnerTarget = email === ctx.env.ownerEmail;
      const role = body.role === 'admin' && !isOwnerTarget ? 'employer' : (body.role || 'employer');
      const isAdmin = isOwnerTarget;
      const fullName = (body.fullName || '').trim();

      if (!email.includes('@') || password.length < 8) {
        return NextResponse.json(
          { error: 'Valid email and password (8+ characters) are required.' },
          { status: 400 }
        );
      }

      const { data: created, error: createErr } = await db.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: {
          full_name: fullName,
          role,
        },
      });

      if (createErr || !created.user) {
        return NextResponse.json(
          { error: createErr?.message || 'Unable to create user.' },
          { status: 500 }
        );
      }

      const slots = Math.max(0, Number(body.activeJobSlots ?? (isAdmin ? 99 : 0)));
      const periodEnd =
        slots > 0 ? new Date(Date.now() + 30 * 86_400_000).toISOString() : null;

      const patchV3: Record<string, unknown> = {
        id: created.user.id,
        role,
        is_admin: isAdmin,
        full_name: fullName || null,
        subscription_tier: body.subscriptionTier || (isAdmin ? 'enterprise' : slots > 0 ? 'single_post' : 'none'),
        subscription_status: slots > 0 ? 'active' : 'inactive',
        active_job_slots: slots,
        monthly_hunt_quota: slots > 0 ? Math.max(50, slots * 50) : 0,
        current_period_end: periodEnd,
      };

      const { error: profErr } = await db.from('profiles').upsert(patchV3, { onConflict: 'id' });
      if (profErr) {
        delete patchV3.is_admin;
        delete patchV3.full_name;
        await db.from('profiles').upsert(patchV3, { onConflict: 'id' });
      }

      await recordAdminAudit(db, {
        adminId: ctx.userId,
        adminEmail: ctx.email,
        action: 'create_user',
        targetInfo: email,
        metadata: { role, isAdmin, slots },
      });

      return NextResponse.json({ ok: true, userId: created.user.id });
    }

    const targetId = (body.targetUserId || '').trim();
    if (!targetId) {
      return NextResponse.json({ error: 'Missing targetUserId.' }, { status: 400 });
    }

    // 2. UPDATE USER SETTINGS, ROLE & SUBSCRIPTION SLOTS
    if (body.action === 'update_user') {
      const targetEmailLower = (body.email || '').trim().toLowerCase();
      const isOwnerTarget = targetId === ctx.userId || targetEmailLower === ctx.env.ownerEmail;
      if (!isOwnerTarget && (body.role === 'admin' || body.isAdmin)) {
        return NextResponse.json(
          { error: `Sole-Owner Lock: Admin access is reserved exclusively for ${ctx.env.ownerEmail}.` },
          { status: 403 }
        );
      }
      const nextRole = isOwnerTarget ? 'admin' : body.role === 'employer' ? 'employer' : 'candidate';
      const nextIsAdmin = isOwnerTarget;

      if (targetId === ctx.userId && !nextIsAdmin) {
        return NextResponse.json(
          { error: 'Safety Lock: You cannot revoke Super-Admin privileges from your own active login.' },
          { status: 400 }
        );
      }

      const profilePatch: Record<string, unknown> = {
        id: targetId,
        role: nextRole,
        is_admin: nextIsAdmin,
        full_name: typeof body.fullName === 'string' ? body.fullName.trim() || null : undefined,
        subscription_tier: body.subscriptionTier || 'none',
        subscription_status: body.subscriptionStatus || 'inactive',
        active_job_slots: Math.max(0, Math.round(Number(body.activeJobSlots ?? 0))),
        job_credits: Math.max(0, Math.round(Number(body.jobCredits ?? 0))),
        monthly_hunt_quota: Math.max(0, Math.round(Number(body.monthlyHuntQuota ?? 0))),
        auto_renew: body.autoRenew !== false,
        billing_company:
          typeof body.billingCompany === 'string' ? body.billingCompany.trim() || null : undefined,
      };

      if (body.extendThirtyDays) {
        profilePatch.current_period_end = new Date(Date.now() + 30 * 86_400_000).toISOString();
        profilePatch.grace_period_until = null;
        if (profilePatch.subscription_status === 'inactive') {
          profilePatch.subscription_status = 'active';
        }
      }

      const { error: updErr } = await db
        .from('profiles')
        .upsert(profilePatch, { onConflict: 'id' });

      if (updErr) {
        delete profilePatch.is_admin;
        delete profilePatch.full_name;
        const { error: retryErr } = await db
          .from('profiles')
          .upsert(profilePatch, { onConflict: 'id' });
        if (retryErr) {
          return NextResponse.json({ error: retryErr.message }, { status: 500 });
        }
      }

      await db.auth.admin.updateUserById(targetId, {
        user_metadata: {
          role: nextRole,
          ...(body.fullName ? { full_name: body.fullName.trim() } : {}),
        },
      });

      await recordAdminAudit(db, {
        adminId: ctx.userId,
        adminEmail: ctx.email,
        action: 'update_user',
        targetInfo: body.email || targetId,
        metadata: {
          role: nextRole,
          isAdmin: nextIsAdmin,
          tier: profilePatch.subscription_tier,
          slots: profilePatch.active_job_slots,
        },
      });

      return NextResponse.json({ ok: true });
    }

    // 2B. WARN USER ACCOUNT (SOLE OWNER ONLY)
    if (body.action === 'warn_user') {
      const reason = (body.warningReason || '').trim();
      if (reason.length < 4) {
        return NextResponse.json({ error: 'Enter a clear policy warning note.' }, { status: 400 });
      }
      const [{ data: profRow }, authUserRes] = await Promise.all([
        db.from('profiles').select('warning_count, billing_email').eq('id', targetId).maybeSingle(),
        db.auth.admin.getUserById(targetId),
      ]);
      const nextWarnings = Number(profRow?.warning_count ?? 0) + 1;
      const { error: warnErr } = await db
        .from('profiles')
        .update({
          warning_count: nextWarnings,
          last_warning_reason: reason,
          last_warned_at: new Date().toISOString(),
        })
        .eq('id', targetId);

      if (warnErr) {
        return NextResponse.json(
          {
            error: warnErr.message.includes('warning_count')
              ? 'Run supabase/migration_v5_usa_and_owner_moderation.sql in Supabase first.'
              : warnErr.message,
          },
          { status: 400 }
        );
      }

      const recipient = profRow?.billing_email || authUserRes.data.user?.email || body.email || '';
      let emailed = false;
      if (recipient && ctx.env.resendApiKey) {
        const sendRes = await sendTransactionalEmail(ctx.env, {
          to: recipient,
          subject: `[TalentStack Notice] Account Compliance Warning (#${nextWarnings})`,
          html: `<div style="padding:24px;background:#0c142c;color:#f8fafc;font-family:system-ui,sans-serif;border-radius:14px;">
            <h2 style="margin:0 0 10px;color:#ffffff;">Account Policy Warning (#${nextWarnings})</h2>
            <p style="font-size:14px;color:#e2e8f0;">A policy warning has been recorded on your TalentStack account:</p>
            <div style="padding:12px 16px;margin:14px 0;background:#060b19;border-left:3px solid #38bdf8;color:#fef3c7;">${reason}</div>
          </div>`,
        });
        emailed = sendRes.ok;
      }

      await recordAdminAudit(db, {
        adminId: ctx.userId,
        adminEmail: ctx.email,
        action: 'warn_user_account',
        targetInfo: recipient || targetId,
        metadata: { warningCount: nextWarnings, reason, emailed },
      });

      return NextResponse.json({ ok: true, warningCount: nextWarnings, emailed });
    }

    // 3. SET PASSWORD DIRECTLY
    if (body.action === 'set_password') {
      const nextPassword = body.password || '';
      if (nextPassword.length < 8) {
        return NextResponse.json(
          { error: 'New password must be at least 8 characters.' },
          { status: 400 }
        );
      }

      const { error: pwErr } = await db.auth.admin.updateUserById(targetId, {
        password: nextPassword,
        email_confirm: true,
      });

      if (pwErr) {
        return NextResponse.json({ error: pwErr.message }, { status: 500 });
      }

      await recordAdminAudit(db, {
        adminId: ctx.userId,
        adminEmail: ctx.email,
        action: 'direct_password_reset',
        targetInfo: body.email || targetId,
      });

      return NextResponse.json({ ok: true });
    }

    // 4. GENERATE & EMAIL PASSWORD RECOVERY LINK
    if (body.action === 'send_reset_link') {
      let targetEmail = (body.email || '').trim().toLowerCase();
      if (!targetEmail) {
        const { data: uRes } = await db.auth.admin.getUserById(targetId);
        targetEmail = (uRes.user?.email || '').toLowerCase();
      }
      if (!targetEmail) {
        return NextResponse.json({ error: 'User has no email address.' }, { status: 400 });
      }

      const redirectTo = `${ctx.env.siteUrl}/auth/reset-password`;
      const { data: linkData, error: linkErr } = await db.auth.admin.generateLink({
        type: 'recovery',
        email: targetEmail,
        options: { redirectTo },
      });

      if (linkErr || !linkData?.properties?.action_link) {
        return NextResponse.json(
          { error: linkErr?.message || 'Unable to generate recovery link.' },
          { status: 500 }
        );
      }

      const hashedToken = linkData.properties.hashed_token;
      const actionLink = hashedToken
        ? `${ctx.env.siteUrl}/auth/reset-password?token_hash=${encodeURIComponent(hashedToken)}&type=recovery`
        : linkData.properties.action_link;
      let emailed = false;
      let emailError: string | undefined;

      if (ctx.env.resendApiKey) {
        const sendRes = await sendTransactionalEmail(ctx.env, {
          to: targetEmail,
          subject: 'Reset Your TalentStack Password',
          html: `<!DOCTYPE html>
<html>
<body style="margin:0;padding:24px;background-color:#060b19;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#f8fafc;">
  <div style="max-width:560px;margin:0 auto;background:#0c142c;border:1px solid rgba(96,165,250,0.35);border-radius:16px;padding:28px;">
    <h2 style="margin:0 0 12px;color:#ffffff;font-size:20px;">Password Reset Requested</h2>
    <p style="font-size:14px;line-height:1.6;color:#e2e8f0;">
      A password reset link was generated for your TalentStack account (<strong>${targetEmail}</strong>). Click below to choose a new password:
    </p>
    <div style="margin:22px 0;">
      <a href="${actionLink}" style="display:inline-block;padding:12px 22px;border-radius:10px;background:#2563eb;color:#ffffff;text-decoration:none;font-weight:700;font-size:13px;">
        Set New Password &rarr;
      </a>
    </div>
    <p style="font-size:12px;color:#94a3b8;">If you did not request this reset, you can safely ignore this message.</p>
  </div>
</body>
</html>`,
        });
        emailed = sendRes.ok;
        emailError = sendRes.error;
      }

      await recordAdminAudit(db, {
        adminId: ctx.userId,
        adminEmail: ctx.email,
        action: 'send_password_recovery_link',
        targetInfo: targetEmail,
        metadata: { emailed },
      });

      return NextResponse.json({
        ok: true,
        recoveryLink: actionLink,
        emailed,
        emailError,
      });
    }

    // 5. SUSPEND / UNSUSPEND USER
    if (body.action === 'toggle_ban') {
      if (targetId === ctx.userId) {
        return NextResponse.json(
          { error: 'Safety Lock: You cannot suspend your own active admin account.' },
          { status: 400 }
        );
      }

      const shouldBan = Boolean(body.ban);
      const { error: banErr } = await db.auth.admin.updateUserById(targetId, {
        ban_duration: shouldBan ? '87600h' : 'none',
      });

      if (banErr) {
        return NextResponse.json({ error: banErr.message }, { status: 500 });
      }

      await recordAdminAudit(db, {
        adminId: ctx.userId,
        adminEmail: ctx.email,
        action: shouldBan ? 'suspend_user' : 'unsuspend_user',
        targetInfo: body.email || targetId,
      });

      return NextResponse.json({ ok: true, banned: shouldBan });
    }

    // 6. DELETE USER
    if (body.action === 'delete_user') {
      if (targetId === ctx.userId) {
        return NextResponse.json(
          { error: 'Safety Lock: You cannot delete your own active admin account.' },
          { status: 400 }
        );
      }

      const { error: delErr } = await db.auth.admin.deleteUser(targetId);
      if (delErr) {
        return NextResponse.json({ error: delErr.message }, { status: 500 });
      }

      await recordAdminAudit(db, {
        adminId: ctx.userId,
        adminEmail: ctx.email,
        action: 'delete_user',
        targetInfo: body.email || targetId,
      });

      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: 'Unknown user management action.' }, { status: 400 });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Admin user update failed.' },
      { status: 500 }
    );
  }
}
