import Link from 'next/link';
import { createClient } from '@supabase/supabase-js';
import {
  Brain,
  Briefcase,
  Building2,
  FileText,
  Sparkles,
  Target,
  Zap,
} from 'lucide-react';
import { getRuntimeEnv } from '@/lib/env';
import HomeJobBoardClient, { type PublicJobCard } from '@/components/HomeJobBoardClient';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const env = await getRuntimeEnv();
  let jobs: PublicJobCard[] = [];

  if (env.supabaseUrl && env.supabasePublishableKey) {
    try {
      const supabase = createClient(env.supabaseUrl, env.supabasePublishableKey);
      const nowIso = new Date().toISOString();

      const { data } = await supabase
        .from('jobs')
        .select(
          'id, title, company_name, company_slug, company_logo_url, location, work_mode, employment_type, salary_range, required_skills, is_featured, is_external, external_url, logic_enabled, created_at'
        )
        .eq('status', 'open')
        .or(`expires_at.is.null,expires_at.gt.${nowIso}`)
        .order('is_featured', { ascending: false })
        .order('is_external', { ascending: true })
        .order('created_at', { ascending: false })
        .limit(120);

      jobs = (data || []).map((row) => ({
        id: String(row.id),
        title: row.title || 'Open Role',
        company_name: row.company_name || 'Hiring Partner',
        company_slug: row.company_slug ?? null,
        company_logo_url: row.company_logo_url ?? null,
        location: row.location || 'United States',
        work_mode: row.work_mode ?? 'onsite',
        employment_type: row.employment_type ?? 'FULL_TIME',
        salary_range: row.salary_range ?? null,
        required_skills: Array.isArray(row.required_skills) ? row.required_skills : [],
        is_featured: Boolean(row.is_featured),
        is_external: Boolean(row.is_external),
        external_url: row.external_url ?? null,
        logic_enabled: Boolean(row.logic_enabled),
        created_at: row.created_at || nowIso,
      }));
    } catch {
      jobs = [];
    }
  }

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
            role screens. Employers let Autonomous AI hunt, test, and rank top talent automatically.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <a
              href="#jobs"
              className="cobalt-btn px-6 py-3.5 rounded-xl font-extrabold text-xs inline-flex items-center gap-2"
            >
              <Briefcase className="w-4 h-4" />
              Browse Live Jobs ({jobs.length})
            </a>

            <Link
              href="/resume-builder"
              className="px-6 py-3.5 rounded-xl bg-slate-900/90 hover:bg-slate-900 border border-sky-400/40 text-sky-200 font-bold text-xs inline-flex items-center gap-2 transition"
            >
              <FileText className="w-4 h-4 text-sky-400" />
              Free AI Resume Writer
            </Link>

            <Link
              href="/post-job"
              className="px-6 py-3.5 rounded-xl bg-blue-950/70 hover:bg-blue-900/70 border border-blue-400/35 text-white font-bold text-xs inline-flex items-center gap-2 transition"
            >
              <Sparkles className="w-4 h-4 text-sky-300" />
              Employers: Deploy Job Slot ($99/mo)
            </Link>
          </div>

          {/* 3 Value Pillars */}
          <div className="grid md:grid-cols-3 gap-4 pt-6 text-left">
            <div className="p-4 rounded-2xl bg-[#050811]/85 border border-blue-500/25 space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-extrabold text-sky-300">
                <Target className="w-4 h-4 text-sky-400" />
                Autonomous AI Headhunter
              </div>
              <p className="text-xs text-slate-300">
                Scans open-to-work &amp; layoff signals daily, inviting high-fit candidates to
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
                multi-board XML reach.
              </p>
            </div>
          </div>
        </section>

        {/* Live Searchable Job Board */}
        <section id="jobs" className="scroll-mt-20">
          <HomeJobBoardClient initialJobs={jobs} />
        </section>
      </main>
    </div>
  );
}
