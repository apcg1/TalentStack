'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Brain,
  Briefcase,
  DollarSign,
  ExternalLink,
  MapPin,
  Search,
  Sparkles,
  Zap,
} from 'lucide-react';

export interface PublicJobCard {
  id: string;
  title: string;
  company_name: string;
  company_slug: string | null;
  company_logo_url: string | null;
  location: string;
  work_mode: string | null;
  employment_type: string | null;
  salary_range: string | null;
  required_skills: string[];
  is_featured: boolean;
  is_external: boolean;
  external_url: string | null;
  logic_enabled: boolean;
  created_at: string;
}

export default function HomeJobBoardClient({
  initialJobs,
}: {
  initialJobs: PublicJobCard[];
}) {
  const [query, setQuery] = useState('');
  const [locationQuery, setLocationQuery] = useState('');
  const [modeFilter, setModeFilter] = useState<'all' | 'remote' | 'hybrid' | 'onsite'>('all');
  const [directOnly, setDirectOnly] = useState(false);

  const filtered = useMemo(() => {
    return initialJobs.filter((job) => {
      if (directOnly && job.is_external) return false;

      if (modeFilter !== 'all') {
        const wm = (job.work_mode || 'onsite').toLowerCase();
        if (wm !== modeFilter) return false;
      }

      if (query.trim()) {
        const q = query.toLowerCase();
        const hay = `${job.title} ${job.company_name} ${job.required_skills.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      if (locationQuery.trim()) {
        const lq = locationQuery.toLowerCase();
        if (!job.location.toLowerCase().includes(lq)) return false;
      }

      return true;
    });
  }, [initialJobs, query, locationQuery, modeFilter, directOnly]);

  return (
    <div className="space-y-6">
      {/* Search & Filter Bar */}
      <div className="cobalt-card p-5 rounded-2xl space-y-4">
        <div className="grid md:grid-cols-12 gap-3">
          <div className="md:col-span-6 relative">
            <Search className="w-4 h-4 text-sky-400 absolute left-3.5 top-3.5" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search job title, skill, or company..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#050811] border border-blue-500/30 text-sm text-white placeholder:text-slate-500"
            />
          </div>

          <div className="md:col-span-4 relative">
            <MapPin className="w-4 h-4 text-sky-400 absolute left-3.5 top-3.5" />
            <input
              type="text"
              value={locationQuery}
              onChange={(e) => setLocationQuery(e.target.value)}
              placeholder="City, State (e.g. Newark, NJ or Remote)"
              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#050811] border border-blue-500/30 text-sm text-white placeholder:text-slate-500"
            />
          </div>

          <div className="md:col-span-2">
            <select
              value={modeFilter}
              onChange={(e) =>
                setModeFilter(e.target.value as 'all' | 'remote' | 'hybrid' | 'onsite')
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
            Showing <strong className="text-sky-300">{filtered.length}</strong> open opportunities
          </div>

          <label className="inline-flex items-center gap-2 text-sky-200 cursor-pointer font-semibold">
            <input
              type="checkbox"
              checked={directOnly}
              onChange={(e) => setDirectOnly(e.target.checked)}
            />
            Direct Fast-Track Employers Only
          </label>
        </div>
      </div>

      {/* Job Cards */}
      {filtered.length === 0 ? (
        <div className="cobalt-card p-10 rounded-2xl text-center space-y-3">
          <p className="text-sm font-bold text-white">No matching roles found for this filter.</p>
          <p className="text-xs text-slate-400">
            Clear your search filters above or post a direct role to feature it first.
          </p>
        </div>
      ) : (
        <div className="space-y-3.5">
          {filtered.map((job) => (
            <div
              key={job.id}
              className={`${
                job.is_featured ? 'cobalt-card-featured' : 'cobalt-card'
              } p-5 rounded-2xl flex flex-col md:flex-row md:items-center justify-between gap-4 transition hover:border-sky-400/60`}
            >
              <div className="flex items-start gap-4">
                {job.company_logo_url ? (
                  <img
                    src={job.company_logo_url}
                    alt={job.company_name}
                    className="w-12 h-12 rounded-xl object-cover border border-blue-500/35 bg-slate-950 shrink-0"
                  />
                ) : (
                  <div className="w-12 h-12 rounded-xl bg-blue-950 border border-blue-500/35 flex items-center justify-center font-black text-sky-300 text-sm shrink-0">
                    {job.company_name.slice(0, 2).toUpperCase()}
                  </div>
                )}

                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    {job.company_slug ? (
                      <Link
                        href={`/companies/${job.company_slug}`}
                        className="text-xs font-bold text-sky-300 hover:underline"
                      >
                        {job.company_name}
                      </Link>
                    ) : (
                      <span className="text-xs font-bold text-sky-300">{job.company_name}</span>
                    )}

                    {job.is_featured && (
                      <span className="px-2 py-0.5 rounded-full bg-sky-400 text-slate-950 text-[10px] font-extrabold inline-flex items-center gap-1">
                        <Sparkles className="w-2.5 h-2.5" />
                        Featured
                      </span>
                    )}

                    {!job.is_external && (
                      <span className="cobalt-pill px-2 py-0.5 rounded-full text-[10px] font-bold inline-flex items-center gap-1">
                        <Zap className="w-2.5 h-2.5" />
                        Fast-Track Direct
                      </span>
                    )}

                    {job.logic_enabled && (
                      <span className="px-2 py-0.5 rounded-full bg-blue-950 border border-sky-400/35 text-sky-200 text-[10px] font-semibold inline-flex items-center gap-1">
                        <Brain className="w-2.5 h-2.5" />
                        AI Screen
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
                      {(job.work_mode || 'onsite').toUpperCase()}
                    </span>

                    {job.salary_range && (
                      <span className="inline-flex items-center gap-0.5 text-sky-300 font-bold">
                        <DollarSign className="w-3.5 h-3.5" />
                        {job.salary_range}
                      </span>
                    )}
                  </div>

                  {job.required_skills.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {job.required_skills.slice(0, 5).map((skill) => (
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
                <Link
                  href={`/jobs/${job.id}`}
                  className="cobalt-btn px-4 py-2.5 rounded-xl font-bold text-xs inline-flex items-center gap-1.5"
                >
                  {job.is_external ? (
                    <>
                      View Role
                      <ExternalLink className="w-3.5 h-3.5" />
                    </>
                  ) : (
                    <>
                      Fast-Track Apply
                      <Zap className="w-3.5 h-3.5" />
                    </>
                  )}
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
