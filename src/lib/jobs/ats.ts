import { normalizeUsJobLocation, stripHtmlToText } from '@/lib/jobs/usa';
import { sanitizeExternalHttpUrl } from '@/lib/security/tokens';

export interface AtsHarvestedJob {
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

export interface AtsBoardDiagnostic {
  provider: 'greenhouse' | 'lever' | 'ashby';
  slug: string;
  companyName: string;
  ok: boolean;
  httpStatus: number;
  totalFetched: number;
  usEligible: number;
  sampleLocations: string[];
  error?: string;
}

export interface AtsHarvestResult {
  source: string;
  jobs: AtsHarvestedJob[];
  rejectedNonUs: number;
  diagnostics: AtsBoardDiagnostic[];
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/g, '&');
}

function titleCaseSlug(slug: string): string {
  return slug
    .replace(/[-_.]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();
}

function matchesKeywordFilter(text: string, keywords: string[]): boolean {
  if (keywords.length === 0) return true;
  const lower = text.toLowerCase();
  return keywords.some((kw) => lower.includes(kw.toLowerCase()));
}

/**
 * Accepts bare slugs ("cloudflare", "texasairsystems"), prefixed tokens ("greenhouse:spacex"),
 * or full Greenhouse URLs ("https://boards.greenhouse.io/aclunj",
 * "https://job-boards.greenhouse.io/roku/jobs/8357002",
 * "https://boards-api.greenhouse.io/v1/boards/datadog/jobs").
 */
export function parseGreenhouseBoardSlugs(rawInput: string): string[] {
  const tokens = rawInput
    .split(/[,;\n\s]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const seen = new Set<string>();
  const out: string[] = [];

  for (const raw of tokens) {
    let candidate = raw.replace(/^greenhouse:/i, '').trim();

    if (/^https?:\/\//i.test(candidate) || candidate.includes('greenhouse.io')) {
      const normalizedUrl = /^https?:\/\//i.test(candidate)
        ? candidate
        : `https://${candidate}`;
      try {
        const parsed = new URL(normalizedUrl);
        const parts = parsed.pathname.split('/').filter(Boolean);
        // Handle /v1/boards/{token}/... vs /{token}/jobs/... vs /embed/job_board?for={token}
        const forParam = parsed.searchParams.get('for');
        if (forParam) {
          candidate = forParam;
        } else if (parts[0] === 'v1' && parts[1] === 'boards' && parts[2]) {
          candidate = parts[2];
        } else if (parts[0] && parts[0] !== 'embed') {
          candidate = parts[0];
        }
      } catch {
        // fallback to regex cleanup below
      }
    }

    const cleaned = candidate.replace(/[^a-zA-Z0-9_-]/g, '').toLowerCase();
    if (cleaned && !seen.has(cleaned)) {
      seen.add(cleaned);
      out.push(cleaned);
    }
  }

  return out;
}

/**
 * Accepts bare Lever site slugs ("palantir", "coalfire"), prefixed tokens ("lever:provectus"),
 * or full Lever URLs ("https://jobs.lever.co/palantir",
 * "https://jobs.lever.co/provectus/00cf447c-...",
 * "https://api.lever.co/v0/postings/coalfire?mode=json").
 */
export function parseLeverSiteSlugs(rawInput: string): string[] {
  const tokens = rawInput
    .split(/[,;\n\s]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const seen = new Set<string>();
  const out: string[] = [];

  for (const raw of tokens) {
    let candidate = raw.replace(/^lever:/i, '').trim();

    if (/^https?:\/\//i.test(candidate) || candidate.includes('lever.co')) {
      const normalizedUrl = /^https?:\/\//i.test(candidate)
        ? candidate
        : `https://${candidate}`;
      try {
        const parsed = new URL(normalizedUrl);
        const parts = parsed.pathname.split('/').filter(Boolean);
        // Handle /v0/postings/{site} vs /{site}/{postingId}
        if (parts[0] === 'v0' && parts[1] === 'postings' && parts[2]) {
          candidate = parts[2];
        } else if (parts[0]) {
          candidate = parts[0];
        }
      } catch {
        // fallback below
      }
    }

    const cleaned = candidate.replace(/[^a-zA-Z0-9_-]/g, '').toLowerCase();
    if (cleaned && !seen.has(cleaned)) {
      seen.add(cleaned);
      out.push(cleaned);
    }
  }

  return out;
}

/**
 * Accepts bare Ashby slugs ("ramp", "linear") or full jobs.ashbyhq.com/{slug} URLs.
 */
export function parseAshbyBoardSlugs(rawInput: string): string[] {
  const tokens = rawInput
    .split(/[,;\n\s]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const seen = new Set<string>();
  const out: string[] = [];

  for (const raw of tokens) {
    let candidate = raw.replace(/^ashby:/i, '').trim();

    if (/^https?:\/\//i.test(candidate) || candidate.includes('ashbyhq.com')) {
      const normalizedUrl = /^https?:\/\//i.test(candidate)
        ? candidate
        : `https://${candidate}`;
      try {
        const parsed = new URL(normalizedUrl);
        const parts = parsed.pathname.split('/').filter(Boolean);
        if (parts[0] === 'posting-api' && parts[1] === 'job-board' && parts[2]) {
          candidate = parts[2];
        } else if (parts[0]) {
          candidate = parts[0];
        }
      } catch {
        // fallback
      }
    }

    const cleaned = candidate.replace(/[^a-zA-Z0-9._-]/g, '').toLowerCase();
    if (cleaned && !seen.has(cleaned)) {
      seen.add(cleaned);
      out.push(cleaned);
    }
  }

  return out;
}

interface GreenhousePayRange {
  min_cents?: number | null;
  max_cents?: number | null;
  currency_type?: string | null;
  title?: string | null;
}

function extractGreenhouseUsdSalary(
  payRanges: GreenhousePayRange[] | undefined,
  plainText: string
): string | null {
  if (Array.isArray(payRanges) && payRanges.length > 0) {
    const usdRange = payRanges.find(
      (r) => !r.currency_type || r.currency_type.toUpperCase() === 'USD'
    );
    if (usdRange && usdRange.min_cents && usdRange.max_cents) {
      const minDollars = Math.round(usdRange.min_cents / 100);
      const maxDollars = Math.round(usdRange.max_cents / 100);
      if (minDollars > 0 && maxDollars >= minDollars) {
        const unit = maxDollars < 350 ? '/hr' : '/yr';
        return `$${minDollars.toLocaleString()}–$${maxDollars.toLocaleString()}${unit}`;
      }
    }
  }

  // Fallback: detect explicit USD salary range disclosed in pay-transparency text block
  const rangeMatch = plainText.match(
    /\$\s*(\d{2,3}(?:,\d{3})+|\d{2,3}(?:\.\d{2})?)\s*(?:USD)?\s*(?:-|–|—|to)\s*\$\s*(\d{2,3}(?:,\d{3})+|\d{2,3}(?:\.\d{2})?)\s*(?:USD)?\s*(per\s+hour|\/\s*hr|hourly|per\s+year|\/\s*yr|annually)?/i
  );
  if (rangeMatch) {
    const rawMin = Number(rangeMatch[1].replace(/,/g, ''));
    const rawMax = Number(rangeMatch[2].replace(/,/g, ''));
    if (!Number.isNaN(rawMin) && !Number.isNaN(rawMax) && rawMin > 10 && rawMax >= rawMin) {
      const isHourly =
        Boolean(rangeMatch[3] && /hour|hr/i.test(rangeMatch[3])) || rawMax < 350;
      return `$${Math.round(rawMin).toLocaleString()}–$${Math.round(rawMax).toLocaleString()}${
        isHourly ? '/hr' : '/yr'
      }`;
    }
  }

  return null;
}

/**
 * Direct Greenhouse Job Board API Harvester (boards-api.greenhouse.io/v1/boards/{token}/jobs?content=true)
 */
export async function harvestGreenhouseUsBoards(params: {
  boardsCsv: string;
  allowUsRemote: boolean;
  keywords: string[];
  maxPerCompany?: number;
  maxBoards?: number;
}): Promise<AtsHarvestResult> {
  const jobs: AtsHarvestedJob[] = [];
  const diagnostics: AtsBoardDiagnostic[] = [];
  let rejectedNonUs = 0;

  const slugs = parseGreenhouseBoardSlugs(params.boardsCsv).slice(0, params.maxBoards ?? 12);
  const maxPerCo = params.maxPerCompany ?? 6;

  await Promise.all(
    slugs.map(async (slug) => {
      let companyDisplay = titleCaseSlug(slug);
      try {
        const [boardInfoRes, jobsRes] = await Promise.all([
          fetch(`https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(slug)}`, {
            headers: { Accept: 'application/json' },
          }).catch(() => null),
          fetch(
            `https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(slug)}/jobs?content=true`,
            { headers: { Accept: 'application/json' } }
          ),
        ]);

        if (boardInfoRes && boardInfoRes.ok) {
          const infoJson = (await boardInfoRes.json().catch(() => ({}))) as { name?: string };
          if (infoJson.name && infoJson.name.trim()) {
            companyDisplay = infoJson.name.trim().slice(0, 120);
          }
        }

        if (!jobsRes.ok) {
          diagnostics.push({
            provider: 'greenhouse',
            slug,
            companyName: companyDisplay,
            ok: false,
            httpStatus: jobsRes.status,
            totalFetched: 0,
            usEligible: 0,
            sampleLocations: [],
            error: `Greenhouse HTTP ${jobsRes.status}`,
          });
          return;
        }

        const data = (await jobsRes.json()) as {
          jobs?: Array<{
            title?: string;
            absolute_url?: string;
            location?: { name?: string };
            offices?: Array<{ name?: string; location?: string | null }>;
            content?: string;
            departments?: Array<{ name?: string }>;
            pay_input_ranges?: GreenhousePayRange[];
          }>;
        };

        const rawJobs = data.jobs || [];
        let usEligibleForBoard = 0;
        let addedForBoard = 0;
        const sampleLocations: string[] = [];

        for (const item of rawJobs) {
          const applyUrl = sanitizeExternalHttpUrl(item.absolute_url);
          if (!applyUrl) continue;

          // Check primary location.name, then fallback to offices[].location / offices[].name
          const candidateLocations: string[] = [];
          if (item.location?.name) candidateLocations.push(item.location.name);
          for (const off of item.offices || []) {
            if (off.location) candidateLocations.push(off.location);
            if (off.name) candidateLocations.push(off.name);
          }

          const cleanLoc = candidateLocations
            .map((locStr) => normalizeUsJobLocation(locStr, false))
            .find((val): val is string => Boolean(val));

          if (!cleanLoc) {
            rejectedNonUs++;
            continue;
          }

          const isRemote = /remote/i.test(`${item.title || ''} ${cleanLoc}`);
          if (isRemote && !params.allowUsRemote) continue;

          usEligibleForBoard++;
          if (sampleLocations.length < 3 && !sampleLocations.includes(cleanLoc)) {
            sampleLocations.push(cleanLoc);
          }

          if (addedForBoard >= maxPerCo) continue;

          const depts = (item.departments || [])
            .map((d) => (d.name || '').trim())
            .filter(Boolean)
            .slice(0, 4);

          if (
            addedForBoard >= 2 &&
            !matchesKeywordFilter(`${item.title || ''} ${depts.join(' ')}`, params.keywords)
          ) {
            continue;
          }

          const decodedHtml = decodeHtmlEntities(item.content || '');
          const plainDesc = stripHtmlToText(decodedHtml).slice(0, 4500);
          if (plainDesc.length < 40) continue;

          const salary = extractGreenhouseUsdSalary(item.pay_input_ranges, plainDesc);
          const workMode: 'onsite' | 'hybrid' | 'remote' = isRemote
            ? 'remote'
            : /hybrid/i.test(`${item.title || ''} ${cleanLoc}`)
              ? 'hybrid'
              : 'onsite';

          jobs.push({
            sourceName: 'Greenhouse ATS',
            title: (item.title || 'Open Position').trim().slice(0, 140),
            companyName: companyDisplay,
            companyLogoUrl: null,
            location: cleanLoc,
            workMode,
            employmentType: /part[- ]time/i.test(item.title || '') ? 'PART_TIME' : 'FULL_TIME',
            salaryRange: salary,
            description: plainDesc,
            requiredSkills: depts,
            externalApplyUrl: applyUrl,
          });
          addedForBoard++;
        }

        diagnostics.push({
          provider: 'greenhouse',
          slug,
          companyName: companyDisplay,
          ok: true,
          httpStatus: 200,
          totalFetched: rawJobs.length,
          usEligible: usEligibleForBoard,
          sampleLocations,
        });
      } catch (err: unknown) {
        diagnostics.push({
          provider: 'greenhouse',
          slug,
          companyName: companyDisplay,
          ok: false,
          httpStatus: 0,
          totalFetched: 0,
          usEligible: 0,
          sampleLocations: [],
          error: err instanceof Error ? err.message : 'Network error',
        });
      }
    })
  );

  return { source: 'Greenhouse ATS', jobs, rejectedNonUs, diagnostics };
}

/**
 * Direct Lever Postings REST API Harvester (api.lever.co/v0/postings/{site}?mode=json)
 */
export async function harvestLeverUsSites(params: {
  sitesCsv: string;
  allowUsRemote: boolean;
  keywords: string[];
  maxPerCompany?: number;
  maxSites?: number;
}): Promise<AtsHarvestResult> {
  const jobs: AtsHarvestedJob[] = [];
  const diagnostics: AtsBoardDiagnostic[] = [];
  let rejectedNonUs = 0;

  const sites = parseLeverSiteSlugs(params.sitesCsv).slice(0, params.maxSites ?? 12);
  const maxPerCo = params.maxPerCompany ?? 6;

  await Promise.all(
    sites.map(async (site) => {
      const companyDisplay = titleCaseSlug(site);
      try {
        const res = await fetch(
          `https://api.lever.co/v0/postings/${encodeURIComponent(site)}?mode=json&limit=40`,
          { headers: { Accept: 'application/json' } }
        );

        if (!res.ok) {
          diagnostics.push({
            provider: 'lever',
            slug: site,
            companyName: companyDisplay,
            ok: false,
            httpStatus: res.status,
            totalFetched: 0,
            usEligible: 0,
            sampleLocations: [],
            error: `Lever HTTP ${res.status}`,
          });
          return;
        }

        const list = (await res.json()) as Array<{
          text?: string;
          hostedUrl?: string;
          applyUrl?: string;
          descriptionPlain?: string;
          description?: string;
          additionalPlain?: string;
          salaryDescriptionPlain?: string;
          lists?: Array<{ text?: string; content?: string }>;
          workplaceType?: string;
          country?: string;
          categories?: {
            location?: string;
            allLocations?: string[];
            team?: string;
            department?: string;
            commitment?: string;
          };
          salaryRange?: {
            min?: number;
            max?: number;
            currency?: string;
            interval?: string;
          };
        }>;

        if (!Array.isArray(list)) {
          diagnostics.push({
            provider: 'lever',
            slug: site,
            companyName: companyDisplay,
            ok: false,
            httpStatus: 200,
            totalFetched: 0,
            usEligible: 0,
            sampleLocations: [],
            error: 'Unexpected non-array JSON payload',
          });
          return;
        }

        let usEligibleForSite = 0;
        let addedForSite = 0;
        const sampleLocations: string[] = [];

        for (const item of list) {
          const applyUrl = sanitizeExternalHttpUrl(item.hostedUrl || item.applyUrl);
          if (!applyUrl) continue;

          if (item.country && !/^(us|usa|united states)$/i.test(item.country.trim())) {
            rejectedNonUs++;
            continue;
          }

          if (
            item.salaryRange?.currency &&
            item.salaryRange.currency.toUpperCase() !== 'USD'
          ) {
            rejectedNonUs++;
            continue;
          }

          let salary: string | null = null;
          if (item.salaryRange?.min && item.salaryRange?.max) {
            const suffix = /hour/i.test(item.salaryRange.interval || '') ? '/hr' : '/yr';
            salary = `$${Math.round(item.salaryRange.min).toLocaleString()}–$${Math.round(
              item.salaryRange.max
            ).toLocaleString()}${suffix}`;
          } else if (item.salaryDescriptionPlain) {
            salary = extractGreenhouseUsdSalary(undefined, item.salaryDescriptionPlain);
          }

          const locCandidates: string[] = [];
          if (item.categories?.location) locCandidates.push(item.categories.location);
          if (Array.isArray(item.categories?.allLocations)) {
            locCandidates.push(...item.categories!.allLocations!);
          }
          if (item.country && /^(us|usa|united states)$/i.test(item.country.trim())) {
            locCandidates.push('United States');
          }

          const cleanLoc = locCandidates
            .map((locStr) => normalizeUsJobLocation(locStr, false, salary))
            .find((val): val is string => Boolean(val));

          if (!cleanLoc) {
            rejectedNonUs++;
            continue;
          }

          const wp = (item.workplaceType || '').toLowerCase();
          const isRemote = wp === 'remote' || /remote/i.test(cleanLoc);
          if (isRemote && !params.allowUsRemote) continue;

          usEligibleForSite++;
          if (sampleLocations.length < 3 && !sampleLocations.includes(cleanLoc)) {
            sampleLocations.push(cleanLoc);
          }

          if (addedForSite >= maxPerCo) continue;

          const skillTags = [
            item.categories?.department,
            item.categories?.team,
          ]
            .map((s) => (s || '').trim())
            .filter(Boolean);

          if (
            addedForSite >= 2 &&
            !matchesKeywordFilter(`${item.text || ''} ${skillTags.join(' ')}`, params.keywords)
          ) {
            continue;
          }

          // Stitch intro description + Lever structured requirement lists + closing section
          const listBlocks = (item.lists || [])
            .map((lst) => {
              const heading = (lst.text || '').trim();
              const bullets = stripHtmlToText(lst.content || '');
              return [heading, bullets].filter(Boolean).join('\n');
            })
            .filter(Boolean)
            .join('\n\n');

          const baseDesc = (
            item.descriptionPlain || stripHtmlToText(item.description || '')
          ).trim();
          const addlDesc = (item.additionalPlain || '').trim();
          const fullDesc = [baseDesc, listBlocks, addlDesc]
            .filter(Boolean)
            .join('\n\n')
            .slice(0, 4500);

          if (fullDesc.length < 40) continue;

          const commitment = item.categories?.commitment || '';
          const employmentType = /part/i.test(commitment)
            ? 'PART_TIME'
            : /contract|intern/i.test(commitment)
              ? 'CONTRACTOR'
              : 'FULL_TIME';

          jobs.push({
            sourceName: 'Lever ATS',
            title: (item.text || 'Open Position').trim().slice(0, 140),
            companyName: companyDisplay,
            companyLogoUrl: null,
            location: cleanLoc,
            workMode: isRemote ? 'remote' : wp === 'hybrid' ? 'hybrid' : 'onsite',
            employmentType,
            salaryRange: salary,
            description: fullDesc,
            requiredSkills: Array.from(new Set(skillTags)).slice(0, 4),
            externalApplyUrl: applyUrl,
          });
          addedForSite++;
        }

        diagnostics.push({
          provider: 'lever',
          slug: site,
          companyName: companyDisplay,
          ok: true,
          httpStatus: 200,
          totalFetched: list.length,
          usEligible: usEligibleForSite,
          sampleLocations,
        });
      } catch (err: unknown) {
        diagnostics.push({
          provider: 'lever',
          slug: site,
          companyName: companyDisplay,
          ok: false,
          httpStatus: 0,
          totalFetched: 0,
          usEligible: 0,
          sampleLocations: [],
          error: err instanceof Error ? err.message : 'Network error',
        });
      }
    })
  );

  return { source: 'Lever ATS', jobs, rejectedNonUs, diagnostics };
}

/**
 * Direct Ashby Public Job Boards Harvester (api.ashbyhq.com/posting-api/job-board/{name}?includeCompensation=true)
 */
export async function harvestAshbyUsBoards(params: {
  boardsCsv: string;
  allowUsRemote: boolean;
  keywords: string[];
  maxPerCompany?: number;
  maxBoards?: number;
}): Promise<AtsHarvestResult> {
  const jobs: AtsHarvestedJob[] = [];
  const diagnostics: AtsBoardDiagnostic[] = [];
  let rejectedNonUs = 0;

  const boards = parseAshbyBoardSlugs(params.boardsCsv).slice(0, params.maxBoards ?? 10);
  const maxPerCo = params.maxPerCompany ?? 5;

  await Promise.all(
    boards.map(async (board) => {
      const companyDisplay = titleCaseSlug(board);
      try {
        const res = await fetch(
          `https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(
            board
          )}?includeCompensation=true`,
          { headers: { Accept: 'application/json' } }
        );

        if (!res.ok) {
          diagnostics.push({
            provider: 'ashby',
            slug: board,
            companyName: companyDisplay,
            ok: false,
            httpStatus: res.status,
            totalFetched: 0,
            usEligible: 0,
            sampleLocations: [],
            error: `Ashby HTTP ${res.status}`,
          });
          return;
        }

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

        const rawList = data.jobs || [];
        let usEligibleForBoard = 0;
        let addedForBoard = 0;
        const sampleLocations: string[] = [];

        for (const item of rawList) {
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
          if (isRemote && !params.allowUsRemote) continue;

          usEligibleForBoard++;
          if (sampleLocations.length < 3 && !sampleLocations.includes(cleanLoc)) {
            sampleLocations.push(cleanLoc);
          }

          if (addedForBoard >= maxPerCo) continue;

          const dept = item.department ? [item.department] : [];
          if (
            addedForBoard >= 2 &&
            !matchesKeywordFilter(`${item.title || ''} ${dept.join(' ')}`, params.keywords)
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
          addedForBoard++;
        }

        diagnostics.push({
          provider: 'ashby',
          slug: board,
          companyName: companyDisplay,
          ok: true,
          httpStatus: 200,
          totalFetched: rawList.length,
          usEligible: usEligibleForBoard,
          sampleLocations,
        });
      } catch (err: unknown) {
        diagnostics.push({
          provider: 'ashby',
          slug: board,
          companyName: companyDisplay,
          ok: false,
          httpStatus: 0,
          totalFetched: 0,
          usEligible: 0,
          sampleLocations: [],
          error: err instanceof Error ? err.message : 'Network error',
        });
      }
    })
  );

  return { source: 'Ashby ATS', jobs, rejectedNonUs, diagnostics };
}
