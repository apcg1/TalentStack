import Link from 'next/link';
import { notFound } from 'next/navigation';
import { createClient } from '@supabase/supabase-js';
import {
  Briefcase,
  Building2,
  DollarSign,
  ExternalLink,
  MapPin,
  Shield,
} from 'lucide-react';
import { getRuntimeEnv } from '@/lib/env';
import { isStrictUsLocation } from '@/lib/jobs/usa';
import JobApplyAssessmentWidget from '@/components/JobApplyAssessmentWidget';
import {
  escapeHtmlText,
  safeJsonLdStringify,
  sanitizeExternalHttpUrl,
} from '@/lib/security/tokens';

export const dynamic = 'force-dynamic';

export default async function JobDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const env = await getRuntimeEnv();
  const supabase = createClient(env.supabaseUrl, env.supabasePublishableKey);

  const { data: job } = await supabase
    .from('jobs')
    .select('*')
    .eq('id', id)
    .maybeSingle();

  if (!job) notFound();
  if (Boolean(job.removed_by_admin) || job.moderation_status === 'removed') notFound();
  if (Boolean(job.is_external) && !isStrictUsLocation(job.location, job.salary_range)) notFound();

  const externalApplyHref = sanitizeExternalHttpUrl(
    job.external_apply_url ?? job.external_url ?? null
  );

  const isExpired =
    Boolean(job.expires_at) && new Date(job.expires_at).getTime() <= Date.now();
  const isOpen = job.status === 'open' && !isExpired;

  const escapedDescription = escapeHtmlText(job.description || '').replace(/\n/g, '<br/>');

  const jsonLd = {
    '@context': 'https://schema.org/',
    '@type': 'JobPosting',
    title: job.title,
    description: escapedDescription,
    datePosted: job.created_at,
    validThrough:
      job.expires_at ||
      new Date(new Date(job.created_at).getTime() + 30 * 86_400_000).toISOString(),
    employmentType: job.employment_type || 'FULL_TIME',
    hiringOrganization: {
      '@type': 'Organization',
      name: job.company_name,
      logo: sanitizeExternalHttpUrl(job.company_logo_url) || undefined,
    },
    jobLocation: {
      '@type': 'Place',
      address: {
        '@type': 'PostalAddress',
        addressLocality: job.location,
        addressCountry: 'US',
      },
    },
    ...(job.work_mode === 'remote' ? { jobLocationType: 'TELECOMMUTE' } : {}),
  };

  return (
    <div className="min-h-screen power-room-bg text-slate-100">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLdStringify(jsonLd) }}
      />
      <main className="max-w-5xl mx-auto px-6 py-12 grid lg:grid-cols-5 gap-8 items-start">
        <div className="lg:col-span-3 space-y-6">
          <div className="cobalt-card p-7 rounded-2xl space-y-4">
            <div className="flex items-start gap-4">
              {job.company_logo_url ? (
                <div
                  role="img"
                  aria-label={job.company_name}
                  style={{ backgroundImage: `url(${job.company_logo_url})` }}
                  className="w-14 h-14 rounded-xl bg-cover bg-center border border-blue-400/35 bg-slate-900 shrink-0"
                />
              ) : (
                <div className="w-14 h-14 rounded-xl bg-blue-950 border border-blue-400/35 flex items-center justify-center font-black text-sky-200 text-lg shrink-0">
                  {(job.company_name || 'TS').slice(0, 2).toUpperCase()}
                </div>
              )}
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  {job.company_slug ? (
                    <Link
                      href={`/companies/${job.company_slug}`}
                      className="text-xs font-bold text-sky-300 hover:underline inline-flex items-center gap-1"
                    >
                      <Building2 className="w-3.5 h-3.5" />
                      {job.company_name}
                    </Link>
                  ) : (
                    <span className="text-xs font-bold text-sky-300">{job.company_name}</span>
                  )}
                  {!job.is_external && (
                    <span className="cobalt-pill text-[10px] font-bold px-2 py-0.5 rounded-full">
                      Direct Shortlist Role
                    </span>
                  )}
                </div>
                <h1 className="text-2xl sm:text-3xl font-extrabold text-white">{job.title}</h1>
              </div>
            </div>

            <div className="flex flex-wrap gap-3 text-xs text-slate-100 pt-1">
              <span className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-[#060b19] border border-blue-400/25">
                <MapPin className="w-3.5 h-3.5 text-sky-300" />
                {job.location} ({(job.work_mode || 'onsite').toUpperCase()})
              </span>
              {job.salary_range && (
                <span className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-[#060b19] border border-sky-300/40 text-sky-200 font-bold">
                  <DollarSign className="w-3.5 h-3.5" />
                  {job.salary_range}
                </span>
              )}
              <span className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-[#060b19] border border-blue-400/25">
                <Briefcase className="w-3.5 h-3.5 text-sky-300" />
                {(job.employment_type || 'FULL_TIME').replace('_', ' ')}
              </span>
            </div>

            {Array.isArray(job.required_skills) && job.required_skills.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-2">
                {job.required_skills.map((skill: string) => (
                  <span
                    key={skill}
                    className="px-2.5 py-1 rounded-lg bg-blue-950/70 border border-blue-400/30 text-[11px] text-sky-100"
                  >
                    {skill}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="cobalt-card p-7 rounded-2xl space-y-4">
            <h2 className="text-lg font-bold text-white">Role Overview</h2>
            <div className="text-sm text-slate-100 whitespace-pre-line leading-relaxed">
              {job.description}
            </div>
            {job.required_license && (
              <div className="p-3.5 rounded-xl bg-[#060b19] border border-sky-300/35 text-xs text-slate-100 flex items-center gap-2">
                <Shield className="w-4 h-4 text-sky-300 shrink-0" />
                <span>
                  <strong>Required Credential:</strong> {job.required_license}
                </span>
              </div>
            )}
            <div className="pt-3 border-t border-blue-400/15 text-[11px] text-slate-300 leading-relaxed">
              <strong>Platform &amp; Safety Notice:</strong> TalentStack is an independent software
              venue and is not the hiring employer. Never pay an application fee or share SSNs or
              bank credentials during an online application. Review our{' '}
              <Link href="/disclaimer" className="text-sky-300 hover:underline">
                Hiring, Pre-Screen &amp; FCRA Disclaimer
              </Link>
              .
            </div>
          </div>
        </div>

        <div className="lg:col-span-2">
          {!isOpen ? (
            <div className="cobalt-card p-6 rounded-2xl space-y-3">
              <h3 className="text-lg font-bold text-white">Position Closed</h3>
              <p className="text-xs text-slate-200">
                This position is no longer accepting applications. Explore active roles on the job
                board.
              </p>
              <Link
                href="/#jobs"
                className="cobalt-btn w-full py-3 rounded-xl font-bold text-xs inline-flex items-center justify-center"
              >
                Browse Open Roles
              </Link>
            </div>
          ) : job.is_external ? (
            <div className="cobalt-card p-6 rounded-2xl space-y-4">
              <h3 className="text-lg font-bold text-white">Partner Listing</h3>
              <p className="text-xs text-slate-200">
                Continue directly to {job.company_name}&apos;s application portal below.
              </p>
              {externalApplyHref ? (
                <a
                  href={externalApplyHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="cobalt-btn w-full py-3 rounded-xl font-bold text-xs inline-flex items-center justify-center gap-2"
                >
                  Apply on Employer Site
                  <ExternalLink className="w-4 h-4" />
                </a>
              ) : (
                <p className="text-xs text-amber-200">
                  External application link unavailable for this listing.
                </p>
              )}
            </div>
          ) : (
            <JobApplyAssessmentWidget
              jobId={job.id}
              jobTitle={job.title}
              companyName={job.company_name}
            />
          )}
        </div>
      </main>
    </div>
  );
}
