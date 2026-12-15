import { NextResponse } from 'next/server';
import { getCloudflareContext } from '@opennextjs/cloudflare';
import { createClient } from '@supabase/supabase-js';

export const dynamic = 'force-dynamic';

interface SyncJobRow {
  employer_id: null;
  company_id: null;
  title: string;
  company_name: string;
  location: string;
  work_mode: 'remote' | 'hybrid' | 'onsite';
  employment_type: string;
  salary_range: string | null;
  salary_min: number | null;
  salary_max: number | null;
  description: string;
  required_skills: string[];
  status: 'open';
  is_external: true;
  external_source: string;
  external_id: string;
  external_apply_url: string;
  expires_at: string;
}

interface RemotiveJobItem {
  id?: number | string;
  title?: string;
  company_name?: string;
  candidate_required_location?: string;
  job_type?: string;
  salary?: string;
  description?: string;
  tags?: unknown[];
  url?: string;
}

interface ArbeitnowJobItem {
  slug?: string;
  title?: string;
  company_name?: string;
  location?: string;
  remote?: boolean;
  description?: string;
  tags?: unknown[];
  url?: string;
}

function stripHtml(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<\/li>/gi, '\n')
    .replace(/<li[^>]*>/gi, '• ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function mapEmploymentType(raw?: string): string {
  const val = (raw || '').toLowerCase();
  if (val.includes('part')) return 'PART_TIME';
  if (val.includes('contract') || val.includes('freelance')) return 'CONTRACTOR';
  if (val.includes('intern')) return 'INTERN';
  if (val.includes('temp')) return 'TEMPORARY';
  return 'FULL_TIME';
}

function parseSalaryBounds(salaryText?: string): { min: number | null; max: number | null } {
  if (!salaryText) return { min: null, max: null };
  const matches = salaryText.match(/\$?\s?(\d{2,3})(?:,(\d{3})|k)/gi);
  if (!matches || matches.length === 0) return { min: null, max: null };

  const numbers = matches
    .map((token) => {
      const lower = token.toLowerCase().replace(/[$,\s]/g, '');
      if (lower.endsWith('k')) return Number(lower.slice(0, -1)) * 1000;
      return Number(lower);
    })
    .filter((n) => Number.isFinite(n) && n >= 20000 && n <= 1000000);

  if (numbers.length === 0) return { min: null, max: null };
  return {
    min: Math.min(...numbers),
    max: Math.max(...numbers),
  };
}

function readEnvString(envObj: Record<string, unknown>, key: string): string | undefined {
  const val = envObj[key] ?? process.env[key];
  return typeof val === 'string' && val.trim() ? val.trim() : undefined;
}

async function runSync(req: Request) {
  try {
    let cfEnv: Record<string, unknown> = {};
    try {
      const ctx = await getCloudflareContext({ async: true });
      cfEnv = (ctx.env || {}) as unknown as Record<string, unknown>;
    } catch {
      cfEnv = {};
    }

    const syncSecret = readEnvString(cfEnv, 'SYNC_SECRET');
    const serviceKey = readEnvString(cfEnv, 'SUPABASE_SERVICE_ROLE_KEY');
    const supabaseUrl = readEnvString(cfEnv, 'NEXT_PUBLIC_SUPABASE_URL');

    const url = new URL(req.url);
    const authHeader = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '').trim();
    const querySecret = url.searchParams.get('secret')?.trim();
    const providedSecret = authHeader || querySecret;

    if (!syncSecret || providedSecret !== syncSecret) {
      return NextResponse.json(
        { error: 'Unauthorized: SYNC_SECRET is missing or does not match.' },
        { status: 401 }
      );
    }

    if (!supabaseUrl || !serviceKey) {
      return NextResponse.json(
        {
          error:
            'Missing SUPABASE_SERVICE_ROLE_KEY in Cloudflare Settings -> Variables and Secrets.',
        },
        { status: 500 }
      );
    }

    const supabase = createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false },
    });

    const limitParam = Math.min(40, Math.max(5, Number(url.searchParams.get('limit')) || 20));
    const collectedRows: SyncJobRow[] = [];
    const sourceDiagnostics: Record<string, string | number> = {};
    const expiresAt = new Date(Date.now() + 30 * 86_400_000).toISOString();

    try {
      const remotiveRes = await fetch(
        `https://remotive.com/api/remote-jobs?limit=${limitParam}`,
        {
          headers: {
            Accept: 'application/json',
            'User-Agent': 'Mozilla/5.0 (compatible; TalentStackBot/1.0)',
          },
        }
      );

      if (!remotiveRes.ok) {
        sourceDiagnostics.remotive = `HTTP ${remotiveRes.status}`;
      } else {
        const data = (await remotiveRes.json()) as { jobs?: RemotiveJobItem[] };
        const items = (data.jobs || []).slice(0, limitParam);
        sourceDiagnostics.remotive = items.length;

        for (const job of items) {
          if (!job.id || !job.title || !job.company_name || !job.url) continue;
          const bounds = parseSalaryBounds(job.salary);
          const skills = Array.isArray(job.tags)
            ? job.tags.filter((t): t is string => typeof t === 'string').slice(0, 8)
            : [];

          collectedRows.push({
            employer_id: null,
            company_id: null,
            title: String(job.title).trim(),
            company_name: String(job.company_name).trim(),
            location: String(job.candidate_required_location || 'Remote').trim(),
            work_mode: 'remote',
            employment_type: mapEmploymentType(job.job_type),
            salary_range: job.salary ? String(job.salary).trim() : null,
            salary_min: bounds.min,
            salary_max: bounds.max,
            description: stripHtml(String(job.description || '')).slice(0, 8000),
            required_skills: skills,
            status: 'open',
            is_external: true,
            external_source: 'remotive',
            external_id: String(job.id),
            external_apply_url: String(job.url),
            expires_at: expiresAt,
          });
        }
      }
    } catch (err: unknown) {
      sourceDiagnostics.remotive =
        err instanceof Error ? err.message : 'Remotive fetch failed';
    }

    if (collectedRows.length < limitParam) {
      try {
        const arbeitRes = await fetch('https://www.arbeitnow.com/api/job-board-api', {
          headers: {
            Accept: 'application/json',
            'User-Agent': 'Mozilla/5.0 (compatible; TalentStackBot/1.0)',
          },
        });

        if (!arbeitRes.ok) {
          sourceDiagnostics.arbeitnow = `HTTP ${arbeitRes.status}`;
        } else {
          const data = (await arbeitRes.json()) as { data?: ArbeitnowJobItem[] };
          const needed = limitParam - collectedRows.length;
          const items = (data.data || []).slice(0, needed);
          sourceDiagnostics.arbeitnow = items.length;

          for (const job of items) {
            if (!job.slug || !job.title || !job.company_name || !job.url) continue;
            const skills = Array.isArray(job.tags)
              ? job.tags.filter((t): t is string => typeof t === 'string').slice(0, 8)
              : [];

            collectedRows.push({
              employer_id: null,
              company_id: null,
              title: String(job.title).trim(),
              company_name: String(job.company_name).trim(),
              location: String(job.location || (job.remote ? 'Remote' : 'Flexible')).trim(),
              work_mode: job.remote ? 'remote' : 'onsite',
              employment_type: 'FULL_TIME',
              salary_range: null,
              salary_min: null,
              salary_max: null,
              description: stripHtml(String(job.description || '')).slice(0, 8000),
              required_skills: skills,
              status: 'open',
              is_external: true,
              external_source: 'arbeitnow',
              external_id: String(job.slug),
              external_apply_url: String(job.url),
              expires_at: expiresAt,
            });
          }
        }
      } catch (err: unknown) {
        sourceDiagnostics.arbeitnow =
          err instanceof Error ? err.message : 'Arbeitnow fetch failed';
      }
    }

    if (collectedRows.length === 0) {
      return NextResponse.json(
        {
          ok: false,
          error: 'No jobs returned from external sources.',
          sources: sourceDiagnostics,
        },
        { status: 502 }
      );
    }

    const uniqueMap = new Map<string, SyncJobRow>();
    for (const row of collectedRows) {
      uniqueMap.set(`${row.external_source}:${row.external_id}`, row);
    }
    const uniqueRows = Array.from(uniqueMap.values());

    const externalIds = uniqueRows.map((r) => r.external_id);
    const { data: existingRows, error: lookupError } = await supabase
      .from('jobs')
      .select('external_source, external_id')
      .in('external_id', externalIds);

    if (lookupError) {
      return NextResponse.json(
        { error: `Supabase lookup error: ${lookupError.message}` },
        { status: 500 }
      );
    }

    const existingKeys = new Set(
      (existingRows || []).map(
        (r: { external_source: string | null; external_id: string | null }) =>
          `${r.external_source}:${r.external_id}`
      )
    );

    const newRows = uniqueRows.filter(
      (row) => !existingKeys.has(`${row.external_source}:${row.external_id}`)
    );

    if (newRows.length > 0) {
      const { error: insertError } = await supabase.from('jobs').insert(newRows);
      if (insertError) {
        return NextResponse.json(
          { error: `Supabase insert error: ${insertError.message}` },
          { status: 500 }
        );
      }
    }

    return NextResponse.json({
      ok: true,
      inserted: newRows.length,
      already_existed: uniqueRows.length - newRows.length,
      sources: sourceDiagnostics,
      timestamp: new Date().toISOString(),
    });
  } catch (err: unknown) {
    console.error('Sync jobs fatal error:', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unexpected sync failure.' },
      { status: 500 }
    );
  }
}

export async function GET(req: Request) {
  return runSync(req);
}

export async function POST(req: Request) {
  return runSync(req);
}
