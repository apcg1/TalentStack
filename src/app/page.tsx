import Link from 'next/link';
import {
  Sparkles,
  Briefcase,
  DollarSign,
  ArrowRight,
  MapPin,
  Clock,
  Building2,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import JobSearchFilters, { type SearchFilterValues } from '@/components/JobSearchFilters';

export const dynamic = 'force-dynamic';

interface JobListing {
  id: string;
  title: string;
  company_name: string;
  location: string;
  salary_range: string | null;
  salary_min: number | null;
  salary_max: number | null;
  work_mode: string | null;
  employment_type: string | null;
  required_skills: string[] | null;
  created_at: string;
  is_external: boolean | null;
}

const WORK_MODE_LABELS: Record<string, string> = {
  remote: '100% Remote',
  hybrid: 'Hybrid',
  onsite: 'On-site',
};

const EMPLOYMENT_TYPE_LABELS: Record<string, string> = {
  FULL_TIME: 'Full-Time',
  PART_TIME: 'Part-Time',
  CONTRACTOR: 'Contract',
  TEMPORARY: 'Temporary',
  INTERN: 'Internship',
};

function formatRelativeDate(isoDate: string) {
  const diffMs = Date.now() - new Date(isoDate).getTime();
  const diffDays = Math.max(0, Math.floor(diffMs / 86_400_000));
  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return '1d ago';
  if (diffDays < 30) return `${diffDays}d ago`;
  return new Date(isoDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const raw = await searchParams;
  const filters: SearchFilterValues = {
    q: typeof raw.q === 'string' ? raw.q.trim() : '',
    loc: typeof raw.loc === 'string' ? raw.loc.trim() : '',
    mode: typeof raw.mode === 'string' ? raw.mode : '',
    type: typeof raw.type === 'string' ? raw.type : '',
    minSalary: typeof raw.minSalary === 'string' ? raw.minSalary : '',
    days: typeof raw.days === 'string' ? raw.days : '',
  };

  const hasFilters = Boolean(
    filters.q || filters.loc || filters.mode || filters.type || filters.minSalary || filters.days
  );

  let jobs: JobListing[] = [];
  let isSignedIn = false;
  let userRole = 'employer';

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    isSignedIn = Boolean(user);

    if (user) {
      const { data: userProfile } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', user.id)
        .maybeSingle();
      userRole = userProfile?.role || 'candidate';
    }

    let query = supabase
      .from('jobs')
      .select(
        'id, title, company_name, location, salary_range, salary_min, salary_max, work_mode, employment_type, required_skills, created_at, is_external'
      )
      .eq('status', 'open')
      .order('created_at', { ascending: false })
      .limit(50);

    if (filters.q) {
      query = query.textSearch('search_vector', filters.q, {
        type: 'websearch',
        config: 'english',
      });
    }

    if (filters.loc) {
      query = query.ilike('location', `%${filters.loc}%`);
    }

    if (filters.mode) {
      query = query.eq('work_mode', filters.mode);
    }

    if (filters.type) {
      query = query.eq('employment_type', filters.type);
    }

    if (filters.minSalary) {
      const minVal = Number(filters.minSalary);
      if (!Number.isNaN(minVal) && minVal > 0) {
        query = query.or(`salary_max.gte.${minVal},salary_min.gte.${minVal}`);
      }
    }

    if (filters.days) {
      const daysNum = Number(filters.days);
      if (!Number.isNaN(daysNum) && daysNum > 0) {
        const cutoff = new Date(Date.now() - daysNum * 86_400_000).toISOString();
        query = query.gte('created_at', cutoff);
      }
    }

    const { data } = await query;
    if (data) {
      jobs = data as JobListing[];
    }
  } catch {
    jobs = [];
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Navigation */}
      <header className="border-b border-slate-800/80 bg-slate-950/80 backdrop-blur sticky top-0 z-50">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2 font-bold text-xl tracking-tight">
            <span className="bg-emerald-500 text-slate-950 px-2 py-0.5 rounded font-extrabold">
              TS
            </span>
            <span>TalentStack</span>
          </Link>

          <nav className="flex items-center gap-5 text-sm font-medium text-slate-300">
            <Link href="#jobs" className="hover:text-white transition hidden sm:inline">
              Browse Jobs
            </Link>
            <Link href="/resume-builder" className="hover:text-white transition hidden sm:inline">
              Resume Writer
            </Link>
            <Link
              href="/post-job"
              className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold transition"
            >
              Post a Job
            </Link>
            <Link
              href={
                isSignedIn
                  ? userRole === 'employer'
                    ? '/dashboard/employer'
                    : '/dashboard/candidate'
                  : '/login'
              }
              className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-white transition"
            >
              {isSignedIn ? 'Dashboard' : 'Sign In'}
            </Link>
          </nav>
        </div>
      </header>

      {/* Hero + Live Multi-Filter Search */}
      <section className="max-w-6xl mx-auto px-6 pt-16 pb-14 text-center">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-semibold mb-6">
          <Sparkles className="w-3.5 h-3.5" />
          AI-Automated Hiring at a Fraction of Legacy Board Costs
        </div>

        <h1 className="text-4xl md:text-6xl font-extrabold tracking-tight max-w-3xl mx-auto leading-tight">
          Hire top talent without the{' '}
          <span className="text-emerald-400">bloated job board tax.</span>
        </h1>

        <p className="mt-5 text-lg text-slate-400 max-w-2xl mx-auto">
          Search verified roles with transparent pay, or let TalentStack AI write your job post and
          rank applicants automatically.
        </p>

        <JobSearchFilters initialFilters={filters} />

        {/* Value Props */}
        <div className="mt-14 grid md:grid-cols-3 gap-6 text-left">
          <div className="p-6 rounded-2xl bg-slate-900/60 border border-slate-800">
            <DollarSign className="w-6 h-6 text-emerald-400 mb-3" />
            <h3 className="font-semibold text-white">Flat, Predictable Pricing</h3>
            <p className="mt-2 text-sm text-slate-400">
              No unpredictable daily ad spend or $500+ single-post fees. Built for lean teams.
            </p>
          </div>
          <div className="p-6 rounded-2xl bg-slate-900/60 border border-slate-800">
            <Sparkles className="w-6 h-6 text-emerald-400 mb-3" />
            <h3 className="font-semibold text-white">AI Job Builder &amp; Screening</h3>
            <p className="mt-2 text-sm text-slate-400">
              Enter 3 bullet points and our AI generates a complete listing and extracts key skills.
            </p>
          </div>
          <div className="p-6 rounded-2xl bg-slate-900/60 border border-slate-800">
            <Briefcase className="w-6 h-6 text-emerald-400 mb-3" />
            <h3 className="font-semibold text-white">Google for Jobs Ready</h3>
            <p className="mt-2 text-sm text-slate-400">
              Every listing publishes with rich JobPosting structured data for organic search reach.
            </p>
          </div>
        </div>
      </section>

      {/* Live Job Feed */}
      <section id="jobs" className="max-w-6xl mx-auto px-6 py-16 border-t border-slate-800/80">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-8">
          <div>
            <h2 className="text-2xl font-bold">
              {hasFilters ? 'Matching Opportunities' : 'Latest Opportunities'}
            </h2>
            <p className="text-sm text-slate-400 mt-1">
              {jobs.length} {jobs.length === 1 ? 'open role' : 'open roles'} found
            </p>
          </div>
          <Link
            href="/post-job"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-emerald-400 hover:text-emerald-300"
          >
            Hiring? Post a role with AI
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        {jobs.length === 0 ? (
          <div className="p-12 rounded-2xl bg-slate-900/50 border border-dashed border-slate-800 text-center">
            <p className="text-lg font-semibold text-white">
              {hasFilters ? 'No jobs match your current filters' : 'No open jobs published yet'}
            </p>
            <p className="text-sm text-slate-400 mt-2">
              {hasFilters
                ? 'Try widening your location, salary threshold, or search keywords.'
                : 'Publish your first AI-generated job listing to see it appear live here.'}
            </p>
            <div className="mt-6 flex items-center justify-center gap-3">
              {hasFilters && (
                <Link
                  href="/#jobs"
                  className="px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-sm font-medium text-white transition"
                >
                  Reset Filters
                </Link>
              )}
              <Link
                href="/post-job"
                className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-sm font-semibold transition"
              >
                Post a Job with AI
              </Link>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {jobs.map((job) => (
              <div
                key={job.id}
                className="p-6 rounded-2xl bg-slate-900/50 border border-slate-800 hover:border-emerald-500/40 transition flex flex-col sm:flex-row sm:items-center justify-between gap-5"
              >
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <Link
                      href={`/jobs/${job.id}`}
                      className="font-semibold text-lg text-white hover:text-emerald-400 transition"
                    >
                      {job.title}
                    </Link>

                    {job.salary_range && (
                      <span className="text-xs px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-300 border border-emerald-500/20 font-medium">
                        {job.salary_range}
                      </span>
                    )}

                    {job.work_mode && WORK_MODE_LABELS[job.work_mode] && (
                      <span className="text-xs px-2.5 py-0.5 rounded-full bg-slate-800 text-slate-300">
                        {WORK_MODE_LABELS[job.work_mode]}
                      </span>
                    )}

                    {job.employment_type && EMPLOYMENT_TYPE_LABELS[job.employment_type] && (
                      <span className="text-xs px-2.5 py-0.5 rounded-full bg-slate-800 text-slate-300">
                        {EMPLOYMENT_TYPE_LABELS[job.employment_type]}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-4 text-sm text-slate-400">
                    <span className="inline-flex items-center gap-1.5">
                      <Building2 className="w-4 h-4 text-slate-500" />
                      {job.company_name}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="w-4 h-4 text-slate-500" />
                      {job.location}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Clock className="w-4 h-4 text-slate-500" />
                      {formatRelativeDate(job.created_at)}
                    </span>
                  </div>

                  {job.required_skills && job.required_skills.length > 0 && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {job.required_skills.slice(0, 6).map((skill) => (
                        <span
                          key={skill}
                          className="text-xs px-2.5 py-1 rounded-md bg-slate-950 text-slate-300 border border-slate-800"
                        >
                          {skill}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <Link
                  href={`/jobs/${job.id}`}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-emerald-500 hover:text-slate-950 font-medium text-sm transition shrink-0"
                >
                  View Role
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
