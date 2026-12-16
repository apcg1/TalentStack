'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Award,
  Brain,
  Briefcase,
  Building2,
  DollarSign,
  ExternalLink,
  FileText,
  Loader2,
  MapPin,
  Search,
  Sparkles,
  Target,
  Zap,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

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
  logicEnabled: boolean;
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
              logicEnabled: Boolean(row.logic_enabled),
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
      <main className="max-w-6xl mx-auto px-6 py-12 space-y-14">
        {/* Electric Cobalt Power Room Hero */}
        <section className="cobalt-card-featured rounded-3xl p-8 md:p-12 text-center space-y-6">
          <div className="cobalt-pill inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-bold">
            <Zap className="w-3.5 h-3.5 text-sky-300" />
            AI Hiring Engine • Autonomous Candidate Hunt • 3-Minute Fast-Track Apply
          </div>

          <h1 className="text-4xl md:text-6xl font-extrabold tracking-tight text-white max-w-4xl mx-auto leading-tight">
            Skip the resume black hole. Hire &amp; get hired at AI speed.
          </h1>

          <p className="text-base md:text-lg text-slate-300 max-w-2xl mx-auto leading-relaxed">
            Candidates fast-track straight to decision-makers with AI-built resumes and 3-minute
            role screens. Employers let Autonomous AI hunt, test, and rank top talent 24/7.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <a
              href="#jobs"
              className="cobalt-btn px-6 py-3.5 rounded-xl font-extrabold text-xs inline-flex items-center gap-2"
            >
              <Briefcase className="w-4 h-4" />
              Browse Live Jobs {!loading ? `(${jobs.length})` : ''}
            </a>

            <Link
              href="/resume-builder"
              className="px-6 py-3.5 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-sky-400/40 text-sky-200 font-bold text-xs inline-flex items-center gap-2 transition"
            >
              <FileText className="w-4 h-4 text-sky-400" />
              Free AI Resume Writer
            </Link>

            <Link
              href="/post-job"
              className="px-6 py-3.5 rounded-xl bg-blue-950/80 hover:bg-blue-900/80 border border-blue-400/40 text-white font-bold text-xs inline-flex items-center gap-2 transition"
            >
              <Sparkles className="w-4 h-4 text-sky-300" />
              Employers: Deploy Job Slot ($99/mo)
            </Link>
          </div>

          <div className="grid md:grid-cols-3 gap-4 pt-6 text-left">
            <div className="p-4 rounded-2xl bg-[#050811]/85 border border-blue-500/25 space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-extrabold text-sky-300">
                <Target className="w-4 h-4 text-sky-400" />
                Autonomous AI Headhunter
              </div>
              <p className="text-xs text-slate-300">
                Scans open-to-work &amp; transition signals daily, inviting high-fit candidates to
                screen automatically.
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-[#050811]/85 border border-blue-500/25 space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-extrabold text-sky-300">
                <Brain className="w-4 h-4 text-sky-400" />
                Role Knowledge + Applied Logic
              </div>
              <p className="text-xs text-slate-300">
                Adaptive 3-minute assessments score real operational judgment and analytical
                reasoning 0–100.
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-[#050811]/85 border border-blue-500/25 space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-extrabold text-sky-300">
                <Building2 className="w-4 h-4 text-sky-400" />
                10x Verified Company Hubs
              </div>
              <p className="text-xs text-slate-300">
                Transparent pay ranges, branded storefronts, editable AI Interview Toolkits, and
                multi-board XML syndication.
              </p>
            </div>
          </div>
        </section>

        {/* Searchable Live Job Feed */}
        <section id="jobs" className="scroll-mt-20 space-y-6">
          <div className="cobalt-card p-5 rounded-2xl space-y-4">
            <div className="grid md:grid-cols-12 gap-3">
              <div className="md:col-span-6 relative">
                <Search className="w-4 h-4 text-sky-400 absolute left-3.5 top-3.5" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search job title, skill, or company..."
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#050811] border border-blue-500/30 focus:border-sky-400 focus:outline-none text-sm text-white placeholder:text-slate-500"
                />
              </div>

              <div className="md:col-span-4 relative">
                <MapPin className="w-4 h-4 text-sky-400 absolute left-3.5 top-3.5" />
                <input
                  type="text"
                  value={locationQuery}
                  onChange={(e) => setLocationQuery(e.target.value)}
                  placeholder="City, State (e.g. Newark, NJ or Remote)"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#050811] border border-blue-500/30 focus:border-sky-400 focus:outline-none text-sm text-white placeholder:text-slate-500"
                />
              </div>

              <div className="md:col-span-2">
                <select
                  value={modeFilter}
                  onChange={(e) =>
                    setModeFilter(e.target.value as 'all' | 'onsite' | 'hybrid' | 'remote')
                  }
                  aria-label="Filter by work mode"
                  className="w-full px-3 py-2.5 rounded-xl bg-[#050811] border border-blue-500/30 text-sm text-white"
                >
                  <option value="all">All Modes</option>
                  <option value="onsite">On-Site</option>
                  <option value="hybrid">Hybrid</option>
                  <option value="remote">Remote</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="text-slate-300">
                {loading ? (
                  <span>Syncing live opportunities...</span>
                ) : (
                  <span>
                    Showing <strong className="text-sky-300">{filteredJobs.length}</strong> open
                    opportunities
                  </span>
                )}
              </div>

              <div className="flex items-center gap-4">
                <label className="inline-flex items-center gap-2 text-sky-200 cursor-pointer font-semibold">
                  <input
                    type="checkbox"
                    checked={directOnly}
                    onChange={(e) => setDirectOnly(e.target.checked)}
                  />
                  Direct Fast-Track Employers Only
                </label>

                <Link href="/pricing" className="text-sky-300 hover:underline font-semibold">
                  Employer Plans &rarr;
                </Link>
              </div>
            </div>
          </div>

          {loading ? (
            <div className="cobalt-card p-12 rounded-2xl flex items-center justify-center gap-2.5 text-sm text-sky-300">
              <Loader2 className="w-5 h-5 animate-spin" />
              Loading live job feed...
            </div>
          ) : filteredJobs.length === 0 ? (
            <div className="cobalt-card p-10 rounded-2xl text-center space-y-3">
              <p className="text-sm font-bold text-white">No matching roles found for this filter.</p>
              <p className="text-xs text-slate-400">
                Clear your search filters above or deploy a direct role to feature it at the top of
                search.
              </p>
            </div>
          ) : (
            <div className="space-y-3.5">
              {filteredJobs.map((job) => (
                <div
                  key={job.id}
                  className={`${
                    job.isFeatured ? 'cobalt-card-featured' : 'cobalt-card'
                  } p-5 rounded-2xl flex flex-col md:flex-row md:items-center justify-between gap-4 transition hover:border-sky-400/60`}
                >
                  <div className="flex items-start gap-4">
                    {job.companyLogoUrl ? (
                      <div
                        role="img"
                        aria-label={job.companyName}
                        style={{ backgroundImage: `url(${job.companyLogoUrl})` }}
                        className="w-12 h-12 rounded-xl bg-cover bg-center border border-blue-500/35 bg-slate-950 shrink-0"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-xl bg-blue-950 border border-blue-500/35 flex items-center justify-center font-black text-sky-300 text-sm shrink-0">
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
                          <span className="px-2 py-0.5 rounded-full bg-sky-400 text-slate-950 text-[10px] font-extrabold inline-flex items-center gap-1">
                            <Award className="w-2.5 h-2.5" />
                            Featured
                          </span>
                        )}

                        {!job.isExternal && (
                          <span className="cobalt-pill px-2 py-0.5 rounded-full text-[10px] font-bold inline-flex items-center gap-1">
                            <Zap className="w-2.5 h-2.5" />
                            Fast-Track Direct
                          </span>
                        )}

                        {job.logicEnabled && (
                          <span className="px-2 py-0.5 rounded-full bg-blue-950 border border-sky-400/35 text-sky-200 text-[10px] font-semibold inline-flex items-center gap-1">
                            <Brain className="w-2.5 h-2.5" />
                            AI Logic Screen
                          </span>
                        )}
                      </div>

                      <Link
                        href={`/jobs/${job.id}`}
                        className="block text-lg font-extrabold text-white hover:text-sky-300 transition"
                      >
                        {job.title}
                      </Link>

                      <div className="flex flex-wrap items-center gap-3 text-xs text-slate-300">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-sky-400" />
                          {job.location}
                        </span>

                        <span className="inline-flex items-center gap-1">
                          <Briefcase className="w-3.5 h-3.5 text-sky-400" />
                          {job.workMode.toUpperCase()} • {job.employmentType.replace('_', ' ')}
                        </span>

                        {job.salaryRange && (
                          <span className="inline-flex items-center gap-0.5 text-sky-300 font-bold">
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
                              className="px-2 py-0.5 rounded-md bg-[#050811] border border-blue-500/20 text-[11px] text-slate-300"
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
                        Apply Externally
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
                            Fast-Track Apply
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
