import { NextResponse } from 'next/server';
import { getCloudflareContext } from '@opennextjs/cloudflare';
import { createClient } from '@supabase/supabase-js';

export const dynamic = 'force-dynamic';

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

async function runSync(req: Request) {
  let cfEnv: Record<string, string | undefined> = {};
  try {
    const ctx = await getCloudflareContext({ async: true });
    cfEnv = (ctx.env || {}) as Record<string, string | undefined>;
  } catch {
    // Fallback to process.env
  }

  const syncSecret = cfEnv.SYNC_SECRET || process.env.SYNC_SECRET;
  const serviceKey =
    cfEnv.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  const supabaseUrl =
    cfEnv.NEXT_PUBLIC_SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;

  const url = new URL(req.url);
  const authHeader = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '').trim();
  const querySecret = url.searchParams.get('secret')?.trim();
  const providedSecret = authHeader || querySecret;

  if (!syncSecret || providedSecret !== syncSecret) {
    return NextResponse.json({ error: 'Unauthorized sync request.' }, { status: 401 });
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

  const limitParam = Math.min(50, Math.max(5, Number(url.searchParams.get('limit')) || 25));
  const rowsToUpsert: Record<string, unknown>[] = [];
  const sourceStats: Record<string, number> = {};

  // Source 1: Remotive Free Public API (Remote Tech, Ops, Marketing, Sales, Support)
  try {
    const remotiveRes = await fetch(`https://remotive.com/api/remote-jobs?limit=${limitParam}`, {
      headers: { 'User-Agent': 'TalentStackJobSync/1.0' },
    });

    if (remotiveRes.ok) {
      const data = (await remotiveRes.json()) as { jobs?: Array<Record<string, any>> };
      const remotiveJobs = (data.jobs || []).slice(0, limitParam);
      sourceStats.remotive = remotiveJobs.length;

      for (const job of remotiveJobs) {
        if (!job.id || !job.title || !job.company_name || !job.url) continue;
        const bounds = parseSalaryBounds(job.salary);
        const skills = Array.isArray(job.tags)
          ? job.tags.filter((t: unknown): t is string => typeof t === 'string').slice(0, 8)
          : [];

        rowsToUpsert.push({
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
          expires_at: new Date(Date.now() + 30 * 86_400_000).toISOString(),
        });
      }
    }
  } catch (err) {
    console.error('Remotive fetch failed:', err);
  }

  // Upsert rows cleanly (existing external jobs update instead of duplicating)
  let syncedCount = 0;
  for (const row of rowsToUpsert) {
    const { data: existing } = await supabase
      .from('jobs')
      .select('id')
      .eq('external_source', row.external_source)
      .eq('external_id', row.external_id)
      .maybeSingle();

    if (existing?.id) {
      const { error } = await supabase.from('jobs').update(row).eq('id', existing.id);
      if (!error) syncedCount++;
    } else {
      const { error } = await supabase.from('jobs').insert(row);
      if (!error) syncedCount++;
    }
  }

  return NextResponse.json({
    ok: true,
    synced: syncedCount,
    fetched: rowsToUpsert.length,
    sources: sourceStats,
    timestamp: new Date().toISOString(),
  });
}

export async function GET(req: Request) {
  return runSync(req);
}

export async function POST(req: Request) {
  return runSync(req);
}
