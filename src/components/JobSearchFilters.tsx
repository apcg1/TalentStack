'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Search, MapPin, SlidersHorizontal, X } from 'lucide-react';

export interface SearchFilterValues {
  q: string;
  loc: string;
  mode: string;
  type: string;
  minSalary: string;
  days: string;
}

export default function JobSearchFilters({
  initialFilters,
}: {
  initialFilters: SearchFilterValues;
}) {
  const router = useRouter();
  const [q, setQ] = useState(initialFilters.q);
  const [loc, setLoc] = useState(initialFilters.loc);
  const [mode, setMode] = useState(initialFilters.mode);
  const [type, setType] = useState(initialFilters.type);
  const [minSalary, setMinSalary] = useState(initialFilters.minSalary);
  const [days, setDays] = useState(initialFilters.days);

  const hasActiveFilters = Boolean(q || loc || mode || type || minSalary || days);

  function pushFilters(overrides?: Partial<SearchFilterValues>) {
    const next: SearchFilterValues = {
      q: overrides?.q ?? q,
      loc: overrides?.loc ?? loc,
      mode: overrides?.mode ?? mode,
      type: overrides?.type ?? type,
      minSalary: overrides?.minSalary ?? minSalary,
      days: overrides?.days ?? days,
    };

    const params = new URLSearchParams();
    if (next.q.trim()) params.set('q', next.q.trim());
    if (next.loc.trim()) params.set('loc', next.loc.trim());
    if (next.mode) params.set('mode', next.mode);
    if (next.type) params.set('type', next.type);
    if (next.minSalary) params.set('minSalary', next.minSalary);
    if (next.days) params.set('days', next.days);

    const qs = params.toString();
    router.push(qs ? `/?${qs}#jobs` : '/#jobs');
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    pushFilters();
  }

  function handleClear() {
    setQ('');
    setLoc('');
    setMode('');
    setType('');
    setMinSalary('');
    setDays('');
    router.push('/#jobs');
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="mt-10 max-w-4xl mx-auto p-4 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-3 text-left"
    >
      {/* Primary Keyword + Location Row */}
      <div className="grid md:grid-cols-[1fr_1fr_auto] gap-3">
        <div className="flex items-center gap-2.5 bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 focus-within:border-emerald-500">
          <Search className="w-4 h-4 text-slate-500 shrink-0" />
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Job title, skill, or company..."
            className="bg-transparent w-full text-sm text-white placeholder-slate-500 focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-2.5 bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 focus-within:border-emerald-500">
          <MapPin className="w-4 h-4 text-slate-500 shrink-0" />
          <input
            type="text"
            value={loc}
            onChange={(e) => setLoc(e.target.value)}
            placeholder="City, state, or Remote..."
            className="bg-transparent w-full text-sm text-white placeholder-slate-500 focus:outline-none"
          />
        </div>

        <button
          type="submit"
          className="px-6 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm transition cursor-pointer"
        >
          Search Jobs
        </button>
      </div>

      {/* Secondary Filter Dropdowns */}
      <div className="flex flex-wrap items-center gap-2.5 pt-1">
        <span className="inline-flex items-center gap-1.5 text-xs text-slate-400 mr-1">
          <SlidersHorizontal className="w-3.5 h-3.5" />
          Filters:
        </span>

        <select
          value={mode}
          onChange={(e) => {
            setMode(e.target.value);
            pushFilters({ mode: e.target.value });
          }}
          className="rounded-lg bg-slate-950 border border-slate-800 px-3 py-1.5 text-xs text-slate-200 focus:border-emerald-500 focus:outline-none"
        >
          <option value="">Any Work Mode</option>
          <option value="remote">100% Remote</option>
          <option value="hybrid">Hybrid</option>
          <option value="onsite">On-site</option>
        </select>

        <select
          value={type}
          onChange={(e) => {
            setType(e.target.value);
            pushFilters({ type: e.target.value });
          }}
          className="rounded-lg bg-slate-950 border border-slate-800 px-3 py-1.5 text-xs text-slate-200 focus:border-emerald-500 focus:outline-none"
        >
          <option value="">Any Job Type</option>
          <option value="FULL_TIME">Full-Time</option>
          <option value="PART_TIME">Part-Time</option>
          <option value="CONTRACTOR">Contract</option>
          <option value="TEMPORARY">Temporary</option>
          <option value="INTERN">Internship</option>
        </select>

        <select
          value={minSalary}
          onChange={(e) => {
            setMinSalary(e.target.value);
            pushFilters({ minSalary: e.target.value });
          }}
          className="rounded-lg bg-slate-950 border border-slate-800 px-3 py-1.5 text-xs text-slate-200 focus:border-emerald-500 focus:outline-none"
        >
          <option value="">Any Salary</option>
          <option value="50000">$50k+ / yr</option>
          <option value="75000">$75k+ / yr</option>
          <option value="100000">$100k+ / yr</option>
          <option value="130000">$130k+ / yr</option>
          <option value="160000">$160k+ / yr</option>
        </select>

        <select
          value={days}
          onChange={(e) => {
            setDays(e.target.value);
            pushFilters({ days: e.target.value });
          }}
          className="rounded-lg bg-slate-950 border border-slate-800 px-3 py-1.5 text-xs text-slate-200 focus:border-emerald-500 focus:outline-none"
        >
          <option value="">Any Date</option>
          <option value="1">Last 24 hours</option>
          <option value="7">Last 7 days</option>
          <option value="30">Last 30 days</option>
        </select>

        {hasActiveFilters && (
          <button
            type="button"
            onClick={handleClear}
            className="ml-auto inline-flex items-center gap-1 text-xs text-slate-400 hover:text-white transition cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            Clear all
          </button>
        )}
      </div>
    </form>
  );
}
