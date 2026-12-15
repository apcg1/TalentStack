import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Briefcase,
  Building2,
  CheckCircle2,
  Clock,
  Globe,
  MapPin,
  Users,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

interface CompanyRecord {
  id: string;
  owner_id: string;
  slug: string;
  name: string;
  tagline: string | null;
  description: string | null;
  industry: string | null;
  company_size: string | null;
  headquarters: string | null;
  website_url: string | null;
  logo_url: string | null;
  banner_url: string | null;
  highlights: string[] | null;
  verified: boolean;
  created_at: string;
}

interface CompanyJob {
  id: string;
  title: string;
  location: string;
  salary_range: string | null;
  work_mode: string | null;
  employment_type: string | null;
  required_skills: string[] | null;
  created_at: string;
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

function normalizeUrl(url: string) {
  const trimmed = url.trim();
  if (!trimmed) return '';
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

function getInitials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('');
}

async function getCompanyBySlug(slug: string): Promise<CompanyRecord | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('companies')
    .select('*')
    .eq('slug', slug)
    .single();

  if (error || !data) return null;
  return data as CompanyRecord;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const company = await getCompanyBySlug(slug);

  if (!company) {
    return { title: 'Company Not Found | TalentStack' };
  }

  return {
    title: `${company.name} Careers & Open Roles | TalentStack`,
    description:
      company.tagline ||
      company.description?.slice(0, 155) ||
      `Explore open roles, culture highlights, and careers at ${company.name}.`,
  };
}

export default async function CompanyProfilePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const company = await getCompanyBySlug(slug);

  if (!company) {
    notFound();
  }

  const supabase = await createClient();
  const { data: jobsData } = await supabase
    .from('jobs')
    .select(
      'id, title, location, salary_range, work_mode, employment_type, required_skills, created_at'
    )
    .eq('status', 'open')
    .or(`company_id.eq.${company.id},employer_id.eq.${company.owner_id}`)
    .order('created_at', { ascending: false });

  const openJobs = (jobsData || []) as CompanyJob[];
  const highlights = company.highlights || [];
  const websiteHref = company.website_url ? normalizeUrl(company.website_url) : '';
  const descriptionParagraphs = (company.description || '')
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);

  const organizationJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: company.name,
    ...(company.tagline ? { slogan: company.tagline } : {}),
    ...(company.description ? { description: company.description } : {}),
    ...(websiteHref ? { url: websiteHref } : {}),
    ...(company.logo_url ? { logo: company.logo_url } : {}),
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(organizationJsonLd).replace(/</g, '\\u003c'),
        }}
      />

      {/* Top Navigation */}
      <header className="border-b border-slate-800/80 bg-slate-950/80 backdrop-blur sticky top-0 z-50">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
          <Link
            href="/#jobs"
            className="flex items-center gap-2 text-sm text-slate-400 hover:text-white transition"
          >
            <ArrowLeft className="w-4 h-4" />
            All Jobs
          </Link>

          <div className="flex items-center gap-3">
            <Link
              href="/dashboard/employer"
              className="text-xs font-medium px-3.5 py-2 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 hover:text-white transition"
            >
              Employer Dashboard
            </Link>
            <Link
              href="/post-job"
              className="text-xs font-semibold px-3.5 py-2 rounded-lg bg-emerald-500 text-slate-950 hover:bg-emerald-400 transition"
            >
              Post a Job
            </Link>
          </div>
        </div>
      </header>

      {/* Company Hero Banner */}
      <section className="relative border-b border-slate-800/80">
        <div className="h-44 sm:h-56 w-full overflow-hidden bg-gradient-to-r from-emerald-950 via-slate-900 to-slate-950 relative">
          {company.banner_url && (
            <img
              src={company.banner_url}
              alt={`${company.name} cover`}
              className="w-full h-full object-cover opacity-50"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/40 to-transparent" />
        </div>

        <div className="max-w-6xl mx-auto px-6 pb-8 -mt-14 relative">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-5">
            <div className="flex flex-col sm:flex-row sm:items-end gap-5">
              {/* Company Logo / Initials */}
              <div className="w-24 h-24 rounded-2xl bg-slate-900 border-2 border-slate-800 shadow-xl flex items-center justify-center overflow-hidden shrink-0">
                {company.logo_url ? (
                  <img
                    src={company.logo_url}
                    alt={`${company.name} logo`}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="text-2xl font-extrabold text-emerald-400">
                    {getInitials(company.name)}
                  </span>
                )}
              </div>

              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white">
                    {company.name}
                  </h1>
                  {company.verified && (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Verified Employer
                    </span>
                  )}
                </div>

                {company.tagline && (
                  <p className="text-base text-slate-300 max-w-2xl">{company.tagline}</p>
                )}

                <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-slate-400">
                  {company.industry && (
                    <span className="inline-flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5 text-slate-500" />
                      {company.industry}
                    </span>
                  )}
                  {company.company_size && (
                    <span className="inline-flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-slate-500" />
                      {company.company_size} employees
                    </span>
                  )}
                  {company.headquarters && (
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-slate-500" />
                      {company.headquarters}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              {websiteHref && (
                <a
                  href={websiteHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-800 hover:border-slate-700 text-sm font-medium text-slate-200 transition"
                >
                  <Globe className="w-4 h-4 text-emerald-400" />
                  Website
                </a>
              )}
              <a
                href="#open-roles"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm transition"
              >
                <Briefcase className="w-4 h-4" />
                {openJobs.length} Open {openJobs.length === 1 ? 'Role' : 'Roles'}
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Main Content Grid */}
      <main className="max-w-6xl mx-auto px-6 py-12 grid lg:grid-cols-[1fr_340px] gap-10">
        {/* Left Column: Full Description + Open Roles */}
        <div className="space-y-12">
          <section className="space-y-4">
            <h2 className="text-xl font-bold text-white">About {company.name}</h2>
            {descriptionParagraphs.length > 0 ? (
              <div className="space-y-4 text-slate-300 leading-relaxed text-[15px]">
                {descriptionParagraphs.map((paragraph, idx) => (
                  <p key={idx} className="whitespace-pre-line">
                    {paragraph}
                  </p>
                ))}
              </div>
            ) : (
              <p className="text-sm text-slate-400">
                {company.name} is actively hiring on TalentStack. Explore their open positions
                below.
              </p>
            )}
          </section>

          {/* Open Roles at This Company */}
          <section id="open-roles" className="space-y-5 pt-6 border-t border-slate-800/80">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold text-white">
                Open Roles at {company.name}
              </h2>
              <span className="text-xs text-slate-400">
                {openJobs.length} active {openJobs.length === 1 ? 'listing' : 'listings'}
              </span>
            </div>

            {openJobs.length === 0 ? (
              <div className="p-8 rounded-2xl bg-slate-900/50 border border-dashed border-slate-800 text-center">
                <p className="text-sm font-medium text-white">
                  No open roles posted right now
                </p>
                <p className="text-xs text-slate-400 mt-1">
                  Check back soon or browse other open positions on TalentStack.
                </p>
                <Link
                  href="/#jobs"
                  className="inline-flex items-center gap-1.5 mt-4 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-medium text-white transition"
                >
                  Browse All Jobs
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            ) : (
              <div className="space-y-4">
                {openJobs.map((job) => (
                  <div
                    key={job.id}
                    className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800 hover:border-emerald-500/40 transition flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/jobs/${job.id}`}
                          className="font-semibold text-base text-white hover:text-emerald-400 transition"
                        >
                          {job.title}
                        </Link>
                        {job.salary_range && (
                          <span className="text-xs px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-300 border border-emerald-500/20">
                            {job.salary_range}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-slate-500" />
                          {job.location}
                        </span>
                        {job.work_mode && WORK_MODE_LABELS[job.work_mode] && (
                          <span>• {WORK_MODE_LABELS[job.work_mode]}</span>
                        )}
                        {job.employment_type && EMPLOYMENT_TYPE_LABELS[job.employment_type] && (
                          <span>• {EMPLOYMENT_TYPE_LABELS[job.employment_type]}</span>
                        )}
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 text-slate-500" />
                          {new Date(job.created_at).toLocaleDateString('en-US', {
                            month: 'short',
                            day: 'numeric',
                          })}
                        </span>
                      </div>
                    </div>

                    <Link
                      href={`/jobs/${job.id}`}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-slate-800 hover:bg-emerald-500 hover:text-slate-950 font-medium text-xs transition shrink-0"
                    >
                      View Role
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Right Sidebar: Highlights & Snapshot */}
        <aside className="space-y-6">
          <div className="p-6 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-4">
            <div className="flex items-center gap-2">
              <Award className="w-4 h-4 text-emerald-400" />
              <h2 className="font-bold text-sm uppercase tracking-wider text-slate-200">
                Company Highlights
              </h2>
            </div>

            {highlights.length > 0 ? (
              <ul className="space-y-2.5">
                {highlights.map((item) => (
                  <li
                    key={item}
                    className="flex items-start gap-2.5 text-sm text-slate-200 bg-slate-950/70 border border-slate-800/80 rounded-xl px-3.5 py-2.5"
                  >
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-slate-400">
                No highlights added yet. Employers can showcase benefits, culture perks, and awards
                here.
              </p>
            )}
          </div>

          <div className="p-6 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-3 text-sm">
            <h2 className="font-bold text-xs uppercase tracking-wider text-slate-400">
              Company Snapshot
            </h2>
            <dl className="space-y-2.5 text-xs">
              <div className="flex justify-between gap-4">
                <dt className="text-slate-400">Industry</dt>
                <dd className="text-slate-200 font-medium text-right">
                  {company.industry || 'Not specified'}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-slate-400">Team Size</dt>
                <dd className="text-slate-200 font-medium text-right">
                  {company.company_size || 'Not specified'}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-slate-400">Headquarters</dt>
                <dd className="text-slate-200 font-medium text-right">
                  {company.headquarters || 'Not specified'}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-slate-400">Open Roles</dt>
                <dd className="text-emerald-400 font-semibold text-right">{openJobs.length}</dd>
              </div>
            </dl>
          </div>
        </aside>
      </main>
    </div>
  );
}
