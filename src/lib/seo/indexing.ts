import { getCloudflareContext } from '@opennextjs/cloudflare';
import { loadSyndicationConfig } from '@/lib/ai/config';
import type { RuntimeEnv } from '@/lib/env';

export type IndexingNotificationType = 'URL_UPDATED' | 'URL_DELETED';

interface GoogleServiceCredentials {
  clientEmail: string;
  privateKeyPem: string;
}

export interface GooglePublishResult {
  ok: boolean;
  skipped?: boolean;
  notifyTime?: string;
  error?: string;
}

export interface GoogleMetadataResult {
  ok: boolean;
  url?: string;
  latestUpdate?: { type?: string; notifyTime?: string };
  latestRemove?: { type?: string; notifyTime?: string };
  error?: string;
}

let cachedGoogleToken: { clientEmail: string; token: string; expiresAt: number } | null = null;

function base64UrlEncodeBytes(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlEncodeString(input: string): string {
  return base64UrlEncodeBytes(new TextEncoder().encode(input));
}

function pemToArrayBuffer(pem: string): ArrayBuffer {
  const normalized = pem
    .replace(/\\n/g, '\n')
    .replace(/-----BEGIN PRIVATE KEY-----/g, '')
    .replace(/-----END PRIVATE KEY-----/g, '')
    .replace(/\s+/g, '');

  const binary = atob(normalized);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

export function resolveGoogleIndexingCredentials(
  env: RuntimeEnv
): GoogleServiceCredentials | null {
  if (env.googleServiceAccountJson) {
    try {
      const parsed = JSON.parse(env.googleServiceAccountJson) as {
        client_email?: string;
        private_key?: string;
      };
      if (parsed.client_email && parsed.private_key) {
        return {
          clientEmail: parsed.client_email.trim(),
          privateKeyPem: parsed.private_key.trim(),
        };
      }
    } catch {
      // Fallback to split env vars below
    }
  }

  if (env.googleIndexingClientEmail && env.googleIndexingPrivateKey) {
    return {
      clientEmail: env.googleIndexingClientEmail.trim(),
      privateKeyPem: env.googleIndexingPrivateKey.trim(),
    };
  }

  return null;
}

export function hasGoogleIndexingCredentials(env: RuntimeEnv): boolean {
  return resolveGoogleIndexingCredentials(env) !== null;
}

export function getGoogleIndexingServiceEmail(env: RuntimeEnv): string | null {
  return resolveGoogleIndexingCredentials(env)?.clientEmail ?? null;
}

async function getGoogleIndexingAccessToken(
  creds: GoogleServiceCredentials
): Promise<string> {
  if (
    cachedGoogleToken &&
    cachedGoogleToken.clientEmail === creds.clientEmail &&
    cachedGoogleToken.expiresAt > Date.now()
  ) {
    return cachedGoogleToken.token;
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const headerB64 = base64UrlEncodeString(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claimB64 = base64UrlEncodeString(
    JSON.stringify({
      iss: creds.clientEmail,
      scope: 'https://www.googleapis.com/auth/indexing',
      aud: 'https://oauth2.googleapis.com/token',
      iat: nowSec,
      exp: nowSec + 3600,
    })
  );

  const unsignedJwt = `${headerB64}.${claimB64}`;
  const keyBuffer = pemToArrayBuffer(creds.privateKeyPem);
  const cryptoKey = await crypto.subtle.importKey(
    'pkcs8',
    keyBuffer,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign']
  );

  const sigBuffer = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    cryptoKey,
    new TextEncoder().encode(unsignedJwt)
  );
  const signedJwt = `${unsignedJwt}.${base64UrlEncodeBytes(new Uint8Array(sigBuffer))}`;

  const form = new URLSearchParams({
    grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
    assertion: signedJwt,
  });

  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: form.toString(),
  });

  const tokenData = (await tokenRes.json()) as {
    access_token?: string;
    expires_in?: number;
    error_description?: string;
    error?: string;
  };

  if (!tokenRes.ok || !tokenData.access_token) {
    throw new Error(
      tokenData.error_description || tokenData.error || `Google OAuth HTTP ${tokenRes.status}`
    );
  }

  cachedGoogleToken = {
    clientEmail: creds.clientEmail,
    token: tokenData.access_token,
    expiresAt: Date.now() + Math.max(300, (tokenData.expires_in || 3600) - 180) * 1000,
  };
  return tokenData.access_token;
}

/**
 * Publishes URL_UPDATED or URL_DELETED to Google Web Search Indexing API v3
 * (https://indexing.googleapis.com/v3/urlNotifications:publish).
 */
export async function notifyGoogleIndexing(
  env: RuntimeEnv,
  targetUrl: string,
  action: IndexingNotificationType = 'URL_UPDATED'
): Promise<GooglePublishResult> {
  const creds = resolveGoogleIndexingCredentials(env);
  if (!creds) {
    return { ok: false, skipped: true, error: 'Google Indexing credentials not configured.' };
  }

  try {
    const accessToken = await getGoogleIndexingAccessToken(creds);
    const res = await fetch('https://indexing.googleapis.com/v3/urlNotifications:publish', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        url: targetUrl,
        type: action,
      }),
    });

    const data = (await res.json().catch(() => ({}))) as {
      urlNotificationMetadata?: {
        latestUpdate?: { notifyTime?: string };
        latestRemove?: { notifyTime?: string };
      };
      error?: { message?: string };
    };

    if (!res.ok) {
      return {
        ok: false,
        error: data.error?.message || `Google Indexing HTTP ${res.status}`,
      };
    }

    const notifyTime =
      action === 'URL_DELETED'
        ? data.urlNotificationMetadata?.latestRemove?.notifyTime
        : data.urlNotificationMetadata?.latestUpdate?.notifyTime;

    return { ok: true, notifyTime };
  } catch (err: unknown) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Google Indexing request failed.',
    };
  }
}

/**
 * Queries Google's recorded Indexing API notification history for a job URL
 * (GET https://indexing.googleapis.com/v3/urlNotifications/metadata?url=...).
 */
export async function getGoogleIndexingMetadata(
  env: RuntimeEnv,
  targetUrl: string
): Promise<GoogleMetadataResult> {
  const creds = resolveGoogleIndexingCredentials(env);
  if (!creds) {
    return { ok: false, error: 'Google Indexing credentials not configured.' };
  }

  try {
    const accessToken = await getGoogleIndexingAccessToken(creds);
    const res = await fetch(
      `https://indexing.googleapis.com/v3/urlNotifications/metadata?url=${encodeURIComponent(
        targetUrl
      )}`,
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: 'application/json',
        },
      }
    );

    const data = (await res.json().catch(() => ({}))) as {
      url?: string;
      latestUpdate?: { type?: string; notifyTime?: string };
      latestRemove?: { type?: string; notifyTime?: string };
      error?: { message?: string };
    };

    if (!res.ok) {
      return {
        ok: false,
        error: data.error?.message || `Google Metadata HTTP ${res.status}`,
      };
    }

    return {
      ok: true,
      url: data.url || targetUrl,
      latestUpdate: data.latestUpdate,
      latestRemove: data.latestRemove,
    };
  } catch (err: unknown) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Google metadata lookup failed.',
    };
  }
}

export async function notifyIndexNow(
  env: RuntimeEnv,
  urls: string[]
): Promise<{ ok: boolean; skipped?: boolean; status?: number; error?: string }> {
  if (!env.indexNowApiKey || urls.length === 0) {
    return { ok: false, skipped: true, error: 'INDEXNOW_API_KEY not configured.' };
  }

  try {
    const parsedSite = new URL(env.siteUrl);
    const res = await fetch('https://api.indexnow.org/indexnow', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({
        host: parsedSite.host,
        key: env.indexNowApiKey,
        keyLocation: `${env.siteUrl}/api/feeds/indexnow`,
        urlList: urls,
      }),
    });

    return {
      ok: res.ok || res.status === 202,
      status: res.status,
      error: res.ok || res.status === 202 ? undefined : `IndexNow HTTP ${res.status}`,
    };
  } catch (err: unknown) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'IndexNow request failed.',
    };
  }
}

export async function notifySearchEnginesForJob(
  env: RuntimeEnv,
  jobId: string,
  action: IndexingNotificationType = 'URL_UPDATED'
): Promise<{
  jobUrl: string;
  google: GooglePublishResult;
  indexNow: { ok: boolean; skipped?: boolean; error?: string };
}> {
  const jobUrl = `${env.siteUrl}/jobs/${jobId}`;
  const [google, indexNow] = await Promise.all([
    notifyGoogleIndexing(env, jobUrl, action),
    notifyIndexNow(env, [jobUrl]),
  ]);

  return { jobUrl, google, indexNow };
}

/**
 * Cloudflare Worker-safe lifecycle hook: registers Google Indexing + IndexNow execution
 * with ctx.waitUntil(...) so the Worker isolate completes the outbound OAuth2 & publish POST
 * without getting terminated when the API route returns its HTTP response.
 */
export async function scheduleJobIndexingHook(
  env: RuntimeEnv,
  jobId: string,
  action: IndexingNotificationType = 'URL_UPDATED'
): Promise<void> {
  if (!jobId || (!hasGoogleIndexingCredentials(env) && !env.indexNowApiKey)) {
    return;
  }

  const work = (async () => {
    try {
      const cfg = await loadSyndicationConfig(env);
      if (!cfg.autoNotifySearchEngines) return;
      await notifySearchEnginesForJob(env, jobId, action);
    } catch {
      // Never block primary employer/admin mutation on indexing telemetry
    }
  })();

  try {
    const cf = await getCloudflareContext({ async: true });
    const execCtx = (cf as unknown as { ctx?: { waitUntil?: (p: Promise<unknown>) => void } })
      ?.ctx;
    if (execCtx && typeof execCtx.waitUntil === 'function') {
      execCtx.waitUntil(work);
      return;
    }
  } catch {
    // Local dev fallback below
  }

  // Fallback outside Cloudflare Workers runtime: bounded 2.5s wait so promise isn't dropped
  await Promise.race([
    work,
    new Promise<void>((resolve) => setTimeout(resolve, 2500)),
  ]);
}
