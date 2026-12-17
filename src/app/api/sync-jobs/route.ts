import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { getRuntimeEnv, type RuntimeEnv } from '@/lib/env';
import { getSessionAdminContext, recordAdminAudit } from '@/lib/security/admin';
import { loadSyndicationConfig, type SyndicationConfig } from '@/lib/ai/config';
import {
  isStrictUsLocation,
  normalizeUsJobLocation,
  stripHtmlToText,
} from '@/lib/jobs/usa';
import {
  getClosestTargetUsCities,
  resolveUsLocationCoordinates,
} from '@/lib/jobs/us-geo';
import { sanitizeExternalHttpUrl, timingSafeEqualStrings } from '@/lib/security/tokens';

export const dynamic = 'force-dynamic';

interface CandidateFeedJob {
  sourceName: string;
  title: string;
  companyName: string;
  companyLogoUrl: string | null;
  location: string;
  workMode: 'onsite' | 'hybrid' | 'remote';
  employmentType: string;
  salaryRange: string | null;
  description: string;
  requiredSkills: string[];
  externalApplyUrl: string;
}

function parseList(csv: string, sep: RegExp): string[] {
  return csv
    .split(sep)
    .map((s) => s.trim())
    .filter(Boolean);
}

function matchesKeywords(text: string, keywords: string[]): boolean {
  if (keywords.length === 0) return true;
  const lower = text.toLowerCase();
  return keywords.some((kw) => lower.includes(kw.toLowerCase()));
}

async function fetchAdzunaUs(
  env: RuntimeEnv,
  cfg: SyndicationConfig,
  locations: string[],
  keywords: string[]
): Promise<{ jobs: CandidateFeedJob[]; rejectedNonUs: number }> {
  const jobs: CandidateFeedJob[] = [];
  let rejectedNonUs = 0;
  if (!cfg.enableAdzunaUs || !env.adzunaAppId || !env.adzunaAppKey) {
    return { jobs, rejectedNonUs };
  }

  const queries = locations.filter((l) => !/united states|^usa?$/i.test(l)).slice(0, 3);
  const targetLocs = queries.length > 0 ? queries : ['New Jersey', 'New York'];
  const whatOr = keywords.slice(0, 3).join(' ');

  for (const whereLoc of targetLocs) {
    try {
      const params = new URLSearchParams({
        app_id: env.adzunaAppId,
        app_key: env.adzunaAppKey,
        results_per_page: '12',
        where: whereLoc,
      });
      if (whatOr) params.set('what_or', whatOr);

      const res = await fetch(
        `https://api.adzuna.com/v1/api/jobs/us/search/1?${params.toString()}`,
        { headers: { Accept: 'application/json' } }
      );
      if (!res.ok) continue;

      const data = (await res.json()) as {
        results?: Array<{
          title?: string;
          description?: string;
          redirect_url?: string;
          salary_min?: number;
          salary_max?: number;
          contract_time?: string;
          company?: { display_name?: string };
          location?: { display_name?: string; area?: string[] };
          category?: { label?: string };
        }>;
      };

      for (const item of data.results || []) {
        const applyUrl = sanitizeExternalHttpUrl(item.redirect_url);
        if (!applyUrl) continue;

        const area = Array.isArray(item.location?.area) ? item.location!.area! : [];
        const rawLoc = item.location?.display_name || area.slice(-2).join(', ') || whereLoc;
        const salary =
          item.salary_min && item.salary_max
            ? `$${Math.round(item.salary_min).toLocaleString()}–$${Math.round(item.salary_max).toLocaleString()}/yr`
            : null;

        const cleanLoc = normalizeUsJobLocation(rawLoc, false, salary);
        if (!cleanLoc) {
          rejectedNonUs++;
          continue;
        }

        const isRemote = /remote/i.test(`${item.title || ''} ${cleanLoc}`);
        if (isRemote && !cfg.allowUsRemote) continue;

        jobs.push({
          sourceName: 'Adzuna US',
          title: stripHtmlToText(item.title || 'Open Position').slice(0, 140),
          companyName: (item.company?.display_name || 'US Hiring Partner').trim().slice(0, 120),
          companyLogoUrl: null,
          location: cleanLoc,
          workMode: isRemote ? 'remote' : 'onsite',
          employmentType: item.contract_time === 'part_time' ? 'PART_TIME' : 'FULL_TIME',
          salaryRange: salary,
          description: stripHtmlToText(item.description || '').slice(0, 4500),
          requiredSkills: item.category?.label ? [item.category.label.replace(/ Jobs$/i, '')] : [],
          externalApplyUrl: applyUrl,
        });
      }
    } catch {
      // continue
    }
  }
  return { jobs, rejectedNonUs };
}

async function fetchJoobleUs(
  env: RuntimeEnv,
  cfg: SyndicationConfig,
  locations: string[],
  keywords: string[]
): Promise<{ jobs: CandidateFeedJob[]; rejectedNonUs: number }> {
  const jobs: CandidateFeedJob[] = [];
  let rejectedNonUs = 0;
  if (!cfg.enableJoobleUs || !env.joobleApiKey) {
    return { jobs, rejectedNonUs };
  }

  const targetLocs = locations.slice(0, 3);
  const searchLocs = targetLocs.length > 0 ? targetLocs : ['Newark, NJ', 'New York, NY'];
  const kwQuery = keywords.slice(0, 4).join(' OR ') || 'Operations Manager';

  for (const locQuery of searchLocs) {
    try {
      const res = await fetch(`https://jooble.org/api/${encodeURIComponent(env.joobleApiKey)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ keywords: kwQuery, location: locQuery, page: '1' }),
      });
      if (!res.ok) continue;

      const data = (await res.json()) as {
        jobs?: Array<{
          title?: string;
          location?: string;
          snippet?: string;
          salary?: string;
          link?: string;
          company?: string;
          type?: string;
        }>;
      };

      for (const item of data.jobs || []) {
        const applyUrl = sanitizeExternalHttpUrl(item.link);
        if (!applyUrl) continue;

        const rawSalary = item.salary?.trim() || null;
        const cleanLoc = normalizeUsJobLocation(item.location || locQuery, false, rawSalary);
        if (!cleanLoc) {
          rejectedNonUs++;
          continue;
        }

        const isRemote = /remote/i.test(`${item.title || ''} ${cleanLoc}`);
        if (isRemote && !cfg.allowUsRemote) continue;

        jobs.push({
          sourceName: 'Jooble US',
          title: stripHtmlToText(item.title || 'Open Position').slice(0, 140),
          companyName: (item.company || 'US Hiring Partner').trim().slice(0, 120),
          companyLogoUrl: null,
          location: cleanLoc,
          workMode: isRemote ? 'remote' : 'onsite',
          employmentType: /part/i.test(item.type || '') ? 'PART_TIME' : 'FULL_TIME',
          salaryRange: rawSalary,
          description: stripHtmlToText(item.snippet || '').slice(0, 4500),
          requiredSkills: [],
          externalApplyUrl: applyUrl,
        });
      }
    } catch {
      // continue
    }
  }
  return { jobs, rejectedNonUs };
}

async function fetchUsajobs(
  env: RuntimeEnv,
  cfg: SyndicationConfig,
  locations: string[],
  keywords: string[]
): Promise<{ jobs: CandidateFeedJob[]; rejectedNonUs: number }> {
  const jobs: CandidateFeedJob[] = [];
  let rejectedNonUs = 0;
  if (!cfg.enableUsajobs || !env.usajobsApiKey) {
    return { jobs, rejectedNonUs };
  }

  try {
    const params = new URLSearchParams({
      Keyword: keywords[0] || 'Operations',
      LocationName: locations[0] || 'New Jersey',
      ResultsPerPage: '15',
    });

    const res = await fetch(`https://data.usajobs.gov/api/search?${params.toString()}`, {
      headers: {
        'Authorization-Key': env.usajobsApiKey,
        'User-Agent': env.usajobsUserAgent || env.ownerEmail,
        Host: 'data.usajobs.gov',
      },
    });
    if (!res.ok) return { jobs, rejectedNonUs };

    const data = (await res.json()) as {
      SearchResult?: {
        SearchResultItems?: Array<{
          MatchedObjectDescriptor?: {
            PositionTitle?: string;
            OrganizationName?: string;
            PositionURI?: string;
            PositionLocationDisplay?: string;
            PositionRemuneration?: Array<{ MinimumRange?: string; MaximumRange?: string }>;
            UserArea?: { Details?: { JobSummary?: string } };
          };
        }>;
      };
    };

    for (const wrapper of data.SearchResult?.SearchResultItems || []) {
      const desc = wrapper.MatchedObjectDescriptor;
      if (!desc) continue;
      const applyUrl = sanitizeExternalHttpUrl(desc.PositionURI);
      if (!applyUrl) continue;

      const cleanLoc = normalizeUsJobLocation(desc.PositionLocationDisplay || 'United States', false);
      if (!cleanLoc) {
        rejectedNonUs++;
        continue;
      }

      const rem = desc.PositionRemuneration?.[0];
      const salary =
        rem?.MinimumRange && rem?.MaximumRange
          ? `$${Number(rem.MinimumRange).toLocaleString()}–$${Number(rem.MaximumRange).toLocaleString()}/yr`
          : null;

      jobs.push({
        sourceName: 'USAJOBS',
        title: (desc.PositionTitle || 'Open Position').trim().slice(0, 140),
        companyName: (desc.OrganizationName || 'U.S. Agency').trim().slice(0, 120),
        companyLogoUrl: null,
        location: cleanLoc,
        workMode: /remote/i.test(cleanLoc) ? 'remote' : 'onsite',
        employmentType: 'FULL_TIME',
        salaryRange: salary,
        description: stripHtmlToText(desc.UserArea?.Details?.JobSummary || '').slice(0, 4500),
        requiredSkills: [],
        externalApplyUrl: applyUrl,
      });
    }
  } catch {
    // ignore
  }
  return { jobs, rejectedNonUs };
}

async function fetchTheMuseUs(
  cfg: SyndicationConfig,
  locations: string[],
  keywords: string[]
): Promise<{ jobs: CandidateFeedJob[]; rejectedNonUs: number }> {
  const jobs: CandidateFeedJob[] = [];
  let rejectedNonUs = 0;
  if (!cfg.enableTheMuseUs) return { jobs, rejectedNonUs };

  try {
    const url = new URL('https://www.themuse.com/api/public/jobs');
    url.searchParams.set('page', '1');
    for (const loc of locations.filter((l) => l.includes(',')).slice(0, 4)) {
      url.searchParams.append('location', loc);
    }

    const res = await fetch(url.toString(), {
      headers: { Accept: 'application/json', 'User-Agent': 'TalentStack-US-Sync/2.2' },
    });

    let results: Array<{
      name?: string;
      contents?: string;
      refs?: { landing_page?: string };
      company?: { name?: string };
      locations?: Array<{ name?: string }>;
      categories?: Array<{ name?: string }>;
    }> = [];

    if (res.ok) {
      const data = (await res.json()) as { results?: typeof results };
      results = data.results || [];
    }

    if (results.length < 6) {
      const broadRes = await fetch('https://www.themuse.com/api/public/jobs?page=1', {
        headers: { Accept: 'application/json', 'User-Agent': 'TalentStack-US-Sync/2.2' },
      });
      if (broadRes.ok) {
        const broadData = (await broadRes.json()) as { results?: typeof results };
        results = [...results, ...(broadData.results || [])];
      }
    }

    for (const item of results) {
      const applyUrl = sanitizeExternalHttpUrl(item.refs?.landing_page);
      if (!applyUrl) continue;

      const locNames = (item.locations || []).map((l) => (l.name || '').trim()).filter(Boolean);
      const validUsLoc = locNames
        .map((ln) => normalizeUsJobLocation(ln, false))
        .find((ln): ln is string => Boolean(ln));

      if (!validUsLoc) {
        rejectedNonUs++;
        continue;
      }

      const isRemote = /remote/i.test(validUsLoc);
      if (isRemote && !cfg.allowUsRemote) continue;

      const cats = (item.categories || []).map((c) => (c.name || '').trim()).filter(Boolean);
      const plainDesc = stripHtmlToText(item.contents || '').slice(0, 4500);
      if (plainDesc.length < 40) continue;

      if (jobs.length >= 10 && !matchesKeywords(`${item.name || ''} ${cats.join(' ')}`, keywords)) {
        continue;
      }

      jobs.push({
        sourceName: 'The Muse US',
        title: (item.name || 'Open Position').trim().slice(0, 140),
        companyName: (item.company?.name || 'US Employer').trim().slice(0, 120),
        companyLogoUrl: null,
        location: validUsLoc,
        workMode: isRemote ? 'remote' : 'onsite',
        employmentType: 'FULL_TIME',
        salaryRange: null,
        description: plainDesc,
        requiredSkills: cats.slice(0, 4),
        externalApplyUrl: applyUrl,
      });
    }
  } catch {
    // ignore
  }
  return { jobs, rejectedNonUs };
}

async function fetchRemotiveUsOnly(
  cfg: SyndicationConfig,
  keywords: string[]
): Promise<{ jobs: CandidateFeedJob[]; rejectedNonUs: number }> {
  const jobs: CandidateFeedJob[] = [];
  let rejectedNonUs = 0;
  if (!cfg.enableRemotiveUs || !cfg.allowUsRemote) return { jobs, rejectedNonUs };

  try {
    const res = await fetch('https://remotive.com/api/remote-jobs?limit=80', {
      headers: { Accept: 'application/json', 'User-Agent': 'TalentStack-US-Sync/2.2' },
    });
    if (!res.ok) return { jobs, rejectedNonUs };

    const data = (await res.json()) as {
      jobs?: Array<{
        title?: string;
        company_name?: string;
        company_logo?: string;
        category?: string;
        tags?: string[];
        job_type?: string;
        candidate_required_location?: string;
        salary?: string;
        description?: string;
        url?: string;
      }>;
    };

    for (const item of data.jobs || []) {
      const applyUrl = sanitizeExternalHttpUrl(item.url);
      if (!applyUrl) continue;

      const rawReqLoc = (item.candidate_required_location || '').trim();
      const rawSalary = (item.salary || '').trim() || null;

      // Positive US allowlist rejects "Worldwide", "Anywhere", "Europe", "UK", "USA / Canada", etc.
      const cleanUsLoc = normalizeUsJobLocation(rawReqLoc, false, rawSalary);
      if (!cleanUsLoc) {
        rejectedNonUs++;
        continue;
      }

      const tags = Array.isArray(item.tags)
        ? item.tags.map((t) => String(t).trim()).filter(Boolean).slice(0, 5)
        : [];
      if (item.category && tags.length === 0) tags.push(item.category);

      if (jobs.length >= 8 && !matchesKeywords(`${item.title || ''} ${tags.join(' ')}`, keywords)) {
        continue;
      }

      const plainDesc = stripHtmlToText(item.description || '').slice(0, 4500);
      if (plainDesc.length < 40) continue;

      jobs.push({
        sourceName: 'Remotive US-Only',
        title: (item.title || 'Remote US Role').trim().slice(0, 140),
        companyName: (item.company_name || 'US Hiring Partner').trim().slice(0, 120),
        companyLogoUrl: sanitizeExternalHttpUrl(item.company_logo),
        location:
          cleanUsLoc === 'Remote (United States)' ? cleanUsLoc : `${cleanUsLoc} (US Remote)`,
        workMode: 'remote',
        employmentType:
          item.job_type === 'part_time'
            ? 'PART_TIME'
            : item.job_type === 'contract'
              ? 'CONTRACTOR'
              : 'FULL_TIME',
        salaryRange: rawSalary,
        description: plainDesc,
        requiredSkills: tags,
        externalApplyUrl: applyUrl,
      });
    }
  } catch {
    // ignore
  }
  return { jobs, rejectedNonUs };
}

async function runSync(req: Request) {
  try {
    const reqUrl = new URL(req.url);
    const env = await getRuntimeEnv(reqUrl.origin);

    const bearer = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '').trim();
    const querySecret = (reqUrl.searchParams.get('secret') || '').trim();
    const providedSecret = bearer || querySecret;

    const isCronAuth =
      Boolean(env.syncSecret && providedSecret) &&
      timingSafeEqualStrings(env.syncSecret, providedSecret);

    let actorEmail = 'cron-scheduler';

    if (!isCronAuth) {
      const ctx = await getSessionAdminContext(reqUrl.origin);
      if (!ctx.isAuthenticated || !ctx.isOwner) {
        return NextResponse.json(
          { error: 'Unauthorized: Only the platform owner or SYNC_SECRET may run job syndication.' },
          { status: 401 }
        );
      }
      actorEmail = ctx.email;
    }

    if (!env.supabaseUrl || !env.supabaseServiceRoleKey) {
      return NextResponse.json({ error: 'Missing Supabase service credentials.' }, { status: 500 });
    }

    const adminDb = createClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
      auth: { persistSession: false },
    });

    const cfg = await loadSyndicationConfig(env);
    const limitParam = Number(reqUrl.searchParams.get('limit') || 0);
    const maxToInsert = limitParam > 0 ? Math.min(60, limitParam) : cfg.maxJobsPerSync;

    // 1. Purge any existing non-US external jobs in Supabase
    let purgedNonUsCount = 0;
    const { data: existingExternal } = await adminDb
      .from('jobs')
      .select('id, title, company_name, location, salary_range, external_apply_url, external_url')
      .eq('is_external', true)
      .limit(1000);

    const existingUrlSet = new Set<string>();
    const existingTitleCompanySet = new Set<string>();
    const nonUsIds: string[] = [];

    for (const row of existingExternal || []) {
      const validUs = isStrictUsLocation(row.location, row.salary_range);
      if (!validUs && cfg.autoPurgeNonUsOnSync) {
        nonUsIds.push(String(row.id));
        continue;
      }
      const u = row.external_apply_url || row.external_url;
      if (typeof u === 'string' && u.trim()) existingUrlSet.add(u.trim().toLowerCase());
      const key = `${String(row.title || '').toLowerCase()}|${String(row.company_name || '').toLowerCase()}`;
      existingTitleCompanySet.add(key);
    }

    if (nonUsIds.length > 0) {
      const { error: delErr } = await adminDb
        .from('jobs')
        .delete()
        .in('id', nonUsIds)
        .eq('is_external', true);
      if (!delErr) purgedNonUsCount = nonUsIds.length;
    }

    if (!cfg.inboundEnabled) {
      return NextResponse.json({
        ok: true,
        inboundEnabled: false,
        inserted: 0,
        purgedNonUsCount,
      });
    }

    // Build US+ Target Cities: combine configured US baseline + closest metro cities to active Employers & Candidates!
    const seedLocations = parseList(cfg.targetStatesAndCitiesCsv, /[;\n]+/);
    const dynamicUserCities: string[] = [];

    if (cfg.autoTargetUserLocations) {
      const [{ data: companyLocs }, { data: directJobLocs }, { data: profileLocs }] =
        await Promise.all([
          adminDb.from('companies').select('hq_location').limit(40),
          adminDb
            .from('jobs')
            .select('location')
            .eq('is_external', false)
            .eq('status', 'open')
            .limit(40),
          adminDb.from('profiles').select('*').limit(80),
        ]);

      const rawUserLocations: string[] = [];
      for (const c of companyLocs || []) {
        if (c.hq_location) rawUserLocations.push(String(c.hq_location));
      }
      for (const j of directJobLocs || []) {
        if (j.location) rawUserLocations.push(String(j.location));
      }
      for (const p of (profileLocs || []) as Array<Record<string, unknown>>) {
        if (typeof p.preferred_location === 'string' && p.preferred_location.trim()) {
          rawUserLocations.push(p.preferred_location.trim());
        }
      }

      for (const rawLoc of rawUserLocations) {
        const pt = resolveUsLocationCoordinates(rawLoc);
        if (pt.lat !== null && pt.lon !== null) {
          const nearby = getClosestTargetUsCities(pt.lat, pt.lon, 2, 75);
          for (const nb of nearby) {
            dynamicUserCities.push(nb.label);
          }
        }
      }
    }

    // Deduplicate while prioritizing closest active user cities first, then US+ seed cities
    const seenLoc = new Set<string>();
    const locations: string[] = [];
    for (const candidateLoc of [...dynamicUserCities, ...seedLocations]) {
      const key = candidateLoc.toLowerCase();
      if (!seenLoc.has(key)) {
        seenLoc.add(key);
        locations.push(candidateLoc);
      }
    }

    const keywords = parseList(cfg.targetKeywordsCsv, /[,;\n]+/);

    const [adzuna, jooble, usajobs, muse, remotive] = await Promise.all([
      fetchAdzunaUs(env, cfg, locations, keywords),
      fetchJoobleUs(env, cfg, locations, keywords),
      fetchUsajobs(env, cfg, locations, keywords),
      fetchTheMuseUs(cfg, locations, keywords),
      fetchRemotiveUsOnly(cfg, keywords),
    ]);

    const rejectedNonUsCount =
      adzuna.rejectedNonUs +
      jooble.rejectedNonUs +
      usajobs.rejectedNonUs +
      muse.rejectedNonUs +
      remotive.rejectedNonUs;

    const pooled: CandidateFeedJob[] = [
      ...adzuna.jobs,
      ...jooble.jobs,
      ...usajobs.jobs,
      ...muse.jobs,
      ...remotive.jobs,
    ];

    const insertedBySource: Record<string, number> = {};
    let insertedCount = 0;
    const expiresIso = new Date(Date.now() + 30 * 86_400_000).toISOString();

    for (const item of pooled) {
      if (insertedCount >= maxToInsert) break;
      if (!isStrictUsLocation(item.location, item.salaryRange)) continue;

      const urlLower = item.externalApplyUrl.toLowerCase();
      const titleCompKey = `${item.title.toLowerCase()}|${item.companyName.toLowerCase()}`;
      if (existingUrlSet.has(urlLower) || existingTitleCompanySet.has(titleCompKey)) continue;

      const baseRow: Record<string, unknown> = {
        title: item.title,
        company_name: item.companyName,
        company_logo_url: item.companyLogoUrl,
        location: item.location,
        work_mode: item.workMode,
        employment_type: item.employmentType,
        salary_range: item.salaryRange,
        description: item.description,
        required_skills: item.requiredSkills,
        external_apply_url: item.externalApplyUrl,
        external_url: item.externalApplyUrl,
        is_external: true,
        is_featured: false,
        assessment_enabled: false,
        logic_enabled: false,
        hunt_mode: 'off',
        status: 'open',
        expires_at: expiresIso,
      };

      let { error: insErr } = await adminDb.from('jobs').insert({
        ...baseRow,
        external_source: item.sourceName,
      });

      if (insErr && insErr.message.includes('external_source')) {
        const retry = await adminDb.from('jobs').insert(baseRow);
        insErr = retry.error;
      }

      if (!insErr) {
        existingUrlSet.add(urlLower);
        existingTitleCompanySet.add(titleCompKey);
        insertedCount++;
        insertedBySource[item.sourceName] = (insertedBySource[item.sourceName] || 0) + 1;
      }
    }

    await recordAdminAudit(adminDb, {
      adminId: null,
      adminEmail: actorEmail,
      action: 'sync_us_inbound_jobs',
      targetInfo: `Inserted ${insertedCount} US jobs • Purged ${purgedNonUsCount} non-US`,
      metadata: { insertedBySource, rejectedNonUsCount, purgedNonUsCount },
    });

    return NextResponse.json({
      ok: true,
      strictUsaOnly: true,
      activeTargetCities: locations.slice(0, 12),
      inserted: insertedCount,
      insertedBySource,
      rejectedNonUsCount,
      purgedNonUsCount,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'US job sync failed.' },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  return runSync(req);
}

export async function GET(req: Request) {
  return runSync(req);
}
