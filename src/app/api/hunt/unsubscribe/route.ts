import { createClient } from '@supabase/supabase-js';
import { getRuntimeEnv } from '@/lib/env';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const url = new URL(req.url);
  const token = (url.searchParams.get('token') || '').trim();
  const env = await getRuntimeEnv(url.origin);

  if (token && env.supabaseUrl && env.supabaseServiceRoleKey) {
    const admin = createClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
      auth: { persistSession: false },
    });

    const { data: prospect } = await admin
      .from('hunt_prospects')
      .select('id, email, phone')
      .eq('invite_token', token)
      .maybeSingle();

    if (prospect) {
      await admin
        .from('hunt_prospects')
        .update({ outreach_status: 'opted_out' })
        .eq('id', prospect.id);

      await admin.from('outreach_suppressions').insert({
        email: prospect.email || null,
        phone: prospect.phone || null,
        channel: 'all',
        reason: 'one_click_email_unsubscribe',
      });
    }
  }

  const html = `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"/><title>Unsubscribed — TalentStack</title></head>
<body style="margin:0;padding:48px 20px;background:#050811;color:#f8fafc;font-family:system-ui,sans-serif;text-align:center;">
  <div style="max-width:460px;margin:0 auto;padding:32px;background:#0a1022;border:1px solid rgba(56,189,248,0.35);border-radius:16px;">
    <h1 style="font-size:20px;margin:0 0 10px;color:#38bdf8;">You Have Been Unsubscribed</h1>
    <p style="font-size:14px;color:#cbd5e1;line-height:1.5;">
      Your contact address has been permanently added to TalentStack's global suppression list. You will not receive further automated recruiting invites.
    </p>
  </div>
</body>
</html>`;

  return new Response(html, {
    status: 200,
    headers: { 'Content-Type': 'text/html; charset=utf-8' },
  });
}
