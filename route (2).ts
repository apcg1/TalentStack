import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { getRuntimeEnv } from '@/lib/env';
import { sendTransactionalEmail } from '@/lib/email/resend';

export const dynamic = 'force-dynamic';

// Best-effort isolate-level cooldown map to prevent rapid repeat blasts to the same inbox
const recentResetRequests = new Map<string, number>();
const COOLDOWN_MS = 45_000;

const NEUTRAL_SUCCESS_MESSAGE =
  'If an account is registered under that email address, a password reset link has been sent. Please check your inbox and spam folder.';

export async function POST(req: Request) {
  try {
    const body = (await req.json().catch(() => ({}))) as { email?: string };
    const email = (body.email || '').trim().toLowerCase();

    if (!email || !email.includes('@') || email.length > 160) {
      return NextResponse.json(
        { error: 'Please enter a valid email address.' },
        { status: 400 }
      );
    }

    const now = Date.now();
    const lastSent = recentResetRequests.get(email) || 0;
    if (now - lastSent < COOLDOWN_MS) {
      return NextResponse.json({
        ok: true,
        message: NEUTRAL_SUCCESS_MESSAGE,
      });
    }
    recentResetRequests.set(email, now);
    if (recentResetRequests.size > 500) {
      for (const [k, ts] of recentResetRequests.entries()) {
        if (now - ts > COOLDOWN_MS * 2) recentResetRequests.delete(k);
      }
    }

    const origin = new URL(req.url).origin;
    const env = await getRuntimeEnv(origin);

    if (!env.supabaseUrl || (!env.supabaseServiceRoleKey && !env.supabasePublishableKey)) {
      return NextResponse.json(
        { error: 'Authentication service is temporarily unavailable.' },
        { status: 503 }
      );
    }

    let sentViaResend = false;

    // Path A: Branded first-party token_hash recovery link via Resend (immune to PKCE device mismatch & Supabase SMTP limits)
    if (env.resendApiKey && env.supabaseServiceRoleKey) {
      const adminDb = createClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
        auth: { persistSession: false },
      });

      const callbackRedirect = `${env.siteUrl}/auth/callback?next=/auth/reset-password`;
      const { data: linkData, error: linkErr } = await adminDb.auth.admin.generateLink({
        type: 'recovery',
        email,
        options: { redirectTo: callbackRedirect },
      });

      if (!linkErr && linkData?.properties) {
        const hashedToken = linkData.properties.hashed_token;
        const recoveryUrl = hashedToken
          ? `${env.siteUrl}/auth/reset-password?token_hash=${encodeURIComponent(hashedToken)}&type=recovery`
          : linkData.properties.action_link;

        if (recoveryUrl) {
          const emailRes = await sendTransactionalEmail(env, {
            to: email,
            subject: 'Reset Your TalentStack Password',
            html: `<!DOCTYPE html>
<html>
<body style="margin:0;padding:24px;background-color:#060b19;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#f8fafc;">
  <div style="max-width:560px;margin:0 auto;background:#0c142c;border:1px solid rgba(96,165,250,0.35);border-radius:16px;overflow:hidden;">
    <div style="padding:20px 26px;background:linear-gradient(135deg,#1e3a8a 0%,#2563eb 100%);">
      <div style="font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#e0f2fe;">Account Security</div>
      <h1 style="margin:6px 0 0;font-size:20px;color:#ffffff;">Reset Your TalentStack Password</h1>
    </div>
    <div style="padding:26px;font-size:14px;line-height:1.6;color:#e2e8f0;">
      <p style="margin-top:0;">We received a request to reset the password for your TalentStack account (<strong>${email}</strong>).</p>
      <div style="margin:24px 0;">
        <a href="${recoveryUrl}" style="display:inline-block;padding:12px 22px;border-radius:10px;background:#2563eb;color:#ffffff;text-decoration:none;font-weight:700;font-size:13px;">
          Choose a New Password &rarr;
        </a>
      </div>
      <p style="font-size:12px;color:#cbd5e1;">This one-time link expires shortly for your security. If you did not request a password reset, no changes have been made and you can safely ignore this email.</p>
    </div>
    <div style="padding:14px 26px;border-top:1px solid rgba(96,165,250,0.2);font-size:11px;color:#94a3b8;">
      ${env.mailingAddress}
    </div>
  </div>
</body>
</html>`,
          });

          sentViaResend = emailRes.ok;
        }
      } else {
        // User likely does not exist — return neutral 200 OK immediately (anti-enumeration)
        return NextResponse.json({
          ok: true,
          message: NEUTRAL_SUCCESS_MESSAGE,
        });
      }
    }

    // Path B: Automatic fallback to Supabase Auth native recovery mailer if Resend is unconfigured or in sandbox
    if (!sentViaResend && env.supabasePublishableKey) {
      const anonSupabase = createClient(env.supabaseUrl, env.supabasePublishableKey, {
        auth: { persistSession: false },
      });
      await anonSupabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${env.siteUrl}/auth/callback?next=/auth/reset-password`,
      });
    }

    return NextResponse.json({
      ok: true,
      message: NEUTRAL_SUCCESS_MESSAGE,
    });
  } catch {
    return NextResponse.json({
      ok: true,
      message: NEUTRAL_SUCCESS_MESSAGE,
    });
  }
}
