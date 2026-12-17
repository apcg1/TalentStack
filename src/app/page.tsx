'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Award,
  Briefcase,
  Building2,
  CheckCircle2,
  DollarSign,
  ExternalLink,
  Loader2,
  MapPin,
  Search,
  ShieldCheck,
  Sparkles,
  User,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { isStrictUsLocation } from '@/lib/jobs/usa';

interface JobListing {
  id: string;
  title: string;
  companyName: string;
  companySlug: string | null;
  companyLogoUrl: string | null;
  location: string;
  workMode: string;
  employmentType: string;
  salaryRange: string | null;
  requiredSkills: string[];
  isFeatured: boolean;
  isExternal: boolean;
  externalApplyUrl: string | null;
  createdAt: string;
}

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
  const [query, setQuery] = useState('');
  const [locationQuery, setLocationQuery] = useState('');
  const [modeFilter, setModeFilter] = useState<'all' | 'onsite' | 'hybrid' | 'remote'>('all');
  const [directOnly, setDirectOnly] = useState(false);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', 'dark');
    document.documentElement.setAttribute('data-brand', 'cobalt');

    let active = true;

    async function fetchOpenJobs() {
      try {
        const supabase = createClient();
        const { data } = await supabase
          .from('jobs')
          .select('*')
          .eq('status', 'open')
          .order('created_at', { ascending: false })
          .limit(120);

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

            return {
              id: String(row.id ?? ''),
              title: readText(row.title) ?? 'Open Position',
              companyName: readText(row.company_name) ?? 'Hiring Partner',
              companySlug: readText(row.company_slug),
              companyLogoUrl: readText(row.company_logo_url),
              location: readText(row.location) ?? 'United States',
              workMode: (readText(row.work_mode) ?? 'onsite').toLowerCase(),
              employmentType: readText(row.employment_type) ?? 'FULL_TIME',
              salaryRange: readText(row.salary_range),
              requiredSkills: skills,
              isFeatured: Boolean(row.is_featured),
              isExternal: Boolean(row.is_external),
              externalApplyUrl: extUrl,
              createdAt: readText(row.created_at) ?? new Date().toISOString(),
            };
          })
          .filter((j) => j.id.length > 0)
          .sort((a, b) => {
            if (a.isFeatured !== b.isFeatured) return a.isFeatured ? -1 : 1;
            if (a.isExternal !== b.isExternal) return a.isExternal ? 1 : -1;
            return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
          });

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

  const filteredJobs = useMemo(() => {
    return jobs.filter((job) => {
      if (directOnly && job.isExternal) return false;
      if (modeFilter !== 'all' && job.workMode !== modeFilter) return false;

      if (query.trim()) {
        const q = query.toLowerCase();
        const haystack = `${job.title} ${job.companyName} ${job.requiredSkills.join(' ')}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      if (locationQuery.trim()) {
        const lq = locationQuery.toLowerCase();
        if (!job.location.toLowerCase().includes(lq)) return false;
      }

      return true;
    });
  }, [jobs, directOnly, modeFilter, query, locationQuery]);

  return (
    <div className="min-h-screen power-room-bg text-slate-100">
      <main className="max-w-6xl mx-auto px-6 py-12 space-y-12">
        {/* Concise, Results-Driven Hero */}
        <section className="cobalt-card-featured rounded-3xl p-8 md:p-12 text-center space-y-6">
          <div className="cobalt-pill inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-bold">
            Direct Talent Network • Faster Decisions • Proven Fit
          </div>

          <h1 className="text-4xl md:text-6xl font-extrabold tracking-tight text-white max-w-3xl mx-auto leading-tight">
            Hire proven talent. Without the noise.
          </h1>

          <p className="text-base md:text-lg text-slate-200 max-w-2xl mx-auto leading-relaxed">
            Employers receive qualified, ready-to-hire shortlists. Candidates connect directly with
            decision-makers in minutes.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <a
              href="#jobs"
              className="cobalt-btn px-6 py-3.5 rounded-xl font-bold text-xs inline-flex items-center gap-2"
            >
              <Briefcase className="w-4 h-4" />
              Browse Open Roles {!loading ? `(${jobs.length})` : ''}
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

          {/* 3 Clean Outcome Pillars (Zero Proprietary Mechanics Exposed) */}
          <div className="grid md:grid-cols-3 gap-4 pt-6 text-left">
            <div className="p-4 rounded-2xl bg-[#060b19]/90 border border-blue-400/25 space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-extrabold text-sky-300">
                <CheckCircle2 className="w-4 h-4 text-sky-300" />
                Qualified Shortlists
              </div>
              <p className="text-xs text-slate-200">
                Focus only on candidates who meet your standards from day one.
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-[#060b19]/90 border border-blue-400/25 space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-extrabold text-sky-300">
                <ShieldCheck className="w-4 h-4 text-sky-300" />
                Verified Readiness
              </div>
              <p className="text-xs text-slate-200">
                Built-in role alignment saves hours of manual resume sorting.
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-[#060b19]/90 border border-blue-400/25 space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-extrabold text-sky-300">
                <Building2 className="w-4 h-4 text-sky-300" />
                Streamlined Hiring
              </div>
              <p className="text-xs text-slate-200">
                Move from open role to confident offer inside one clean workspace.
              </p>
            </div>
          </div>
        </section>

        {/* Searchable Live Job Feed */}
        <section id="jobs" className="scroll-mt-20 space-y-6">
          <div className="cobalt-card p-5 rounded-2xl space-y-4">
            <div className="grid md:grid-cols-12 gap-3">
              <div className="md:col-span-6 relative">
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
                  value={locationQuery}
                  onChange={(e) => setLocationQuery(e.target.value)}
                  placeholder="City, State or Remote"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#060b19] border border-blue-400/35 focus:border-sky-300 focus:outline-none text-sm text-white"
                />
              </div>

              <div className="md:col-span-2">
                <select
                  value={modeFilter}
                  onChange={(e) =>
                    setModeFilter(e.target.value as 'all' | 'onsite' | 'hybrid' | 'remote')
                  }
                  aria-label="Filter by work mode"
                  className="w-full px-3 py-2.5 rounded-xl bg-[#060b19] border border-blue-400/35 text-sm text-white"
                >
                  <option value="all">All Modes</option>
                  <option value="onsite">On-Site</option>
                  <option value="hybrid">Hybrid</option>
                  <option value="remote">Remote</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="text-slate-200">
                {loading ? (
                  <span>Loading open roles...</span>
                ) : (
                  <span>
                    Showing <strong className="text-sky-300">{filteredJobs.length}</strong> open
                    positions
                  </span>
                )}
              </div>

              <div className="flex items-center gap-4">
                <label className="inline-flex items-center gap-2 text-slate-100 cursor-pointer font-semibold">
                  <input
                    type="checkbox"
                    checked={directOnly}
                    onChange={(e) => setDirectOnly(e.target.checked)}
                  />
                  Direct Employers Only
                </label>

                <Link href="/pricing" className="text-sky-300 hover:underline font-bold">
                  Employer Pricing &rarr;
                </Link>
              </div>
            </div>
          </div>

          {loading ? (
            <div className="cobalt-card p-12 rounded-2xl flex items-center justify-center gap-2.5 text-sm text-sky-200">
              <Loader2 className="w-5 h-5 animate-spin" />
              Loading open positions...
            </div>
          ) : filteredJobs.length === 0 ? (
            <div className="cobalt-card p-10 rounded-2xl text-center space-y-2">
              <p className="text-sm font-bold text-white">No matching roles found.</p>
              <p className="text-xs text-slate-200">
                Adjust your search filters above to view more opportunities.
              </p>
            </div>
          ) : (
            <div className="space-y-3.5">
              {filteredJobs.map((job) => (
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
