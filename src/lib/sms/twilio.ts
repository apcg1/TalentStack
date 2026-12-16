import type { RuntimeEnv } from '@/lib/env';
import { timingSafeEqualStrings } from '@/lib/security/tokens';

export const FCC_2026_OPTOUT_KEYWORDS = new Set([
  'STOP',
  'QUIT',
  'END',
  'REVOKE',
  'OPT OUT',
  'OPTOUT',
  'CANCEL',
  'UNSUBSCRIBE',
]);

export function isWithinUsQuietHours(): boolean {
  try {
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/New_York',
      hour: 'numeric',
      hour12: false,
    });
    const hour = Number(formatter.format(new Date()));
    return hour < 8 || hour >= 20;
  } catch {
    return false;
  }
}

export async function verifyTwilioSignature(params: {
  authToken: string;
  signatureHeader: string;
  webhookUrl: string;
  formParams: URLSearchParams;
}): Promise<boolean> {
  if (!params.authToken || !params.signatureHeader || !params.webhookUrl) {
    return false;
  }

  const sortedEntries = Array.from(params.formParams.entries()).sort(([a], [b]) =>
    a < b ? -1 : a > b ? 1 : 0
  );

  let payload = params.webhookUrl;
  for (const [key, value] of sortedEntries) {
    payload += key + value;
  }

  const encoder = new TextEncoder();
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    encoder.encode(params.authToken),
    { name: 'HMAC', hash: 'SHA-1' },
    false,
    ['sign']
  );

  const macBuffer = await crypto.subtle.sign('HMAC', cryptoKey, encoder.encode(payload));
  const macBytes = new Uint8Array(macBuffer);
  let binary = '';
  for (let i = 0; i < macBytes.length; i++) {
    binary += String.fromCharCode(macBytes[i]);
  }
  const expectedBase64 = btoa(binary);

  return timingSafeEqualStrings(expectedBase64, params.signatureHeader.trim());
}

export async function sendCompliantOptInSms(
  env: RuntimeEnv,
  params: {
    toPhone: string;
    hasExplicitConsent: boolean;
    body: string;
  }
): Promise<{ ok: boolean; skippedReason?: string }> {
  if (!params.hasExplicitConsent) {
    return {
      ok: false,
      skippedReason: 'TCPA guard: SMS requires prior express candidate opt-in.',
    };
  }

  if (!env.twilioAccountSid || !env.twilioAuthToken || !env.twilioPhoneNumber) {
    return { ok: false, skippedReason: 'Twilio credentials not configured yet.' };
  }

  if (isWithinUsQuietHours()) {
    return { ok: false, skippedReason: 'Deferred due to 8am-8pm local recipient quiet hours.' };
  }

  const cleaned = params.toPhone.replace(/[^\d+]/g, '');
  if (cleaned.length < 10) {
    return { ok: false, skippedReason: 'Invalid phone format.' };
  }
  const e164 = cleaned.startsWith('+') ? cleaned : `+1${cleaned.replace(/^1/, '')}`;

  const auth = btoa(`${env.twilioAccountSid}:${env.twilioAuthToken}`);
  const form = new URLSearchParams();
  form.set('To', e164);
  form.set('From', env.twilioPhoneNumber);
  form.set('Body', `${params.body}\nReply STOP to opt out.`);

  try {
    const res = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${env.twilioAccountSid}/Messages.json`,
      {
        method: 'POST',
        headers: {
          Authorization: `Basic ${auth}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: form.toString(),
      }
    );
    return { ok: res.ok, skippedReason: res.ok ? undefined : `Twilio HTTP ${res.status}` };
  } catch (err: unknown) {
    return { ok: false, skippedReason: err instanceof Error ? err.message : 'SMS network error.' };
  }
}
