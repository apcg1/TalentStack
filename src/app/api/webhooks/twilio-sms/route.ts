import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { getRuntimeEnv } from '@/lib/env';
import { FCC_2026_OPTOUT_KEYWORDS, verifyTwilioSignature } from '@/lib/sms/twilio';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const reqUrl = new URL(req.url);
    const env = await getRuntimeEnv(reqUrl.origin);

    if (!env.twilioAuthToken) {
      return NextResponse.json(
        { error: 'Twilio webhook authentication is not configured.' },
        { status: 503 }
      );
    }

    const signatureHeader = (req.headers.get('x-twilio-signature') || '').trim();
    if (!signatureHeader) {
      return NextResponse.json({ error: 'Missing X-Twilio-Signature header.' }, { status: 401 });
    }

    const formText = await req.text();
    const formParams = new URLSearchParams(formText);

    const candidateUrls = new Set<string>();
    if (env.twilioWebhookUrl) {
      candidateUrls.add(env.twilioWebhookUrl);
    }
    const fwdProto = req.headers.get('x-forwarded-proto') || 'https';
    const fwdHost = req.headers.get('x-forwarded-host') || req.headers.get('host');
    if (fwdHost) {
      candidateUrls.add(`${fwdProto}://${fwdHost}${reqUrl.pathname}${reqUrl.search}`);
    }
    candidateUrls.add(`${env.siteUrl}${reqUrl.pathname}${reqUrl.search}`);
    candidateUrls.add(req.url);

    let verified = false;
    for (const candidateUrl of candidateUrls) {
      if (
        await verifyTwilioSignature({
          authToken: env.twilioAuthToken,
          signatureHeader,
          webhookUrl: candidateUrl,
          formParams,
        })
      ) {
        verified = true;
        break;
      }
    }

    if (!verified) {
      return NextResponse.json({ error: 'Invalid Twilio webhook signature.' }, { status: 403 });
    }

    const fromPhone = (formParams.get('From') || '').trim();
    const rawBody = (formParams.get('Body') || '').trim().toUpperCase();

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
    return NextResponse.json({ error: 'Twilio webhook processing failed.' }, { status: 500 });
  }
}
