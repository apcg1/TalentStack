import { createClient } from '@supabase/supabase-js';
import { getRuntimeEnv } from '@/lib/env';
import { FCC_2026_OPTOUT_KEYWORDS } from '@/lib/sms/twilio';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const formText = await req.text();
    const params = new URLSearchParams(formText);
    const fromPhone = (params.get('From') || '').trim();
    const rawBody = (params.get('Body') || '').trim().toUpperCase();

    const env = await getRuntimeEnv(new URL(req.url).origin);

    if (fromPhone && FCC_2026_OPTOUT_KEYWORDS.has(rawBody)) {
      const admin = createClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
        auth: { persistSession: false },
      });

      await admin.from('outreach_suppressions').insert({
        phone: fromPhone,
        channel: 'sms',
        reason: `inbound_sms_${rawBody.toLowerCase().replace(/\s+/g, '_')}`,
      });

      await admin
        .from('hunt_prospects')
        .update({ sms_consent: false, outreach_status: 'opted_out' })
        .eq('phone', fromPhone);

      await admin
        .from('profiles')
        .update({ sms_opt_in: false })
        .eq('phone', fromPhone);
    }

    return new Response('<?xml version="1.0" encoding="UTF-8"?><Response></Response>', {
      status: 200,
      headers: { 'Content-Type': 'text/xml' },
    });
  } catch {
    return new Response('<?xml version="1.0" encoding="UTF-8"?><Response></Response>', {
      status: 200,
      headers: { 'Content-Type': 'text/xml' },
    });
  }
}
