import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  MapPin,
  DollarSign,
  Clock,
  CheckCircle2,
  ExternalLink,
  Globe,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import QuickApplyButton from '@/components/QuickApplyButton';

export const dynamic = 'force-dynamic';

interface CompanyPreview {
  slug: string;
  name: string;
  tagline: string | null;
  logo_url: string | null;
  website_url: string | null;
  industry: string | null;
  company_size: string | null;
  highlights: string[] | null;
  verified: boolean;
}

interface JobDetail {
  id: string;
  title: string;
  company_name: string;
  location: string;
  salary_range: string | null;
  salary_min: number | null;
  salary_max: number | null;
  salary_currency: string | null;
  salary_period: string | null;
  work_mode: string | null;
  employment_type: string | null;
  description: string;
  required_skills: string[] | null;
  status: string;
  created_at: string;
  expires_at: string | null;
  is_external: boolean | null;
  external_apply_url: string | null;
  companies: CompanyPreview | null;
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

function escapeHtml(text: string) {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function formatDescriptionHtml(text: string) {
  return text
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p>${escapeHtml(p).replace(/\n/g, '<br />')}</p>`)
    .join('');
}

function normalizeUrl(url: string) {
  const trimmed = url.trim();
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

async function getJob(id: string): Promise<JobDetail | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('jobs')
    .select(
      '*, companies(slug, name, tagline, logo_url, website_url, industry, company_size, highlights, verified)'
    )
    .eq('id', id)
    .single();

  if (error || !data) return null;
  return data as unknown as JobDetail;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const job = await getJob(id);

  if (!job) {
    return { title: 'Job Not Found | TalentStack' };
  }

  return {
    title: `${job.title} at ${job.company_name} | TalentStack`,
    description: job.description.slice(0, 155),
  };
}

export default async function JobDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const job = await getJob(id);

  if (!job) {
    notFound();
  }

  // Check current viewer's auth, role, resume readiness, and existing application
  let isSignedIn = false;
  let userRole: string | null = null;
  let hasResume = false;
  let resumeFilename: string | null = null;
  let alreadyApplied = false;
  let existingStatus: string | null = null;
  let existingScore: number | null = null;

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (user) {
      isSignedIn = true;
      const [{ data: profile }, { data: candidate }, { data: existingApp }] = await Promise.all([
        supabase.from('profiles').select('role').eq('id', user.id).maybeSingle(),
        supabase
          .from('candidate_profiles')
          .select('resume_url, resume_filename, resume_text')
          .eq('id', user.id)
          .maybeSingle(),
        supabase
          .from('applications')
          .select('id, status, ai_match_score')
          .eq('job_id', job.id)
          .eq('candidate_id', user.id)
          .maybeSingle(),
      ]);

      userRole = profile?.role || 'candidate';
      hasResume = Boolean(candidate?.resume_url || candidate?.resume_text);
      resumeFilename = candidate?.resume_filename || (candidate?.resume_text ? 'AI Built Resume' : null);

      if (existingApp) {
        alreadyApplied = true;
        existingStatus = existingApp.status;
        existingScore = existingApp.ai_match_score;
      }
    }
  } catch {
    // Allow anonymous view cleanly
  }

  const company = job.companies;
  const isRemote = job.work_mode === 'remote';
  const postedDate = new Date(job.created_at).toISOString();
  const validThrough = job.expires_at
    ? new Date(job.expires_at).toISOString()
    : new Date(new Date(job.created_at).getTime() + 30 * 86_400_000).toISOString();

  const jobPostingJsonLd: Record<string, unknown> = {
    '@context': 'https://schema.org/',
    '@type': 'JobPosting',
    title: job.title,
    description: formatDescriptionHtml(job.description || ''),
    identifier: {
      '@type': 'PropertyValue',
      name: job.company_name,
      value: job.id,
    },
    datePosted: postedDate,
    validThrough,
    employmentType: job.employment_type || 'FULL_TIME',
    directApply: !job.is_external,
    hiringOrganization: {
      '@type': 'Organization',
      name: job.company_name,
      ...(company?.website_url ? { sameAs: normalizeUrl(company.website_url) } : {}),
      ...(company?.logo_url ? { logo: company.logo_url } : {}),
    },
  };

  if (isRemote) {
    jobPostingJsonLd.jobLocationType = 'TELECOMMUTE';
    jobPostingJsonLd.applicantLocationRequirements = {
      '@type': 'Country',
      name: 'USA',
    };
  } else {
    jobPostingJsonLd.jobLocation = {
      '@type': 'Place',
      address: {
        '@type': 'PostalAddress',
        addressLocality: job.location,
        addressCountry: 'US',
      },
    };
  }

  if (job.salary_min || job.salary_max) {
    jobPostingJsonLd.baseSalary = {
      '@type': 'MonetaryAmount',
      currency: job.salary_currency || 'USD',
      value: {
        '@type': 'QuantitativeValue',
        ...(job.salary_min ? { minValue: job.salary_min } : {}),
        ...(job.salary_max ? { maxValue: job.salary_max } : {}),
        unitText: job.salary_period || 'YEAR',
      },
    };
  }

  const paragraphs = (job.description || '')
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jobPostingJsonLd).replace(/</g, '\\u003c'),
        }}
      />

      <header className="border-b border-slate-800/80 bg-slate-950/80 backdrop-blur sticky top-0 z-50">
        <div className="max-w-5xl mx-auto px-6 h-16 flex items-center justify-between">
          <Link
            href="/#jobs"
            className="flex items-center gap-2 text-sm text-slate-400 hover:text-white transition"
          >
            <ArrowLeft className="w-4 h-4" />
            All Jobs
          </Link>
          <Link
            href="/post-job"
            className="text-xs font-semibold px-3.5 py-2 rounded-lg bg-emerald-500 text-slate-950 hover:bg-emerald-400 transition"
          >
            Post a Job
          </Link>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-6 py-12 grid lg:grid-cols-[1fr_340px] gap-10">
        {/* Main Job Details */}
        <article className="space-y-8">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              {job.work_mode && WORK_MODE_LABELS[job.work_mode] && (
                <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-300 border border-emerald-500/20">
                  {WORK_MODE_LABELS[job.work_mode]}
                </span>
              )}
              {job.employment_type && EMPLOYMENT_TYPE_LABELS[job.employment_type] && (
                <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-slate-800 text-slate-300">
                  {EMPLOYMENT_TYPE_LABELS[job.employment_type]}
                </span>
              )}
            </div>

            <h1 className="text-3xl md:text-4xl font-extrabold tracking-tight text-white">
              {job.title}
            </h1>

            <div className="flex flex-wrap items-center gap-5 text-sm text-slate-400">
              {company?.slug ? (
                <Link
                  href={`/companies/${company.slug}`}
                  className="inline-flex items-center gap-1.5 text-slate-200 hover:text-emerald-400 font-medium transition"
                >
                  <Building2 className="w-4 h-4 text-emerald-400" />
                  {job.company_name}
                </Link>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-slate-200 font-medium">
                  <Building2 className="w-4 h-4 text-emerald-400" />
                  {job.company_name}
                </span>
              )}

              <span className="inline-flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-slate-500" />
                {job.location}
              </span>
              {job.salary_range && (
                <span className="inline-flex items-center gap-1.5 text-emerald-300 font-medium">
                  <DollarSign className="w-4 h-4" />
                  {job.salary_range}
                </span>
              )}
              <span className="inline-flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-slate-500" />
                Posted{' '}
                {new Date(job.created_at).toLocaleDateString('en-US', {
                  month: 'short',
                  day: 'numeric',
                  year: 'numeric',
                })}
              </span>
            </div>
          </div>

          {job.required_skills && job.required_skills.length > 0 && (
            <div className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800">
              <h2 className="text-xs uppercase tracking-wider text-slate-400 font-semibold mb-3">
                Key Skills &amp; Match Criteria
              </h2>
              <div className="flex flex-wrap gap-2">
                {job.required_skills.map((skill) => (
                  <span
                    key={skill}
                    className="text-xs px-3 py-1.5 rounded-lg bg-emerald-500/10 text-emerald-300 border border-emerald-500/20"
                  >
                    {skill}
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-4 text-slate-300 leading-relaxed text-[15px]">
            <h2 className="text-xl font-bold text-white">About This Role</h2>
            {paragraphs.map((paragraph, idx) => (
              <p key={idx} className="whitespace-pre-line">
                {paragraph}
              </p>
            ))}
          </div>
        </article>

        {/* Right Sidebar: Quick Apply + Branded Company Preview */}
        <aside className="space-y-6">
          <div className="p-6 rounded-2xl bg-slate-900/70 border border-slate-800 sticky top-24 space-y-5">
            <div>
              <h2 className="font-bold text-lg text-white">Apply for this role</h2>
              <p className="text-xs text-slate-400 mt-1">
                {job.is_external
                  ? 'This listing is hosted on an external partner board.'
                  : 'Instant AI skill matching sends your strengths directly to the hiring team.'}
              </p>
            </div>

            {job.is_external && job.external_apply_url ? (
              <a
                href={job.external_apply_url}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm transition"
              >
                Apply on Partner Site
                <ExternalLink className="w-4 h-4" />
              </a>
            ) : (
              <QuickApplyButton
                jobId={job.id}
                isSignedIn={isSignedIn}
                userRole={userRole}
                hasResume={hasResume}
                resumeFilename={resumeFilename}
                initialApplied={alreadyApplied}
                initialStatus={existingStatus}
                initialScore={existingScore}
              />
            )}

            <div className="pt-4 border-t border-slate-800 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-sm text-white">{job.company_name}</span>
                {company?.verified && (
                  <span className="inline-flex items-center gap-1 text-[11px] text-emerald-400">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Verified
                  </span>
                )}
              </div>

              {company?.tagline && <p className="text-xs text-slate-400">{company.tagline}</p>}

              <div className="flex flex-wrap gap-2 text-xs text-slate-400">
                {company?.industry && <span>{company.industry}</span>}
                {company?.company_size && <span>• {company.company_size} employees</span>}
              </div>

              {company?.highlights && company.highlights.length > 0 && (
                <ul className="space-y-1.5 pt-1">
                  {company.highlights.slice(0, 3).map((item) => (
                    <li key={item} className="flex items-center gap-2 text-xs text-slate-300">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              )}

              <div className="flex flex-col gap-2 pt-2">
                {company?.slug && (
                  <Link
                    href={`/companies/${company.slug}`}
                    className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-medium text-white transition"
                  >
                    View Company Page
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                )}

                {company?.website_url && (
                  <a
                    href={normalizeUrl(company.website_url)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 text-xs text-emerald-400 hover:text-emerald-300 pt-1"
                  >
                    <Globe className="w-3.5 h-3.5" />
                    Company Website
                  </a>
                )}
              </div>
            </div>
          </div>
        </aside>
      </main>
    </div>
  );
}
