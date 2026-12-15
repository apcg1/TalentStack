import Link from 'next/link';
import { Sparkles, Briefcase, DollarSign, ArrowRight, Search } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

const SAMPLE_JOBS = [
  {
    id: 'sample-1',
    title: 'Senior Full-Stack Engineer',
    company_name: 'Apex Cloud Systems',
    location: 'Remote (US)',
    salary_range: '$140k – $170k',
    required_skills: ['Next.js', 'TypeScript', 'PostgreSQL'],
  },
  {
    id: 'sample-2',
    title: 'Operations & Logistics Manager',
    company_name: 'MetroFreight Co.',
    location: 'Newark, NJ (Hybrid)',
    salary_range: '$85k – $105k',
    required_skills: ['Supply Chain', 'ERP', 'Team Leadership'],
  },
];

export default async function HomePage() {
  let displayJobs = SAMPLE_JOBS;

  try {
    const supabase = await createClient();
    const { data: jobs } = await supabase
      .from('jobs')
      .select('*')
      .eq('status', 'open')
      .order('created_at', { ascending: false });

    if (jobs && jobs.length > 0) {
      displayJobs = jobs;
    }
  } catch {
    // Falls back to sample jobs until Supabase env vars are active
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

          <nav className="flex items-center gap-6 text-sm font-medium text-slate-300">
            <Link href="#jobs" className="hover:text-white transition">
              Browse Jobs
            </Link>
            <Link href="/post-job" className="hover:text-white transition">
              For Employers
            </Link>
            <Link
              href="/login"
              className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-white transition"
            >
              Sign In
            </Link>
          </nav>
        </div>
      </header>

      {/* Hero Section */}
      <section className="max-w-6xl mx-auto px-6 pt-20 pb-16 text-center">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-semibold mb-6">
          <Sparkles className="w-3.5 h-3.5" />
          AI-Automated Hiring at a Fraction of Legacy Board Costs
        </div>

        <h1 className="text-4xl md:text-6xl font-extrabold tracking-tight max-w-3xl mx-auto leading-tight">
          Hire top talent without the{' '}
          <span className="text-emerald-400">bloated job board tax.</span>
        </h1>

        <p className="mt-6 text-lg text-slate-400 max-w-2xl mx-auto">
          TalentStack uses AI to write your job posts, screen incoming resumes, and surface
          your top 5 candidates automatically—flat transparent pricing, zero pay-per-click traps.
        </p>

        {/* Quick Search Bar */}
        <div className="mt-10 max-w-2xl mx-auto flex flex-col sm:flex-row gap-3">
          <div className="flex-1 flex items-center gap-3 bg-slate-900 border border-slate-800 rounded-xl px-4 py-3">
            <Search className="w-5 h-5 text-slate-500" />
            <input
              type="text"
              placeholder="Search role, skill, or keyword..."
              className="bg-transparent w-full text-sm text-white placeholder-slate-500 focus:outline-none"
            />
          </div>
          <Link
            href="/post-job"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm transition"
          >
            Post a Job with AI
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        {/* Value Props */}
        <div className="mt-16 grid md:grid-cols-3 gap-6 text-left">
          <div className="p-6 rounded-2xl bg-slate-900/60 border border-slate-800">
            <DollarSign className="w-6 h-6 text-emerald-400 mb-3" />
            <h3 className="font-semibold text-white">Flat, Predictable Pricing</h3>
            <p className="mt-2 text-sm text-slate-400">
              No unpredictable daily ad spend or $500+ single-post fees. Built for lean teams.
            </p>
          </div>
          <div className="p-6 rounded-2xl bg-slate-900/60 border border-slate-800">
            <Sparkles className="w-6 h-6 text-emerald-400 mb-3" />
            <h3 className="font-semibold text-white">AI Job Builder & Screening</h3>
            <p className="mt-2 text-sm text-slate-400">
              Enter 3 bullet points and our AI generates a complete listing and scores applicants.
            </p>
          </div>
          <div className="p-6 rounded-2xl bg-slate-900/60 border border-slate-800">
            <Briefcase className="w-6 h-6 text-emerald-400 mb-3" />
            <h3 className="font-semibold text-white">Verified Candidate Matches</h3>
            <p className="mt-2 text-sm text-slate-400">
              Stop sifting through 300 irrelevant resumes. Review ranked matches first.
            </p>
          </div>
        </div>
      </section>

      {/* Job Feed */}
      <section id="jobs" className="max-w-6xl mx-auto px-6 py-16 border-t border-slate-800/80">
        <div className="flex items-center justify-between mb-8">
          <h2 className="text-2xl font-bold">Latest Opportunities</h2>
          <span className="text-sm text-slate-400">{displayJobs.length} open roles</span>
        </div>

        <div className="space-y-4">
          {displayJobs.map((job: any) => (
            <div
              key={job.id}
              className="p-6 rounded-2xl bg-slate-900/50 border border-slate-800 hover:border-emerald-500/40 transition flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div>
                <div className="flex items-center gap-3">
                  <h3 className="font-semibold text-lg text-white">{job.title}</h3>
                  {job.salary_range && (
                    <span className="text-xs px-2.5 py-0.5 rounded-full bg-slate-800 text-slate-300">
                      {job.salary_range}
                    </span>
                  )}
                </div>
                <p className="text-sm text-slate-400 mt-1">
                  {job.company_name} • {job.location}
                </p>
                <div className="flex flex-wrap gap-2 mt-3">
                  {(job.required_skills || []).map((skill: string) => (
                    <span
                      key={skill}
                      className="text-xs px-2.5 py-1 rounded-md bg-emerald-500/10 text-emerald-300 border border-emerald-500/20"
                    >
                      {skill}
                    </span>
                  ))}
                </div>
              </div>

              <button className="px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-emerald-500 hover:text-slate-950 font-medium text-sm transition shrink-0">
                Quick Apply
              </button>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
