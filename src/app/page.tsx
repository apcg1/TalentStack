'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Award,
  BookmarkCheck,
  Briefcase,
  Building2,
  CheckCircle2,
  DollarSign,
  ExternalLink,
  Loader2,
  LocateFixed,
  MapPin,
  RotateCcw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { isStrictUsLocation } from '@/lib/jobs/usa';
import {
  DEFAULT_JOB_FILTER_PREFERENCES,
  getClosestTargetUsCities,
  haversineMiles,
  inferJobCategory,
  JOB_FILTER_STORAGE_KEY,
  parseAnnualizedSalaryMin,
  resolveUsLocationCoordinates,
  sanitizeJobFilterPreferences,
  type GeoScopeMode,
  type JobCategoryKey,
  type JobFilterPreferences,
  type NearbyCityOption,
} from '@/lib/jobs/us-geo';

interface JobListing {
  id: string;
  title: string;
  companyName: string;
  companySlug: string | null;
  companyLogoUrl: string | null;
  location: string;
  workMode: 'onsite' | 'hybrid' | 'remote';
  employmentType: string;
  salaryRange: string | null;
  annualizedMinPay: number | null;
  category: Exclude<JobCategoryKey, 'all'>;
  requiredSkills: string[];
  isFeatured: boolean;
  isExternal: boolean;
  externalApplyUrl: string | null;
  createdAt: string;
  jobLat: number | null;
  jobLon: number | null;
  jobState: string | null;
  isRemoteUs: boolean;
}

const CATEGORY_LABELS: Record<JobCategoryKey, string> = {
  all: 'All Categories',
  operations: 'Operations & Logistics',
  engineering: 'Engineering & Tech',
  trades: 'Trades & Field Service',
  finance: 'Finance & Accounting',
  healthcare: 'Healthcare & Clinical',
  sales: 'Sales & Customer Success',
  management: 'Management & Admin',
};

const SCOPE_LABELS: Record<GeoScopeMode, string> = {
  us_plus_nearby: 'US + Closest Cities (Default)',
  nearby_25: 'Within 25 Miles',
  nearby_50: 'Within 50 Miles',
  nearby_100: 'Within 100 Miles',
  state_only: 'My State Only',
  remote_us: 'US Remote Only',
  all_us: 'All United States',
};

function readText(val: unknown): string | null {
  return typeof val === 'string' && val.trim().length > 0 ? val.trim() : null;
}

function safeHttpUrl(val: string | null): string | null {
  if (!val) return null;
  try {
    const u = new URL(val);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString() : null;
  } catch {
    return null;
  }
}

export default function HomePage() {
  const [jobs, setJobs] = useState<JobListing[]>([]);
  const [loading, setLoading] = useState(true);

  // User Geo & Default Preferences State
  const [isSignedIn, setIsSignedIn] = useState(false);
  const [detectedEdgeLocation, setDetectedEdgeLocation] = useState('');
  const [closestCities, setClosestCities] = useState<NearbyCityOption[]>([]);
  const [locatingGps, setLocatingGps] = useState(false);

  // Saved Default Filters vs Active Session Filters
  const [savedDefaults, setSavedDefaults] = useState<JobFilterPreferences>(
    DEFAULT_JOB_FILTER_PREFERENCES
  );
  const [filters, setFilters] = useState<JobFilterPreferences>(DEFAULT_JOB_FILTER_PREFERENCES);
  const [query, setQuery] = useState('');
  const [specificCityChip, setSpecificCityChip] = useState('');

  // Default Filters Drawer State
  const [defaultsDrawerOpen, setDefaultsDrawerOpen] = useState(false);
  const [draftDefaults, setDraftDefaults] = useState<JobFilterPreferences>(
    DEFAULT_JOB_FILTER_PREFERENCES
  );
  const [savingDefaults, setSavingDefaults] = useState(false);
  const [filterToast, setFilterToast] = useState('');

  const applyFilterBundle = useCallback(
    (prefs: JobFilterPreferences, detectedLocFallback: string) => {
      const effectiveLoc =
        prefs.useAutoLocation || !prefs.anchorLocation.trim()
          ? detectedLocFallback
          : prefs.anchorLocation.trim();

      const merged: JobFilterPreferences = {
        ...prefs,
        anchorLocation: effectiveLoc,
      };
      setFilters(merged);
      setDraftDefaults(merged);

      const pt = resolveUsLocationCoordinates(effectiveLoc);
      if (pt.lat !== null && pt.lon !== null) {
        setClosestCities(getClosestTargetUsCities(pt.lat, pt.lon, 7, 200));
      }
    },
    []
  );

  // 1. Load URL params, localStorage defaults, Cloudflare Edge Geo & signed-in Profile defaults
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', 'dark');
    document.documentElement.setAttribute('data-brand', 'cobalt');

    let active = true;

    const urlParams =
      typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
    const urlQ = urlParams?.get('q')?.trim() || '';
    const urlLoc = urlParams?.get('loc')?.trim() || '';
    const urlScope = urlParams?.get('scope')?.trim() as GeoScopeMode | undefined;
    if (urlQ) setQuery(urlQ);

    let localPrefs: JobFilterPreferences | null = null;
    try {
      const rawLocal = window.localStorage.getItem(JOB_FILTER_STORAGE_KEY);
      if (rawLocal) {
        localPrefs = sanitizeJobFilterPreferences(
          JSON.parse(rawLocal) as Partial<JobFilterPreferences>
        );
      }
    } catch {
      localPrefs = null;
    }

    async function bootstrapGeoAndDefaults() {
      try {
        const res = await fetch('/api/geo', { cache: 'no-store' });
        const data = (await res.json()) as {
          ok?: boolean;
          isSignedIn?: boolean;
          detectedLocation?: string;
          activeLocation?: string;
          closestCities?: NearbyCityOption[];
          savedFilters?: JobFilterPreferences | null;
        };
        if (!active) return;

        setIsSignedIn(Boolean(data.isSignedIn));
        const edgeCity = (data.detectedLocation || data.activeLocation || '').trim();
        setDetectedEdgeLocation(edgeCity);

        const basePrefs = data.savedFilters || localPrefs || DEFAULT_JOB_FILTER_PREFERENCES;
        setSavedDefaults(basePrefs);

        if (data.savedFilters) {
          try {
            window.localStorage.setItem(
              JOB_FILTER_STORAGE_KEY,
              JSON.stringify(data.savedFilters)
            );
          } catch {
            // ignore storage block
          }
        }

        const initialPrefs: JobFilterPreferences = {
          ...basePrefs,
          ...(urlLoc ? { anchorLocation: urlLoc, useAutoLocation: false } : {}),
          ...(urlScope ? { geoScope: urlScope } : {}),
        };

        if (Array.isArray(data.closestCities) && data.closestCities.length > 0 && !urlLoc) {
          setClosestCities(data.closestCities.slice(0, 7));
        }

        applyFilterBundle(initialPrefs, edgeCity);
      } catch {
        if (!active) return;
        const fallback = localPrefs || DEFAULT_JOB_FILTER_PREFERENCES;
        setSavedDefaults(fallback);
        applyFilterBundle(fallback, '');
      }
    }

    void bootstrapGeoAndDefaults();
    return () => {
      active = false;
    };
  }, [applyFilterBundle]);

  // 2. Load Live Verified US Open Jobs
  useEffect(() => {
    let active = true;

    async function fetchOpenJobs() {
      try {
        const supabase = createClient();
        const { data } = await supabase
          .from('jobs')
          .select('*')
          .eq('status', 'open')
          .order('created_at', { ascending: false })
          .limit(200);

        if (!active) return;

        const rawRows = (data ?? []) as unknown as Array<Record<string, unknown>>;
        const nowMs = Date.now();

        const parsed: JobListing[] = rawRows
          .filter((row) => {
            if (Boolean(row.removed_by_admin) || row.moderation_status === 'removed') return false;
            const loc = readText(row.location) ?? '';
            const sal = readText(row.salary_range);
            if (Boolean(row.is_external) && !isStrictUsLocation(loc, sal)) return false;
            const exp = readText(row.expires_at);
            if (!exp) return true;
            const expMs = new Date(exp).getTime();
            return Number.isNaN(expMs) || expMs > nowMs;
          })
          .map((row) => {
            const rawSkills = row.required_skills;
            const skills = Array.isArray(rawSkills)
              ? rawSkills.filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
              : [];

            const extUrl = safeHttpUrl(
              readText(row.external_apply_url) ?? readText(row.external_url)
            );
            const title = readText(row.title) ?? 'Open Position';
            const location = readText(row.location) ?? 'Remote (United States)';
            const rawMode = (readText(row.work_mode) ?? 'onsite').toLowerCase();
            const workMode: 'onsite' | 'hybrid' | 'remote' =
              rawMode === 'remote' || /remote/i.test(location)
                ? 'remote'
                : rawMode === 'hybrid'
                  ? 'hybrid'
                  : 'onsite';

            const salaryRange = readText(row.salary_range);
            const payMinDb =
              typeof row.pay_min === 'number' && row.pay_min > 0
                ? row.pay_min < 250
                  ? Math.round(row.pay_min * 2080)
                  : row.pay_min
                : null;

            const geo = resolveUsLocationCoordinates(location);

            return {
              id: String(row.id ?? ''),
              title,
              companyName: readText(row.company_name) ?? 'Hiring Partner',
              companySlug: readText(row.company_slug),
              companyLogoUrl: readText(row.company_logo_url),
              location,
              workMode,
              employmentType: (readText(row.employment_type) ?? 'FULL_TIME').toUpperCase(),
              salaryRange,
              annualizedMinPay: payMinDb ?? parseAnnualizedSalaryMin(salaryRange),
              category: inferJobCategory(title, skills),
              requiredSkills: skills,
              isFeatured: Boolean(row.is_featured),
              isExternal: Boolean(row.is_external),
              externalApplyUrl: extUrl,
              createdAt: readText(row.created_at) ?? new Date().toISOString(),
              jobLat: geo.lat,
              jobLon: geo.lon,
              jobState: geo.stateCode,
              isRemoteUs: workMode === 'remote' || geo.isRemoteUs,
            };
          })
          .filter((j) => j.id.length > 0);

        setJobs(parsed);
      } catch {
        if (active) setJobs([]);
      } finally {
        if (active) setLoading(false);
      }
    }

    void fetchOpenJobs();
    return () => {
      active = false;
    };
  }, []);

  // Recalculate closest target US cities whenever user changes anchorLocation
  const userAnchorPoint = useMemo(
    () => resolveUsLocationCoordinates(filters.anchorLocation || detectedEdgeLocation),
    [filters.anchorLocation, detectedEdgeLocation]
  );

  useEffect(() => {
    if (userAnchorPoint.lat !== null && userAnchorPoint.lon !== null) {
      setClosestCities(getClosestTargetUsCities(userAnchorPoint.lat, userAnchorPoint.lon, 7, 200));
    }
  }, [userAnchorPoint.lat, userAnchorPoint.lon]);

  // Precise Browser GPS Trigger (Optional 1-click override)
  function handleUsePreciseGps() {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setFilterToast('Browser location unavailable — type any U.S. City, State in the box.');
      return;
    }
    setLocatingGps(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const res = await fetch(
            `/api/geo?lat=${pos.coords.latitude}&lon=${pos.coords.longitude}`,
            { cache: 'no-store' }
          );
          const data = (await res.json()) as {
            activeLocation?: string;
            closestCities?: NearbyCityOption[];
          };
          const resolvedCity = data.activeLocation || filters.anchorLocation;
          setSpecificCityChip('');
          setFilters((prev) => ({
            ...prev,
            anchorLocation: resolvedCity,
            useAutoLocation: false,
            geoScope: prev.geoScope === 'all_us' ? 'us_plus_nearby' : prev.geoScope,
          }));
          if (Array.isArray(data.closestCities) && data.closestCities.length > 0) {
            setClosestCities(data.closestCities.slice(0, 7));
          }
          setFilterToast(`Locked onto closest target cities near ${resolvedCity}.`);
        } finally {
          setLocatingGps(false);
        }
      },
      () => {
        setLocatingGps(false);
        setFilterToast('Location permission declined — type your City, State directly.');
      },
      { timeout: 8000 }
    );
  }

  // Save current filters (or drawer draft) as user's Default Filters
  async function persistNewDefaultFilters(targetPrefs: JobFilterPreferences, toastLabel: string) {
    setSavingDefaults(true);
    const cleaned = sanitizeJobFilterPreferences(targetPrefs);

    try {
      window.localStorage.setItem(JOB_FILTER_STORAGE_KEY, JSON.stringify(cleaned));
    } catch {
      // ignore storage restrictions
    }

    setSavedDefaults(cleaned);
    applyFilterBundle(cleaned, detectedEdgeLocation);

    if (isSignedIn) {
      try {
        await fetch('/api/preferences/filters', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'save_job_defaults',
            filters: cleaned,
            preferredLocation: cleaned.useAutoLocation ? detectedEdgeLocation : cleaned.anchorLocation,
          }),
        });
      } catch {
        // local storage already saved
      }
    }

    setSavingDefaults(false);
    setDefaultsDrawerOpen(false);
    setFilterToast(toastLabel);
    window.setTimeout(() => setFilterToast(''), 4000);
  }

  async function handleRestoreFactoryDefaults() {
    setSavingDefaults(true);
    try {
      window.localStorage.removeItem(JOB_FILTER_STORAGE_KEY);
    } catch {
      // ignore
    }
    if (isSignedIn) {
      await fetch('/api/preferences/filters', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'reset_job_defaults' }),
      }).catch(() => {});
    }
    setSpecificCityChip('');
    setQuery('');
    setSavedDefaults(DEFAULT_JOB_FILTER_PREFERENCES);
    applyFilterBundle(DEFAULT_JOB_FILTER_PREFERENCES, detectedEdgeLocation);
    setSavingDefaults(false);
    setDefaultsDrawerOpen(false);
    setFilterToast('Restored auto-detected US + Closest Cities default filters.');
    window.setTimeout(() => setFilterToast(''), 4000);
  }

  // Compute distance & apply Standard Listing Filters + US+ Proximity Ranking
  const filteredAndSortedJobs = useMemo(() => {
    const nowMs = Date.now();
    const uLat = userAnchorPoint.lat;
    const uLon = userAnchorPoint.lon;
    const uState = userAnchorPoint.stateCode;

    const withDistance = jobs.map((job) => {
      let distanceMiles: number | null = null;
      if (uLat !== null && uLon !== null && job.jobLat !== null && job.jobLon !== null) {
        distanceMiles = haversineMiles(uLat, uLon, job.jobLat, job.jobLon);
      }
      const sameState = Boolean(uState && job.jobState && uState === job.jobState);
      return { job, distanceMiles, sameState };
    });

    const filtered = withDistance.filter(({ job, distanceMiles, sameState }) => {
      if (filters.directOnly && job.isExternal) return false;
      if (filters.workMode !== 'all' && job.workMode !== filters.workMode) return false;
      if (
        filters.employmentType !== 'all' &&
        job.employmentType !== filters.employmentType
      ) {
        return false;
      }
      if (filters.category !== 'all' && job.category !== filters.category) return false;

      if (filters.minAnnualPay > 0) {
        if (!job.annualizedMinPay || job.annualizedMinPay < filters.minAnnualPay) {
          return false;
        }
      }

      if (filters.postedWithinDays > 0) {
        const ageDays = (nowMs - new Date(job.createdAt).getTime()) / 86_400_000;
        if (ageDays > filters.postedWithinDays) return false;
      }

      if (query.trim()) {
        const q = query.toLowerCase();
        const hay = `${job.title} ${job.companyName} ${job.location} ${job.requiredSkills.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      // Specific quick-city chip clicked (e.g. "Newark, NJ")
      if (specificCityChip) {
        const chipCity = specificCityChip.split(',')[0]?.trim().toLowerCase() || '';
        const chipPoint = resolveUsLocationCoordinates(specificCityChip);
        const chipDist =
          chipPoint.lat !== null &&
          chipPoint.lon !== null &&
          job.jobLat !== null &&
          job.jobLon !== null
            ? haversineMiles(chipPoint.lat, chipPoint.lon, job.jobLat, job.jobLon)
            : null;
        const textMatch = chipCity.length > 1 && job.location.toLowerCase().includes(chipCity);
        if (!textMatch && (chipDist === null || chipDist > 18)) {
          return false;
        }
      } else {
        // Standard GeoScope filtering
        switch (filters.geoScope) {
          case 'nearby_25':
            if (distanceMiles !== null) {
              if (distanceMiles > 25) return false;
            } else if (!sameState) {
              return false;
            }
            break;
          case 'nearby_50':
            if (distanceMiles !== null) {
              if (distanceMiles > 50) return false;
            } else if (!sameState) {
              return false;
            }
            break;
          case 'nearby_100':
            if (distanceMiles !== null) {
              if (distanceMiles > 100) return false;
            } else if (!sameState) {
              return false;
            }
            break;
          case 'state_only':
            if (uState && job.jobState !== uState) return false;
            break;
          case 'remote_us':
            if (!job.isRemoteUs) return false;
            break;
          case 'us_plus_nearby':
          case 'all_us':
          default:
            // Keeps all verified US listings; 'us_plus_nearby' ranks closest target cities first below!
            break;
        }
      }

      return true;
    });

    // Sort according to user's sort preference + US+ proximity tiering
    filtered.sort((a, b) => {
      if (filters.sortBy === 'pay_high') {
        const payA = a.job.annualizedMinPay ?? 0;
        const payB = b.job.annualizedMinPay ?? 0;
        if (payA !== payB) return payB - payA;
      }

      if (filters.sortBy === 'newest' && filters.geoScope === 'all_us') {
        if (a.job.isFeatured !== b.job.isFeatured) return a.job.isFeatured ? -1 : 1;
        return new Date(b.job.createdAt).getTime() - new Date(a.job.createdAt).getTime();
      }

      if (filters.sortBy === 'closest_first' || filters.geoScope === 'us_plus_nearby') {
        // Proximity buckets when user has an active US location:
        // Tier 0: Direct Featured in local metro (<= 60 mi)
        // Tier 1: Local / Closest Target Cities (<= 35 mi)
        // Tier 2: Regional Metro (<= 85 mi) or Same State
        // Tier 3: US Remote Roles
        // Tier 4: Rest of Nationwide US
        const bucket = (item: typeof a): number => {
          if (uLat === null || uLon === null) {
            return item.job.isFeatured ? 0 : item.job.isExternal ? 2 : 1;
          }
          if (item.distanceMiles !== null && item.distanceMiles <= 35) return 1;
          if ((item.distanceMiles !== null && item.distanceMiles <= 85) || item.sameState) return 2;
          if (item.job.isRemoteUs) return 3;
          return 4;
        };

        if (a.job.isFeatured !== b.job.isFeatured) return a.job.isFeatured ? -1 : 1;

        const bA = bucket(a);
        const bB = bucket(b);
        if (bA !== bB) return bA - bB;

        if (bA <= 2 && a.distanceMiles !== null && b.distanceMiles !== null) {
          if (Math.abs(a.distanceMiles - b.distanceMiles) > 5) {
            return a.distanceMiles - b.distanceMiles;
          }
        }

        if (a.job.isExternal !== b.job.isExternal) return a.job.isExternal ? 1 : -1;
      }

      return new Date(b.job.createdAt).getTime() - new Date(a.job.createdAt).getTime();
    });

    return filtered;
  }, [jobs, userAnchorPoint, filters, query, specificCityChip]);

  // Active filter tags for standard 1-click removal
  const activeFilterChips = useMemo(() => {
    const chips: Array<{ key: string; label: string; clear: () => void }> = [];
    if (query.trim()) {
      chips.push({ key: 'q', label: `Keyword: "${query.trim()}"`, clear: () => setQuery('') });
    }
    if (specificCityChip) {
      chips.push({
        key: 'city_chip',
        label: `Target City: ${specificCityChip}`,
        clear: () => setSpecificCityChip(''),
      });
    }
    if (filters.geoScope !== 'us_plus_nearby') {
      chips.push({
        key: 'scope',
        label: `Scope: ${SCOPE_LABELS[filters.geoScope]}`,
        clear: () => setFilters((p) => ({ ...p, geoScope: 'us_plus_nearby' })),
      });
    }
    if (filters.workMode !== 'all') {
      chips.push({
        key: 'mode',
        label: `Mode: ${filters.workMode.toUpperCase()}`,
        clear: () => setFilters((p) => ({ ...p, workMode: 'all' })),
      });
    }
    if (filters.employmentType !== 'all') {
      chips.push({
        key: 'type',
        label: `Type: ${filters.employmentType.replace('_', ' ')}`,
        clear: () => setFilters((p) => ({ ...p, employmentType: 'all' })),
      });
    }
    if (filters.category !== 'all') {
      chips.push({
        key: 'cat',
        label: CATEGORY_LABELS[filters.category],
        clear: () => setFilters((p) => ({ ...p, category: 'all' })),
      });
    }
    if (filters.minAnnualPay > 0) {
      chips.push({
        key: 'pay',
        label: `Min Pay: $${Math.round(filters.minAnnualPay / 1000)}k+`,
        clear: () => setFilters((p) => ({ ...p, minAnnualPay: 0 })),
      });
    }
    if (filters.postedWithinDays > 0) {
      chips.push({
        key: 'age',
        label: `Last ${filters.postedWithinDays}d`,
        clear: () => setFilters((p) => ({ ...p, postedWithinDays: 0 })),
      });
    }
    if (filters.directOnly) {
      chips.push({
        key: 'direct',
        label: 'Direct Employers Only',
        clear: () => setFilters((p) => ({ ...p, directOnly: false })),
      });
    }
    return chips;
  }, [query, specificCityChip, filters]);

  const activeLocationDisplay =
    filters.anchorLocation.trim() || detectedEdgeLocation || 'Nationwide United States';

  return (
    <div className="min-h-screen power-room-bg text-slate-100">
      <main className="max-w-6xl mx-auto px-6 py-12 space-y-12">
        {/* Concise, Results-Driven Hero */}
        <section className="cobalt-card-featured rounded-3xl p-8 md:p-12 text-center space-y-6">
          <div className="cobalt-pill inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-bold">
            United States Talent Network • Local &amp; Nationwide Roles • Proven Fit
          </div>

          <h1 className="text-4xl md:text-6xl font-extrabold tracking-tight text-white max-w-3xl mx-auto leading-tight">
            Hire proven talent. Without the noise.
          </h1>

          <p className="text-base md:text-lg text-slate-200 max-w-2xl mx-auto leading-relaxed">
            Employers receive qualified, ready-to-hire shortlists. Candidates connect directly with
            decision-makers across their closest U.S. cities and nationwide.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <a
              href="#jobs"
              className="cobalt-btn px-6 py-3.5 rounded-xl font-bold text-xs inline-flex items-center gap-2"
            >
              <Briefcase className="w-4 h-4" />
              Browse Open U.S. Roles {!loading ? `(${filteredAndSortedJobs.length})` : ''}
            </a>

            <Link
              href="/dashboard/candidate"
              className="px-6 py-3.5 rounded-xl bg-[#0c142c] hover:bg-[#132046] border border-blue-400/40 text-white font-bold text-xs inline-flex items-center gap-2 transition"
            >
              <User className="w-4 h-4 text-sky-300" />
              Candidate Workspace
            </Link>

            <Link
              href="/post-job"
              className="px-6 py-3.5 rounded-xl bg-[#0c142c] hover:bg-[#132046] border border-blue-400/40 text-white font-bold text-xs inline-flex items-center gap-2 transition"
            >
              <Sparkles className="w-4 h-4 text-sky-300" />
              Employers: Post a Role
            </Link>
          </div>

          <div className="grid md:grid-cols-3 gap-4 pt-6 text-left">
            <div className="p-4 rounded-2xl bg-[#060b19]/90 border border-blue-400/25 space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-extrabold text-sky-300">
                <CheckCircle2 className="w-4 h-4 text-sky-300" />
                Qualified Shortlists
              </div>
              <p className="text-xs text-slate-200">
                Focus on candidates who meet your role standards from day one.
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-[#060b19]/90 border border-blue-400/25 space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-extrabold text-sky-300">
                <ShieldCheck className="w-4 h-4 text-sky-300" />
                Verified Readiness
              </div>
              <p className="text-xs text-slate-200">
                Built-in role alignment cuts hours of manual resume sorting.
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-[#060b19]/90 border border-blue-400/25 space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-extrabold text-sky-300">
                <Building2 className="w-4 h-4 text-sky-300" />
                Local + Nationwide U.S. Reach
              </div>
              <p className="text-xs text-slate-200">
                Prioritizes target cities closest to your location alongside U.S. remote openings.
              </p>
            </div>
          </div>
        </section>

        {/* ====================================================================
            STANDARD LISTING FILTER WORKFLOW + CLOSEST TARGET CITIES + DEFAULTS
           ==================================================================== */}
        <section id="jobs" className="scroll-mt-20 space-y-5">
          {filterToast && (
            <div className="p-3.5 rounded-xl bg-blue-600/25 border border-sky-400/45 text-white text-xs flex items-center justify-between">
              <span className="inline-flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-sky-300 shrink-0" />
                {filterToast}
              </span>
              <button
                type="button"
                onClick={() => setFilterToast('')}
                className="text-slate-200 cursor-pointer"
              >
                ✕
              </button>
            </div>
          )}

          <div className="cobalt-card p-5 sm:p-6 rounded-2xl space-y-4">
            {/* Top Status & Default Filters Control Row */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-blue-400/20 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="cobalt-pill px-2.5 py-1 rounded-full font-bold inline-flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-sky-300" />
                  Target Area: {activeLocationDisplay}
                </span>
                <button
                  type="button"
                  disabled={locatingGps}
                  onClick={() => handleUsePreciseGps()}
                  className="px-2.5 py-1 rounded-lg bg-[#060b19] border border-blue-400/35 hover:border-sky-300 text-sky-200 font-semibold inline-flex items-center gap-1 cursor-pointer transition"
                >
                  {locatingGps ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <LocateFixed className="w-3.5 h-3.5 text-sky-300" />
                  )}
                  Use My Location
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={savingDefaults}
                  onClick={() =>
                    void persistNewDefaultFilters(
                      {
                        ...filters,
                        useAutoLocation:
                          !filters.anchorLocation.trim() ||
                          filters.anchorLocation.trim() === detectedEdgeLocation,
                      },
                      `Saved current filters (${activeLocationDisplay}) as your default view.`
                    )
                  }
                  className="px-3 py-1.5 rounded-lg bg-[#060b19] border border-sky-300/45 hover:border-sky-300 text-sky-200 font-bold inline-flex items-center gap-1.5 cursor-pointer transition"
                >
                  <BookmarkCheck className="w-3.5 h-3.5 text-sky-300" />
                  Save as My Default
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setDraftDefaults(savedDefaults.anchorLocation ? savedDefaults : filters);
                    setDefaultsDrawerOpen((p) => !p);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-[#0c142c] border border-blue-400/35 hover:border-sky-300 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer transition"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5 text-sky-300" />
                  Change Default Filters
                </button>
              </div>
            </div>

            {/* Collapsible Default Filter Preferences Editor */}
            {defaultsDrawerOpen && (
              <div className="p-5 rounded-2xl bg-[#060b19] border border-sky-300/45 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-extrabold text-white">
                      Customize Your Default Listing Filters
                    </h3>
                    <p className="text-xs text-slate-300 mt-0.5">
                      Set which U.S. city, distance scope, work mode, and pay floor load
                      automatically whenever you open TalentStack
                      {isSignedIn ? ' (synced to your account).' : ' (saved in this browser).'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDefaultsDrawerOpen(false)}
                    className="p-1 text-slate-300 hover:text-white cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                  <div>
                    <label className="block font-semibold text-slate-200 mb-1">
                      Default Home City, State
                    </label>
                    <input
                      type="text"
                      disabled={draftDefaults.useAutoLocation}
                      value={
                        draftDefaults.useAutoLocation
                          ? detectedEdgeLocation || 'Auto-Detect Nearest US City'
                          : draftDefaults.anchorLocation
                      }
                      onChange={(e) =>
                        setDraftDefaults({
                          ...draftDefaults,
                          useAutoLocation: false,
                          anchorLocation: e.target.value,
                        })
                      }
                      placeholder="e.g. Clark, NJ or Dallas, TX"
                      className="w-full px-3 py-2 rounded-xl bg-[#0c142c] border border-blue-400/35 text-white disabled:opacity-70"
                    />
                    <label className="inline-flex items-center gap-1.5 mt-1.5 text-[11px] text-sky-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={draftDefaults.useAutoLocation}
                        onChange={(e) =>
                          setDraftDefaults({
                            ...draftDefaults,
                            useAutoLocation: e.target.checked,
                            anchorLocation: e.target.checked
                              ? detectedEdgeLocation
                              : draftDefaults.anchorLocation || detectedEdgeLocation,
                          })
                        }
                      />
                      Auto-detect closest US city
                    </label>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-200 mb-1">
                      Default Distance / Scope
                    </label>
                    <select
                      value={draftDefaults.geoScope}
                      onChange={(e) =>
                        setDraftDefaults({
                          ...draftDefaults,
                          geoScope: e.target.value as GeoScopeMode,
                        })
                      }
                      className="w-full px-3 py-2 rounded-xl bg-[#0c142c] border border-blue-400/35 text-white"
                    >
                      {Object.entries(SCOPE_LABELS).map(([k, lbl]) => (
                        <option key={k} value={k}>
                          {lbl}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-200 mb-1">
                      Default Work Mode
                    </label>
                    <select
                      value={draftDefaults.workMode}
                      onChange={(e) =>
                        setDraftDefaults({
                          ...draftDefaults,
                          workMode: e.target.value as JobFilterPreferences['workMode'],
                        })
                      }
                      className="w-full px-3 py-2 rounded-xl bg-[#0c142c] border border-blue-400/35 text-white"
                    >
                      <option value="all">All Work Modes</option>
                      <option value="onsite">On-Site Only</option>
                      <option value="hybrid">Hybrid Only</option>
                      <option value="remote">Remote Only</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-200 mb-1">
                      Default Minimum Pay
                    </label>
                    <select
                      value={draftDefaults.minAnnualPay}
                      onChange={(e) =>
                        setDraftDefaults({
                          ...draftDefaults,
                          minAnnualPay: Number(e.target.value) || 0,
                        })
                      }
                      className="w-full px-3 py-2 rounded-xl bg-[#0c142c] border border-blue-400/35 text-white"
                    >
                      <option value={0}>Any Pay</option>
                      <option value={50000}>$50,000+/yr ($25+/hr)</option>
                      <option value={75000}>$75,000+/yr ($36+/hr)</option>
                      <option value={100000}>$100,000+/yr ($48+/hr)</option>
                      <option value={125000}>$125,000+/yr ($60+/hr)</option>
                    </select>
                  </div>
                </div>

                <div className="grid sm:grid-cols-3 gap-3 text-xs">
                  <div>
                    <label className="block font-semibold text-slate-200 mb-1">
                      Default Role Category
                    </label>
                    <select
                      value={draftDefaults.category}
                      onChange={(e) =>
                        setDraftDefaults({
                          ...draftDefaults,
                          category: e.target.value as JobCategoryKey,
                        })
                      }
                      className="w-full px-3 py-2 rounded-xl bg-[#0c142c] border border-blue-400/35 text-white"
                    >
                      {Object.entries(CATEGORY_LABELS).map(([k, lbl]) => (
                        <option key={k} value={k}>
                          {lbl}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-200 mb-1">
                      Default Job Type
                    </label>
                    <select
                      value={draftDefaults.employmentType}
                      onChange={(e) =>
                        setDraftDefaults({
                          ...draftDefaults,
                          employmentType: e.target.value as JobFilterPreferences['employmentType'],
                        })
                      }
                      className="w-full px-3 py-2 rounded-xl bg-[#0c142c] border border-blue-400/35 text-white"
                    >
                      <option value="all">All Employment Types</option>
                      <option value="FULL_TIME">Full-Time</option>
                      <option value="PART_TIME">Part-Time</option>
                      <option value="CONTRACTOR">Contract</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-200 mb-1">
                      Default Sort Order
                    </label>
                    <select
                      value={draftDefaults.sortBy}
                      onChange={(e) =>
                        setDraftDefaults({
                          ...draftDefaults,
                          sortBy: e.target.value as JobFilterPreferences['sortBy'],
                        })
                      }
                      className="w-full px-3 py-2 rounded-xl bg-[#0c142c] border border-blue-400/35 text-white"
                    >
                      <option value="closest_first">Closest Target Cities + Featured</option>
                      <option value="newest">Newest Posted First</option>
                      <option value="pay_high">Highest Pay First</option>
                    </select>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-blue-400/20">
                  <label className="inline-flex items-center gap-2 text-xs text-slate-200 cursor-pointer font-semibold">
                    <input
                      type="checkbox"
                      checked={draftDefaults.directOnly}
                      onChange={(e) =>
                        setDraftDefaults({ ...draftDefaults, directOnly: e.target.checked })
                      }
                    />
                    Default to Direct Employers Only
                  </label>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={savingDefaults}
                      onClick={() => void handleRestoreFactoryDefaults()}
                      className="px-3.5 py-2 rounded-xl bg-[#0c142c] border border-blue-400/30 text-xs font-bold text-slate-200 hover:text-white cursor-pointer"
                    >
                      Restore Auto-Location Defaults
                    </button>
                    <button
                      type="button"
                      disabled={savingDefaults}
                      onClick={() =>
                        void persistNewDefaultFilters(
                          draftDefaults,
                          'Your new default listing filters are active and saved.'
                        )
                      }
                      className="cobalt-btn px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      {savingDefaults && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      Apply &amp; Save Default Filters
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Primary Search + Location + Scope Row */}
            <div className="grid md:grid-cols-12 gap-3">
              <div className="md:col-span-5 relative">
                <Search className="w-4 h-4 text-sky-300 absolute left-3.5 top-3.5" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search role, skill, or company..."
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#060b19] border border-blue-400/35 focus:border-sky-300 focus:outline-none text-sm text-white"
                />
              </div>

              <div className="md:col-span-4 relative">
                <MapPin className="w-4 h-4 text-sky-300 absolute left-3.5 top-3.5" />
                <input
                  type="text"
                  value={filters.anchorLocation}
                  onChange={(e) => {
                    setSpecificCityChip('');
                    setFilters((prev) => ({
                      ...prev,
                      useAutoLocation: false,
                      anchorLocation: e.target.value,
                    }));
                  }}
                  placeholder="Enter U.S. City, State (e.g. Clark, NJ)"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#060b19] border border-blue-400/35 focus:border-sky-300 focus:outline-none text-sm text-white"
                />
              </div>

              <div className="md:col-span-3">
                <select
                  value={filters.geoScope}
                  onChange={(e) => {
                    setSpecificCityChip('');
                    setFilters((prev) => ({
                      ...prev,
                      geoScope: e.target.value as GeoScopeMode,
                    }));
                  }}
                  aria-label="Location distance and US scope"
                  className="w-full px-3 py-2.5 rounded-xl bg-[#060b19] border border-blue-400/35 text-sm text-white"
                >
                  {Object.entries(SCOPE_LABELS).map(([k, lbl]) => (
                    <option key={k} value={k}>
                      {lbl}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Secondary Standard Listing Filters Row */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
              <select
                value={filters.category}
                onChange={(e) =>
                  setFilters((p) => ({ ...p, category: e.target.value as JobCategoryKey }))
                }
                aria-label="Filter by category"
                className="px-3 py-2 rounded-xl bg-[#060b19] border border-blue-400/30 text-white"
              >
                {Object.entries(CATEGORY_LABELS).map(([k, lbl]) => (
                  <option key={k} value={k}>
                    {lbl}
                  </option>
                ))}
              </select>

              <select
                value={filters.workMode}
                onChange={(e) =>
                  setFilters((p) => ({
                    ...p,
                    workMode: e.target.value as JobFilterPreferences['workMode'],
                  }))
                }
                aria-label="Filter by work mode"
                className="px-3 py-2 rounded-xl bg-[#060b19] border border-blue-400/30 text-white"
              >
                <option value="all">All Work Modes</option>
                <option value="onsite">On-Site</option>
                <option value="hybrid">Hybrid</option>
                <option value="remote">Remote</option>
              </select>

              <select
                value={filters.employmentType}
                onChange={(e) =>
                  setFilters((p) => ({
                    ...p,
                    employmentType: e.target.value as JobFilterPreferences['employmentType'],
                  }))
                }
                aria-label="Filter by employment type"
                className="px-3 py-2 rounded-xl bg-[#060b19] border border-blue-400/30 text-white"
              >
                <option value="all">All Job Types</option>
                <option value="FULL_TIME">Full-Time</option>
                <option value="PART_TIME">Part-Time</option>
                <option value="CONTRACTOR">Contract</option>
              </select>

              <select
                value={filters.minAnnualPay}
                onChange={(e) =>
                  setFilters((p) => ({ ...p, minAnnualPay: Number(e.target.value) || 0 }))
                }
                aria-label="Filter by minimum pay"
                className="px-3 py-2 rounded-xl bg-[#060b19] border border-blue-400/30 text-white"
              >
                <option value={0}>Any Pay</option>
                <option value={50000}>$50k+ ($25+/hr)</option>
                <option value={75000}>$75k+ ($36+/hr)</option>
                <option value={100000}>$100k+ ($48+/hr)</option>
                <option value={125000}>$125k+ ($60+/hr)</option>
              </select>

              <select
                value={filters.postedWithinDays}
                onChange={(e) =>
                  setFilters((p) => ({
                    ...p,
                    postedWithinDays: Number(e.target.value) || 0,
                  }))
                }
                aria-label="Filter by date posted"
                className="px-3 py-2 rounded-xl bg-[#060b19] border border-blue-400/30 text-white"
              >
                <option value={0}>Posted Any Time</option>
                <option value={1}>Last 24 Hours</option>
                <option value={7}>Last 7 Days</option>
                <option value={14}>Last 14 Days</option>
                <option value={30}>Last 30 Days</option>
              </select>

              <select
                value={filters.sortBy}
                onChange={(e) =>
                  setFilters((p) => ({
                    ...p,
                    sortBy: e.target.value as JobFilterPreferences['sortBy'],
                  }))
                }
                aria-label="Sort jobs"
                className="px-3 py-2 rounded-xl bg-[#060b19] border border-blue-400/30 text-white font-semibold"
              >
                <option value="closest_first">Sort: Closest + Featured</option>
                <option value="newest">Sort: Newest First</option>
                <option value="pay_high">Sort: Highest Pay</option>
              </select>
            </div>

            {/* Closest Target Cities Quick-Pick Chips */}
            {closestCities.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[11px]">
                <span className="text-slate-300 font-semibold mr-1">Closest Target Cities:</span>
                <button
                  type="button"
                  onClick={() => {
                    setSpecificCityChip('');
                    setFilters((p) => ({ ...p, geoScope: 'us_plus_nearby' }));
                  }}
                  className={`px-2.5 py-1 rounded-full border font-bold cursor-pointer transition ${
                    !specificCityChip && filters.geoScope === 'us_plus_nearby'
                      ? 'bg-blue-600/35 border-sky-300 text-white'
                      : 'bg-[#060b19] border-blue-400/25 text-slate-200 hover:border-sky-300/60'
                  }`}
                >
                  US + All Nearby
                </button>

                {closestCities.map((c) => {
                  const activeChip = specificCityChip === c.label;
                  return (
                    <button
                      key={c.label}
                      type="button"
                      onClick={() =>
                        setSpecificCityChip((prev) => (prev === c.label ? '' : c.label))
                      }
                      className={`px-2.5 py-1 rounded-full border font-semibold cursor-pointer transition ${
                        activeChip
                          ? 'bg-blue-600/35 border-sky-300 text-white'
                          : 'bg-[#060b19] border-blue-400/25 text-slate-200 hover:border-sky-300/60'
                      }`}
                    >
                      {c.label}
                      {c.distanceMiles > 0 ? ` (${c.distanceMiles} mi)` : ''}
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={() => {
                    setSpecificCityChip('');
                    setFilters((p) => ({
                      ...p,
                      geoScope: p.geoScope === 'remote_us' ? 'us_plus_nearby' : 'remote_us',
                    }));
                  }}
                  className={`px-2.5 py-1 rounded-full border font-semibold cursor-pointer transition ${
                    filters.geoScope === 'remote_us'
                      ? 'bg-blue-600/35 border-sky-300 text-white'
                      : 'bg-[#060b19] border-blue-400/25 text-sky-200 hover:border-sky-300/60'
                  }`}
                >
                  US Remote
                </button>
              </div>
            )}

            {/* Active Filter Pills + Summary Row */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-blue-400/15 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-slate-200">
                  {loading ? (
                    'Loading U.S. positions...'
                  ) : (
                    <>
                      Showing{' '}
                      <strong className="text-sky-300">{filteredAndSortedJobs.length}</strong>{' '}
                      verified U.S. positions
                    </>
                  )}
                </span>

                {activeFilterChips.map((chip) => (
                  <button
                    key={chip.key}
                    type="button"
                    onClick={chip.clear}
                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-blue-950 border border-sky-400/40 text-[11px] text-sky-100 cursor-pointer hover:border-sky-300"
                  >
                    <span>{chip.label}</span>
                    <X className="w-3 h-3" />
                  </button>
                ))}

                {activeFilterChips.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery('');
                      setSpecificCityChip('');
                      applyFilterBundle(savedDefaults, detectedEdgeLocation);
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-sky-300 hover:underline cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Reset to My Defaults
                  </button>
                )}
              </div>

              <div className="flex items-center gap-4">
                <label className="inline-flex items-center gap-2 text-slate-100 cursor-pointer font-semibold">
                  <input
                    type="checkbox"
                    checked={filters.directOnly}
                    onChange={(e) =>
                      setFilters((p) => ({ ...p, directOnly: e.target.checked }))
                    }
                  />
                  Direct Employers Only
                </label>

                <Link href="/pricing" className="text-sky-300 hover:underline font-bold">
                  Employer Pricing &rarr;
                </Link>
              </div>
            </div>
          </div>

          {/* Job Cards List */}
          {loading ? (
            <div className="cobalt-card p-12 rounded-2xl flex items-center justify-center gap-2.5 text-sm text-sky-200">
              <Loader2 className="w-5 h-5 animate-spin" />
              Loading open U.S. positions...
            </div>
          ) : filteredAndSortedJobs.length === 0 ? (
            <div className="cobalt-card p-10 rounded-2xl text-center space-y-3">
              <p className="text-sm font-bold text-white">
                No open U.S. roles match those exact filters right now.
              </p>
              <p className="text-xs text-slate-200">
                Widen your distance scope to <strong>US + Closest Cities</strong> or reset to your
                default filters below.
              </p>
              <div className="pt-1 flex flex-wrap justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setSpecificCityChip('');
                    setFilters((p) => ({ ...p, geoScope: 'us_plus_nearby' }));
                  }}
                  className="cobalt-btn px-4 py-2 rounded-xl text-xs font-bold cursor-pointer"
                >
                  Show US + Closest Cities
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setSpecificCityChip('');
                    applyFilterBundle(savedDefaults, detectedEdgeLocation);
                  }}
                  className="px-4 py-2 rounded-xl bg-[#0c142c] border border-blue-400/35 text-xs font-bold text-white cursor-pointer"
                >
                  Reset to My Defaults
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3.5">
              {filteredAndSortedJobs.map(({ job, distanceMiles, sameState }) => (
                <div
                  key={job.id}
                  className={`${
                    job.isFeatured ? 'cobalt-card-featured' : 'cobalt-card'
                  } p-5 rounded-2xl flex flex-col md:flex-row md:items-center justify-between gap-4 transition hover:border-sky-300/60`}
                >
                  <div className="flex items-start gap-4">
                    {job.companyLogoUrl ? (
                      <div
                        role="img"
                        aria-label={job.companyName}
                        style={{ backgroundImage: `url(${job.companyLogoUrl})` }}
                        className="w-12 h-12 rounded-xl bg-cover bg-center border border-blue-400/35 bg-slate-950 shrink-0"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-xl bg-blue-950 border border-blue-400/35 flex items-center justify-center font-black text-sky-200 text-sm shrink-0">
                        {job.companyName.slice(0, 2).toUpperCase()}
                      </div>
                    )}

                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        {job.companySlug ? (
                          <Link
                            href={`/companies/${job.companySlug}`}
                            className="text-xs font-bold text-sky-300 hover:underline"
                          >
                            {job.companyName}
                          </Link>
                        ) : (
                          <span className="text-xs font-bold text-sky-300">{job.companyName}</span>
                        )}

                        {job.isFeatured && (
                          <span className="px-2 py-0.5 rounded-full bg-sky-300 text-slate-950 text-[10px] font-extrabold inline-flex items-center gap-1">
                            <Award className="w-2.5 h-2.5" />
                            Featured
                          </span>
                        )}

                        {!job.isExternal && (
                          <span className="cobalt-pill px-2 py-0.5 rounded-full text-[10px] font-bold">
                            Direct Apply
                          </span>
                        )}

                        {distanceMiles !== null && distanceMiles <= 50 ? (
                          <span className="px-2 py-0.5 rounded-full bg-blue-600/30 border border-sky-300/50 text-sky-100 text-[10px] font-bold">
                            {distanceMiles <= 3 ? 'In Your Area' : `~${distanceMiles} mi away`}
                          </span>
                        ) : sameState && !job.isRemoteUs ? (
                          <span className="px-2 py-0.5 rounded-full bg-[#060b19] border border-blue-400/35 text-sky-200 text-[10px] font-semibold">
                            In Your State
                          </span>
                        ) : null}
                      </div>

                      <Link
                        href={`/jobs/${job.id}`}
                        className="block text-lg font-extrabold text-white hover:text-sky-300 transition"
                      >
                        {job.title}
                      </Link>

                      <div className="flex flex-wrap items-center gap-3 text-xs text-slate-200">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-sky-300" />
                          {job.location}
                        </span>

                        <span className="inline-flex items-center gap-1">
                          <Briefcase className="w-3.5 h-3.5 text-sky-300" />
                          {job.workMode.toUpperCase()} • {job.employmentType.replace('_', ' ')}
                        </span>

                        {job.salaryRange && (
                          <span className="inline-flex items-center gap-0.5 text-sky-200 font-bold">
                            <DollarSign className="w-3.5 h-3.5" />
                            {job.salaryRange}
                          </span>
                        )}
                      </div>

                      {job.requiredSkills.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {job.requiredSkills.slice(0, 5).map((skill) => (
                            <span
                              key={skill}
                              className="px-2.5 py-0.5 rounded-md bg-[#060b19] border border-blue-400/25 text-[11px] text-slate-200"
                            >
                              {skill}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {job.isExternal && job.externalApplyUrl ? (
                      <a
                        href={job.externalApplyUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="cobalt-btn px-4 py-2.5 rounded-xl font-bold text-xs inline-flex items-center gap-1.5"
                      >
                        Apply
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    ) : (
                      <Link
                        href={`/jobs/${job.id}`}
                        className="cobalt-btn px-4 py-2.5 rounded-xl font-bold text-xs inline-flex items-center gap-1.5"
                      >
                        {job.isExternal ? (
                          <>
                            View Role
                            <ExternalLink className="w-3.5 h-3.5" />
                          </>
                        ) : (
                          <>
                            Apply Now
                            <ArrowRight className="w-3.5 h-3.5" />
                          </>
                        )}
                      </Link>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
