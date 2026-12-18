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

interface ConnectorResult {
  source: string;
  jobs: CandidateFeedJob[];
  rejectedNonUs: number;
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

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

function extractXmlTag(xmlBlock: string, tagNames: string[]): string {
  for (const tag of tagNames) {
    const regex = new RegExp(
      `<${tag}[^>]*>(?:<!\\[CDATA\\[([\\s\\S]*?)\\]\\]>|([\\s\\S]*?))<\\/${tag}>`,
      'i'
    );
    const match = xmlBlock.match(regex);
    if (match) {
      const val = (match[1] ?? match[2] ?? '').trim();
      if (val) return decodeHtmlEntities(val);
    }
  }
  return '';
}

function titleCaseSlug(slug: string): string {
  return slug
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();
}

// 1. ADZUNA US (/v1/api/jobs/us/search/1)
async function fetchAdzunaUs(
  env: RuntimeEnv,
  cfg: SyndicationConfig,
  locations: string[],
  keywords: string[]
): Promise<ConnectorResult> {
  const jobs: CandidateFeedJob[] = [];
  let rejectedNonUs = 0;
  if (!cfg.enableAdzunaUs || !env.adzunaAppId || !env.adzunaAppKey) {
    return { source: 'Adzuna US', jobs, rejectedNonUs };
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
      // continue next city
    }
  }
  return { source: 'Adzuna US', jobs, rejectedNonUs };
}

// 2. JOOBLE US REST API
async function fetchJoobleUs(
  env: RuntimeEnv,
  cfg: SyndicationConfig,
  locations: string[],
  keywords: string[]
): Promise<ConnectorResult> {
  const jobs: CandidateFeedJob[] = [];
  let rejectedNonUs = 0;
  if (!cfg.enableJoobleUs || !env.joobleApiKey) {
    return { source: 'Jooble US', jobs, rejectedNonUs };
  }

  const targetLocs = locations.filter((l) => !/^united states$/i.test(l)).slice(0, 3);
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
  return { source: 'Jooble US', jobs, rejectedNonUs };
}

// 3. USAJOBS OFFICIAL FEDERAL API
async function fetchUsajobs(
  env: RuntimeEnv,
  cfg: SyndicationConfig,
  locations: string[],
  keywords: string[]
): Promise<ConnectorResult> {
  const jobs: CandidateFeedJob[] = [];
  let rejectedNonUs = 0;
  if (!cfg.enableUsajobs || !env.usajobsApiKey) {
    return { source: 'USAJOBS', jobs, rejectedNonUs };
  }

  try {
    const firstCity = locations.find((l) => !/^united states$/i.test(l)) || 'New Jersey';
    const params = new URLSearchParams({
      Keyword: keywords[0] || 'Operations',
      LocationName: firstCity,
      ResultsPerPage: '15',
    });

    const res = await fetch(`https://data.usajobs.gov/api/search?${params.toString()}`, {
      headers: {
        'Authorization-Key': env.usajobsApiKey,
        'User-Agent': env.usajobsUserAgent || env.ownerEmail,
        Host: 'data.usajobs.gov',
      },
    });
    if (!res.ok) return { source: 'USAJOBS', jobs, rejectedNonUs };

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

      const cleanLoc = normalizeUsJobLocation(
        desc.PositionLocationDisplay || 'United States',
        false
      );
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
  return { source: 'USAJOBS', jobs, rejectedNonUs };
}

// 4. CAREERJET SEARCH API V4 (en_US + HTTP Basic Auth)
async function fetchCareerjetUs(
  env: RuntimeEnv,
  cfg: SyndicationConfig,
  locations: string[],
  keywords: string[],
  clientIp: string
): Promise<ConnectorResult> {
  const jobs: CandidateFeedJob[] = [];
  let rejectedNonUs = 0;
  if (!cfg.enableCareerjetUs || !env.careerjetApiKey) {
    return { source: 'Careerjet US', jobs, rejectedNonUs };
  }

  const targetLocs = locations.filter((l) => !/^united states$/i.test(l)).slice(0, 2);
  const searchLocs = targetLocs.length > 0 ? targetLocs : ['Newark, NJ', 'New York, NY'];
  const kw = keywords.slice(0, 2).join(' ') || 'Operations';
  const basicAuth = btoa(`${env.careerjetApiKey}:`);

  for (const loc of searchLocs) {
    try {
      const params = new URLSearchParams({
        locale_code: 'en_US',
        keywords: kw,
        location: loc,
        pagesize: '15',
        sort: 'date',
        user_ip: clientIp || '1.1.1.1',
        user_agent: 'Mozilla/5.0 (compatible; TalentStack/2.3; +https://talentstack.io)',
      });

      const res = await fetch(
        `https://search.api.careerjet.net/v4/query?${params.toString()}`,
        {
          headers: {
            Authorization: `Basic ${basicAuth}`,
            Accept: 'application/json',
            Referer: env.siteUrl,
          },
        }
      );
      if (!res.ok) continue;

      const data = (await res.json()) as {
        type?: string;
        jobs?: Array<{
          title?: string;
          company?: string;
          locations?: string;
          salary?: string;
          description?: string;
          url?: string;
        }>;
      };

      if (data.type !== 'JOBS' || !Array.isArray(data.jobs)) continue;

      for (const item of data.jobs) {
        const applyUrl = sanitizeExternalHttpUrl(item.url);
        if (!applyUrl) continue;

        const rawSalary = item.salary?.trim() || null;
        const cleanLoc = normalizeUsJobLocation(item.locations || loc, false, rawSalary);
        if (!cleanLoc) {
          rejectedNonUs++;
          continue;
        }

        const isRemote = /remote/i.test(`${item.title || ''} ${cleanLoc}`);
        if (isRemote && !cfg.allowUsRemote) continue;

        jobs.push({
          sourceName: 'Careerjet US',
          title: stripHtmlToText(item.title || 'Open Position').slice(0, 140),
          companyName: (item.company || 'US Employer').trim().slice(0, 120),
          companyLogoUrl: null,
          location: cleanLoc,
          workMode: isRemote ? 'remote' : 'onsite',
          employmentType: 'FULL_TIME',
          salaryRange: rawSalary,
          description: stripHtmlToText(item.description || '').slice(0, 4500),
          requiredSkills: [],
          externalApplyUrl: applyUrl,
        });
      }
    } catch {
      // continue
    }
  }

  return { source: 'Careerjet US', jobs, rejectedNonUs };
}

// 5. JSEARCH RAPIDAPI (Aggregated US Direct-Apply Feed)
async function fetchJsearchUs(
  env: RuntimeEnv,
  cfg: SyndicationConfig,
  locations: string[],
  keywords: string[]
): Promise<ConnectorResult> {
  const jobs: CandidateFeedJob[] = [];
  let rejectedNonUs = 0;
  if (!cfg.enableJsearchUs || !env.jsearchApiKey) {
    return { source: 'JSearch US', jobs, rejectedNonUs };
  }

  const targetLocs = locations.filter((l) => !/^united states$/i.test(l)).slice(0, 2);
  const searchLocs = targetLocs.length > 0 ? targetLocs : ['New Jersey', 'New York, NY'];
  const primaryKw = keywords[0] || 'Operations Manager';

  for (const loc of searchLocs) {
    try {
      const params = new URLSearchParams({
        query: `${primaryKw} in ${loc}, USA`,
        page: '1',
        num_pages: '1',
        country: 'us',
        date_posted: 'month',
      });

      const res = await fetch(`https://jsearch.p.rapidapi.com/search?${params.toString()}`, {
        headers: {
          'X-RapidAPI-Key': env.jsearchApiKey,
          'X-RapidAPI-Host': 'jsearch.p.rapidapi.com',
          Accept: 'application/json',
        },
      });
      if (!res.ok) continue;

      const payload = (await res.json()) as {
        data?: Array<{
          job_title?: string;
          employer_name?: string;
          employer_logo?: string | null;
          job_city?: string | null;
          job_state?: string | null;
          job_country?: string | null;
          job_is_remote?: boolean;
          job_employment_type?: string;
          job_description?: string;
          job_apply_link?: string;
          job_min_salary?: number | null;
          job_max_salary?: number | null;
          job_salary_period?: string | null;
        }>;
      };

      for (const item of payload.data || []) {
        const applyUrl = sanitizeExternalHttpUrl(item.job_apply_link);
        if (!applyUrl) continue;

        if (item.job_country && item.job_country.toUpperCase() !== 'US') {
          rejectedNonUs++;
          continue;
        }

        const rawLoc =
          item.job_city && item.job_state
            ? `${item.job_city}, ${item.job_state}`
            : item.job_state
              ? `${item.job_state}, USA`
              : item.job_is_remote
                ? 'Remote (United States)'
                : loc;

        let salary: string | null = null;
        if (item.job_min_salary && item.job_max_salary) {
          const suffix =
            (item.job_salary_period || '').toUpperCase() === 'HOUR' ? '/hr' : '/yr';
          salary = `$${Math.round(item.job_min_salary).toLocaleString()}–$${Math.round(item.job_max_salary).toLocaleString()}${suffix}`;
        }

        const cleanLoc = normalizeUsJobLocation(rawLoc, false, salary);
        if (!cleanLoc) {
          rejectedNonUs++;
          continue;
        }

        const isRemote = Boolean(item.job_is_remote) || /remote/i.test(cleanLoc);
        if (isRemote && !cfg.allowUsRemote) continue;

        const plainDesc = stripHtmlToText(item.job_description || '').slice(0, 4500);
        if (plainDesc.length < 40) continue;

        const empTypeRaw = (item.job_employment_type || 'FULLTIME').toUpperCase();
        const empType = empTypeRaw.includes('PART')
          ? 'PART_TIME'
          : empTypeRaw.includes('CONTRACT')
            ? 'CONTRACTOR'
            : 'FULL_TIME';

        jobs.push({
          sourceName: 'JSearch US',
          title: (item.job_title || 'Open Position').trim().slice(0, 140),
          companyName: (item.employer_name || 'US Employer').trim().slice(0, 120),
          companyLogoUrl: sanitizeExternalHttpUrl(item.employer_logo),
          location: cleanLoc,
          workMode: isRemote ? 'remote' : 'onsite',
          employmentType: empType,
          salaryRange: salary,
          description: plainDesc,
          requiredSkills: [],
          externalApplyUrl: applyUrl,
        });
      }
    } catch {
      // continue
    }
  }

  return { source: 'JSearch US', jobs, rejectedNonUs };
}

// 6. UNIVERSAL PARTNER CPC / XML & JSON BACKFILL FEEDS (Talent.com, Talroo, Appcast, WhatJobs, Jora)
async function fetchPartnerBackfillFeeds(
  env: RuntimeEnv,
  cfg: SyndicationConfig
): Promise<ConnectorResult> {
  const jobs: CandidateFeedJob[] = [];
  let rejectedNonUs = 0;
  if (!cfg.enablePartnerFeedsUs) {
    return { source: 'Partner Feeds US', jobs, rejectedNonUs };
  }

  const rawUrls = [
    env.talentComFeedUrl,
    ...parseList(env.partnerFeedUrls, /[,;\n]+/),
    ...parseList(cfg.partnerFeedUrlsCsv, /[,;\n]+/),
  ].filter(Boolean);

  const uniqueUrls = Array.from(new Set(rawUrls))
    .map((u) => sanitizeExternalHttpUrl(u))
    .filter((u): u is string => Boolean(u))
    .slice(0, 6);

  if (uniqueUrls.length === 0) {
    return { source: 'Partner Feeds US', jobs, rejectedNonUs };
  }

  for (const feedUrl of uniqueUrls) {
    try {
      const headers: Record<string, string> = {
        Accept: 'application/json, application/xml, text/xml, */*',
        'User-Agent': 'TalentStack-US-FeedSync/2.3',
      };
      if (env.talentComApiKey && /talent\.com/i.test(feedUrl)) {
        headers.Authorization = `Bearer ${env.talentComApiKey}`;
      }

      const res = await fetch(feedUrl, { headers });
      if (!res.ok) continue;

      const text = await res.text();
      const trimmed = text.trim();
      const hostLabel = new URL(feedUrl).hostname.replace(/^www\./, '').split('.')[0] || 'Partner';
      const sourceLabel = `Partner (${titleCaseSlug(hostLabel)})`;

      if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
        const parsed = JSON.parse(trimmed) as
          | Array<Record<string, unknown>>
          | {
              jobs?: Array<Record<string, unknown>>;
              results?: Array<Record<string, unknown>>;
              data?: Array<Record<string, unknown>>;
            };

        const items = Array.isArray(parsed)
          ? parsed
          : parsed.jobs || parsed.results || parsed.data || [];

        for (const row of items.slice(0, 40)) {
          let rawLink = String(row.url ?? row.apply_url ?? row.link ?? row.redirect_url ?? '');
          if (rawLink && env.talentComPublisherId && /talent\.com/i.test(feedUrl)) {
            const sep = rawLink.includes('?') ? '&' : '?';
            rawLink = `${rawLink}${sep}publisher=${encodeURIComponent(env.talentComPublisherId)}`;
          }
          const applyUrl = sanitizeExternalHttpUrl(rawLink);
          if (!applyUrl) continue;

          const city = String(row.city || '').trim();
          const state = String(row.state || '').trim();
          const locCandidate =
            String(row.location || '').trim() ||
            [city, state].filter(Boolean).join(', ');
          const rawSalary = row.salary ? String(row.salary).trim() : null;

          const cleanLoc = normalizeUsJobLocation(locCandidate, false, rawSalary);
          if (!cleanLoc) {
            rejectedNonUs++;
            continue;
          }

          const isRemote = /remote/i.test(cleanLoc);
          if (isRemote && !cfg.allowUsRemote) continue;

          const plainDesc = stripHtmlToText(
            String(row.description ?? row.snippet ?? row.content ?? '')
          ).slice(0, 4500);
          if (plainDesc.length < 30) continue;

          jobs.push({
            sourceName: sourceLabel,
            title: stripHtmlToText(String(row.title ?? row.name ?? 'Open Role')).slice(0, 140),
            companyName: String(row.company ?? row.company_name ?? 'US Employer')
              .trim()
              .slice(0, 120),
            companyLogoUrl: sanitizeExternalHttpUrl(
              typeof row.logo === 'string' ? row.logo : null
            ),
            location: cleanLoc,
            workMode: isRemote ? 'remote' : 'onsite',
            employmentType: 'FULL_TIME',
            salaryRange: rawSalary,
            description: plainDesc,
            requiredSkills: [],
            externalApplyUrl: applyUrl,
          });
        }
      } else {
        // Parse standard <job>...</job> or <item>...</item> XML partner feeds
        const blocks =
          trimmed.match(/<job\b[\s\S]*?<\/job>/gi) ||
          trimmed.match(/<item\b[\s\S]*?<\/item>/gi) ||
          [];

        for (const block of blocks.slice(0, 45)) {
          let rawLink = extractXmlTag(block, ['url', 'apply_url', 'applyurl', 'link']);
          if (rawLink && env.talentComPublisherId && /talent\.com/i.test(feedUrl)) {
            const sep = rawLink.includes('?') ? '&' : '?';
            rawLink = `${rawLink}${sep}publisher=${encodeURIComponent(env.talentComPublisherId)}`;
          }
          const applyUrl = sanitizeExternalHttpUrl(rawLink);
          if (!applyUrl) continue;

          const country = extractXmlTag(block, ['country']);
          if (country && !/^(us|usa|united states)$/i.test(country.trim())) {
            rejectedNonUs++;
            continue;
          }

          const city = extractXmlTag(block, ['city']);
          const state = extractXmlTag(block, ['state', 'region']);
          const rawLocation =
            extractXmlTag(block, ['location']) ||
            [city, state, country].filter(Boolean).join(', ');
          const rawSalary = extractXmlTag(block, ['salary']) || null;

          const cleanLoc = normalizeUsJobLocation(rawLocation, false, rawSalary);
          if (!cleanLoc) {
            rejectedNonUs++;
            continue;
          }

          const isRemote =
            /remote/i.test(cleanLoc) ||
            /remote/i.test(extractXmlTag(block, ['remotetype', 'workplace']));
          if (isRemote && !cfg.allowUsRemote) continue;

          const title = stripHtmlToText(extractXmlTag(block, ['title', 'name'])).slice(0, 140);
          const company = extractXmlTag(block, ['company', 'employer', 'sourcename']).slice(0, 120);
          const plainDesc = stripHtmlToText(
            extractXmlTag(block, ['description', 'content', 'summary'])
          ).slice(0, 4500);

          if (!title || plainDesc.length < 30) continue;

          jobs.push({
            sourceName: sourceLabel,
            title,
            companyName: company || 'US Employer',
            companyLogoUrl: sanitizeExternalHttpUrl(extractXmlTag(block, ['logo'])),
            location: cleanLoc,
            workMode: isRemote ? 'remote' : 'onsite',
            employmentType: /part/i.test(extractXmlTag(block, ['jobtype']))
              ? 'PART_TIME'
              : 'FULL_TIME',
            salaryRange: rawSalary,
            description: plainDesc,
            requiredSkills: [],
            externalApplyUrl: applyUrl,
          });
        }
      }
    } catch {
      // continue next partner feed
    }
  }

  return { source: 'Partner Feeds US', jobs, rejectedNonUs };
}

// 7. DIRECT US EMPLOYER ATS: GREENHOUSE PUBLIC BOARDS (No API Key Required)
async function fetchGreenhouseUsBoards(
  cfg: SyndicationConfig,
  keywords: string[]
): Promise<ConnectorResult> {
  const jobs: CandidateFeedJob[] = [];
  let rejectedNonUs = 0;
  if (!cfg.enableGreenhouseUs) {
    return { source: 'Greenhouse ATS', jobs, rejectedNonUs };
  }

  const slugs = parseList(cfg.greenhouseBoardsCsv, /[,;\s]+/).slice(0, 8);
  for (const slug of slugs) {
    const cleanSlug = slug.replace(/[^a-zA-Z0-9_-]/g, '');
    if (!cleanSlug) continue;

    try {
      const res = await fetch(
        `https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(cleanSlug)}/jobs?content=true`,
        { headers: { Accept: 'application/json' } }
      );
      if (!res.ok) continue;

      const data = (await res.json()) as {
        jobs?: Array<{
          title?: string;
          absolute_url?: string;
          location?: { name?: string };
          content?: string;
          departments?: Array<{ name?: string }>;
        }>;
      };

      const companyDisplay = titleCaseSlug(cleanSlug);
      let perCompanyAdded = 0;

      for (const item of data.jobs || []) {
        if (perCompanyAdded >= 5) break;
        const applyUrl = sanitizeExternalHttpUrl(item.absolute_url);
        if (!applyUrl) continue;

        const cleanLoc = normalizeUsJobLocation(item.location?.name || '', false);
        if (!cleanLoc) {
          rejectedNonUs++;
          continue;
        }

        const isRemote = /remote/i.test(`${item.title || ''} ${cleanLoc}`);
        if (isRemote && !cfg.allowUsRemote) continue;

        const depts = (item.departments || [])
          .map((d) => (d.name || '').trim())
          .filter(Boolean)
          .slice(0, 3);

        if (
          perCompanyAdded >= 2 &&
          !matchesKeywords(`${item.title || ''} ${depts.join(' ')}`, keywords)
        ) {
          continue;
        }

        const plainDesc = stripHtmlToText(decodeHtmlEntities(item.content || '')).slice(0, 4500);
        if (plainDesc.length < 40) continue;

        jobs.push({
          sourceName: 'Greenhouse ATS',
          title: (item.title || 'Open Position').trim().slice(0, 140),
          companyName: companyDisplay,
          companyLogoUrl: null,
          location: cleanLoc,
          workMode: isRemote ? 'remote' : 'onsite',
          employmentType: 'FULL_TIME',
          salaryRange: null,
          description: plainDesc,
          requiredSkills: depts,
          externalApplyUrl: applyUrl,
        });
        perCompanyAdded++;
      }
    } catch {
      // continue next Greenhouse board
    }
  }

  return { source: 'Greenhouse ATS', jobs, rejectedNonUs };
}

// 8. DIRECT US EMPLOYER ATS: LEVER PUBLIC POSTINGS (No API Key Required)
async function fetchLeverUsSites(
  cfg: SyndicationConfig,
  keywords: string[]
): Promise<ConnectorResult> {
  const jobs: CandidateFeedJob[] = [];
  let rejectedNonUs = 0;
  if (!cfg.enableLeverUs) {
    return { source: 'Lever ATS', jobs, rejectedNonUs };
  }

  const sites = parseList(cfg.leverSitesCsv, /[,;\s]+/).slice(0, 8);
  for (const site of sites) {
    const cleanSite = site.replace(/[^a-zA-Z0-9_-]/g, '');
    if (!cleanSite) continue;

    try {
      const res = await fetch(
        `https://api.lever.co/v0/postings/${encodeURIComponent(cleanSite)}?mode=json`,
        { headers: { Accept: 'application/json' } }
      );
      if (!res.ok) continue;

      const list = (await res.json()) as Array<{
        text?: string;
        hostedUrl?: string;
        applyUrl?: string;
        descriptionPlain?: string;
        description?: string;
        workplaceType?: string;
        categories?: {
          location?: string;
          team?: string;
          commitment?: string;
        };
        salaryRange?: {
          min?: number;
          max?: number;
          currency?: string;
          interval?: string;
        };
      }>;

      if (!Array.isArray(list)) continue;
      const companyDisplay = titleCaseSlug(cleanSite);
      let perCompanyAdded = 0;

      for (const item of list) {
        if (perCompanyAdded >= 5) break;
        const applyUrl = sanitizeExternalHttpUrl(item.hostedUrl || item.applyUrl);
        if (!applyUrl) continue;

        if (item.salaryRange?.currency && item.salaryRange.currency.toUpperCase() !== 'USD') {
          rejectedNonUs++;
          continue;
        }

        const salary =
          item.salaryRange?.min && item.salaryRange?.max
            ? `$${Math.round(item.salaryRange.min).toLocaleString()}–$${Math.round(item.salaryRange.max).toLocaleString()}${
                /hour/i.test(item.salaryRange.interval || '') ? '/hr' : '/yr'
              }`
            : null;

        const cleanLoc = normalizeUsJobLocation(item.categories?.location || '', false, salary);
        if (!cleanLoc) {
          rejectedNonUs++;
          continue;
        }

        const wp = (item.workplaceType || '').toLowerCase();
        const isRemote = wp === 'remote' || /remote/i.test(cleanLoc);
        if (isRemote && !cfg.allowUsRemote) continue;

        const team = item.categories?.team ? [item.categories.team] : [];
        if (
          perCompanyAdded >= 2 &&
          !matchesKeywords(`${item.text || ''} ${team.join(' ')}`, keywords)
        ) {
          continue;
        }

        const plainDesc = (
          item.descriptionPlain || stripHtmlToText(item.description || '')
        ).slice(0, 4500);
        if (plainDesc.length < 40) continue;

        jobs.push({
          sourceName: 'Lever ATS',
          title: (item.text || 'Open Position').trim().slice(0, 140),
          companyName: companyDisplay,
          companyLogoUrl: null,
          location: cleanLoc,
          workMode: isRemote ? 'remote' : wp === 'hybrid' ? 'hybrid' : 'onsite',
          employmentType: /part/i.test(item.categories?.commitment || '')
            ? 'PART_TIME'
            : 'FULL_TIME',
          salaryRange: salary,
          description: plainDesc,
          requiredSkills: team,
          externalApplyUrl: applyUrl,
        });
        perCompanyAdded++;
      }
    } catch {
      // continue next Lever site
    }
  }

  return { source: 'Lever ATS', jobs, rejectedNonUs };
}

// 9. DIRECT US EMPLOYER ATS: ASHBY PUBLIC JOB BOARDS (No API Key Required)
async function fetchAshbyUsBoards(
  cfg: SyndicationConfig,
  keywords: string[]
): Promise<ConnectorResult> {
  const jobs: CandidateFeedJob[] = [];
  let rejectedNonUs = 0;
  if (!cfg.enableAshbyUs) {
    return { source: 'Ashby ATS', jobs, rejectedNonUs };
  }

  const boards = parseList(cfg.ashbyBoardsCsv, /[,;\s]+/).slice(0, 8);
  for (const board of boards) {
    const cleanBoard = board.replace(/[^a-zA-Z0-9._-]/g, '');
    if (!cleanBoard) continue;

    try {
      const res = await fetch(
        `https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(cleanBoard)}?includeCompensation=true`,
        { headers: { Accept: 'application/json' } }
      );
      if (!res.ok) continue;

      const data = (await res.json()) as {
        jobs?: Array<{
          title?: string;
          location?: string;
          workplaceType?: string;
          employmentType?: string;
          descriptionPlain?: string;
          descriptionHtml?: string;
          applyUrl?: string;
          jobUrl?: string;
          isListed?: boolean;
          department?: string;
          address?: {
            postalAddress?: {
              addressLocality?: string;
              addressRegion?: string;
              addressCountry?: string;
            };
          };
          compensation?: {
            compensationTierSummary?: string;
          };
        }>;
      };

      const companyDisplay = titleCaseSlug(cleanBoard);
      let perCompanyAdded = 0;

      for (const item of data.jobs || []) {
        if (perCompanyAdded >= 5) break;
        if (item.isListed === false) continue;

        const applyUrl = sanitizeExternalHttpUrl(item.applyUrl || item.jobUrl);
        if (!applyUrl) continue;

        const postal = item.address?.postalAddress;
        if (
          postal?.addressCountry &&
          !/^(us|usa|united states)$/i.test(postal.addressCountry.trim())
        ) {
          rejectedNonUs++;
          continue;
        }

        const rawLoc =
          postal?.addressLocality && postal?.addressRegion
            ? `${postal.addressLocality}, ${postal.addressRegion}`
            : item.location || '';

        const salary = item.compensation?.compensationTierSummary?.trim() || null;
        const cleanLoc = normalizeUsJobLocation(rawLoc, false, salary);
        if (!cleanLoc) {
          rejectedNonUs++;
          continue;
        }

        const wp = (item.workplaceType || '').toLowerCase();
        const isRemote = wp === 'remote' || /remote/i.test(cleanLoc);
        if (isRemote && !cfg.allowUsRemote) continue;

        const dept = item.department ? [item.department] : [];
        if (
          perCompanyAdded >= 2 &&
          !matchesKeywords(`${item.title || ''} ${dept.join(' ')}`, keywords)
        ) {
          continue;
        }

        const plainDesc = (
          item.descriptionPlain || stripHtmlToText(item.descriptionHtml || '')
        ).slice(0, 4500);
        if (plainDesc.length < 40) continue;

        jobs.push({
          sourceName: 'Ashby ATS',
          title: (item.title || 'Open Position').trim().slice(0, 140),
          companyName: companyDisplay,
          companyLogoUrl: null,
          location: cleanLoc,
          workMode: isRemote ? 'remote' : wp === 'hybrid' ? 'hybrid' : 'onsite',
          employmentType: /part/i.test(item.employmentType || '')
            ? 'PART_TIME'
            : /contract/i.test(item.employmentType || '')
              ? 'CONTRACTOR'
              : 'FULL_TIME',
          salaryRange: salary,
          description: plainDesc,
          requiredSkills: dept,
          externalApplyUrl: applyUrl,
        });
        perCompanyAdded++;
      }
    } catch {
      // continue next Ashby board
    }
  }

  return { source: 'Ashby ATS', jobs, rejectedNonUs };
}

// 10. THE MUSE US CORPORATE FEED
async function fetchTheMuseUs(
  env: RuntimeEnv,
  cfg: SyndicationConfig,
  locations: string[],
  keywords: string[]
): Promise<ConnectorResult> {
  const jobs: CandidateFeedJob[] = [];
  let rejectedNonUs = 0;
  if (!cfg.enableTheMuseUs) return { source: 'The Muse US', jobs, rejectedNonUs };

  try {
    const url = new URL('https://www.themuse.com/api/public/jobs');
    url.searchParams.set('page', '1');
    if (env.theMuseApiKey) url.searchParams.set('api_key', env.theMuseApiKey);
    for (const loc of locations.filter((l) => l.includes(',')).slice(0, 4)) {
      url.searchParams.append('location', loc);
    }

    const res = await fetch(url.toString(), {
      headers: { Accept: 'application/json', 'User-Agent': 'TalentStack-US-Sync/2.3' },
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
      const broadUrl = new URL('https://www.themuse.com/api/public/jobs?page=1');
      if (env.theMuseApiKey) broadUrl.searchParams.set('api_key', env.theMuseApiKey);
      const broadRes = await fetch(broadUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'TalentStack-US-Sync/2.3' },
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
  return { source: 'The Muse US', jobs, rejectedNonUs };
}

// 11. REMOTIVE STRICT US-ONLY REMOTE FEED
async function fetchRemotiveUsOnly(
  cfg: SyndicationConfig,
  keywords: string[]
): Promise<ConnectorResult> {
  const jobs: CandidateFeedJob[] = [];
  let rejectedNonUs = 0;
  if (!cfg.enableRemotiveUs || !cfg.allowUsRemote) {
    return { source: 'Remotive US-Only', jobs, rejectedNonUs };
  }

  try {
    const res = await fetch('https://remotive.com/api/remote-jobs?limit=80', {
      headers: { Accept: 'application/json', 'User-Agent': 'TalentStack-US-Sync/2.3' },
    });
    if (!res.ok) return { source: 'Remotive US-Only', jobs, rejectedNonUs };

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
  return { source: 'Remotive US-Only', jobs, rejectedNonUs };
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
          {
            error:
              'Unauthorized: Only the platform owner or SYNC_SECRET may run job syndication.',
          },
          { status: 401 }
        );
      }
      actorEmail = ctx.email;
    }

    if (!env.supabaseUrl || !env.supabaseServiceRoleKey) {
      return NextResponse.json(
        { error: 'Missing Supabase service credentials.' },
        { status: 500 }
      );
    }

    const adminDb = createClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
      auth: { persistSession: false },
    });

    const cfg = await loadSyndicationConfig(env);
    const limitParam = Number(reqUrl.searchParams.get('limit') || 0);
    const maxToInsert = limitParam > 0 ? Math.min(80, limitParam) : cfg.maxJobsPerSync;

    // 1. Purge any existing non-US external jobs in Supabase
    let purgedNonUsCount = 0;
    const { data: existingExternal } = await adminDb
      .from('jobs')
      .select('id, title, company_name, location, salary_range, external_apply_url, external_url')
      .eq('is_external', true)
      .limit(1200);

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

    // 2. Build US+ Target Cities: combine active Candidate & Employer nearby cities + US seed cities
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
          for (const nb of nearby) dynamicUserCities.push(nb.label);
        }
      }
    }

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
    const clientIp =
      req.headers.get('cf-connecting-ip') ||
      req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      '1.1.1.1';

    // 3. Execute ALL 11 US-Only Inbound Connectors in One Parallel Sweep!
    const results = await Promise.all([
      fetchJoobleUs(env, cfg, locations, keywords),
      fetchAdzunaUs(env, cfg, locations, keywords),
      fetchUsajobs(env, cfg, locations, keywords),
      fetchCareerjetUs(env, cfg, locations, keywords, clientIp),
      fetchJsearchUs(env, cfg, locations, keywords),
      fetchPartnerBackfillFeeds(env, cfg),
      fetchGreenhouseUsBoards(cfg, keywords),
      fetchLeverUsSites(cfg, keywords),
      fetchAshbyUsBoards(cfg, keywords),
      fetchTheMuseUs(env, cfg, locations, keywords),
      fetchRemotiveUsOnly(cfg, keywords),
    ]);

    const rejectedNonUsCount = results.reduce((sum, r) => sum + r.rejectedNonUs, 0);
    const fetchedBySource: Record<string, number> = {};
    for (const r of results) {
      if (r.jobs.length > 0) fetchedBySource[r.source] = r.jobs.length;
    }

    // Round-robin interleave across active connectors so one large feed never crowds out others
    const pooled: CandidateFeedJob[] = [];
    const maxLen = Math.max(0, ...results.map((r) => r.jobs.length));
    for (let i = 0; i < maxLen; i++) {
      for (const r of results) {
        if (r.jobs[i]) pooled.push(r.jobs[i]);
      }
    }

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
      metadata: { insertedBySource, fetchedBySource, rejectedNonUsCount, purgedNonUsCount },
    });

    return NextResponse.json({
      ok: true,
      strictUsaOnly: true,
      activeTargetCities: locations.slice(0, 12),
      inserted: insertedCount,
      insertedBySource,
      fetchedBySource,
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
