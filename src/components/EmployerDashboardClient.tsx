'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Building2,
  Briefcase,
  Sparkles,
  ExternalLink,
  Plus,
  X,
  Save,
  Loader2,
  CheckCircle2,
  PauseCircle,
  PlayCircle,
  Trash2,
  LogOut,
  MapPin,
  DollarSign,
  Users,
  Download,
  AlertCircle,
  MessageSquare,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

export interface DashboardCompany {
  id: string;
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
}

export interface DashboardJob {
  id: string;
  title: string;
  company_name: string;
  location: string;
  salary_range: string | null;
  work_mode: string | null;
  status: string;
  created_at: string;
}

export interface ApplicantAiBrief {
  strengths?: string;
  gaps?: string;
  interview_question?: string;
}

export interface DashboardApplicant {
  id: string;
  job_id: string;
  job_title: string;
  candidate_id: string;
  candidate_name: string;
  candidate_email: string | null;
  candidate_headline: string | null;
  cover_note: string | null;
  resume_url: string | null;
  resume_filename: string | null;
  ai_match_score: number | null;
  ai_brief: ApplicantAiBrief | null;
  status: string;
  created_at: string;
}

const SUGGESTED_HIGHLIGHTS = [
  '100% Paid Health Insurance',
  '401(k) Company Match',
  'Flexible / Remote Friendly',
  'Transparent Pay',
  'Fast 48h Applicant Review',
  'Paid Training & Certifications',
  'Performance Bonuses',
  'Veteran-Owned Business',
];

const COMPANY_SIZES = ['1–10', '11–50', '51–200', '201–500', '500+'];

const APPLICATION_STATUSES = [
  { value: 'submitted', label: 'Submitted' },
  { value: 'reviewed', label: 'Reviewed' },
  { value: 'interviewing', label: 'Interviewing' },
  { value: 'offer', label: 'Offer' },
  { value: 'rejected', label: 'Not a Fit' },
];

function slugify(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function getScoreBadgeClasses(score: number | null) {
  if (score === null) return 'bg-slate-800 text-slate-300 border-slate-700';
  if (score >= 80) return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40';
  if (score >= 60) return 'bg-amber-500/15 text-amber-300 border-amber-500/40';
  return 'bg-slate-800 text-slate-300 border-slate-700';
}

export default function EmployerDashboardClient({
  userId,
  userEmail,
  defaultCompanyName,
  initialCompany,
  initialJobs,
  initialApplicants,
}: {
  userId: string;
  userEmail: string;
  defaultCompanyName: string;
  initialCompany: DashboardCompany | null;
  initialJobs: DashboardJob[];
  initialApplicants: DashboardApplicant[];
}) {
  const router = useRouter();
  const supabase = createClient();

  const [activeTab, setActiveTab] = useState<'applicants' | 'jobs' | 'brand'>(
    initialApplicants.length > 0 ? 'applicants' : initialCompany ? 'jobs' : 'brand'
  );

  // Company Brand State
  const [companyId, setCompanyId] = useState<string | null>(initialCompany?.id ?? null);
  const [name, setName] = useState(initialCompany?.name || defaultCompanyName || '');
  const [slug, setSlug] = useState(initialCompany?.slug || slugify(defaultCompanyName || ''));
  const [slugEditedManually, setSlugEditedManually] = useState(Boolean(initialCompany?.slug));
  const [tagline, setTagline] = useState(initialCompany?.tagline || '');
  const [industry, setIndustry] = useState(initialCompany?.industry || '');
  const [companySize, setCompanySize] = useState(initialCompany?.company_size || '11–50');
  const [headquarters, setHeadquarters] = useState(initialCompany?.headquarters || '');
  const [websiteUrl, setWebsiteUrl] = useState(initialCompany?.website_url || '');
  const [logoUrl, setLogoUrl] = useState(initialCompany?.logo_url || '');
  const [bannerUrl, setBannerUrl] = useState(initialCompany?.banner_url || '');
  const [description, setDescription] = useState(initialCompany?.description || '');
  const [highlights, setHighlights] = useState<string[]>(initialCompany?.highlights || []);
  const [newHighlight, setNewHighlight] = useState('');

  const [savingBrand, setSavingBrand] = useState(false);
  const [brandMessage, setBrandMessage] = useState('');
  const [brandError, setBrandError] = useState('');

  // Jobs State
  const [jobs, setJobs] = useState<DashboardJob[]>(initialJobs);
  const [busyJobId, setBusyJobId] = useState<string | null>(null);
  const [jobsError, setJobsError] = useState('');

  // Applicants State
  const [applicants, setApplicants] = useState<DashboardApplicant[]>(initialApplicants);
  const [jobFilter, setJobFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [busyAppId, setBusyAppId] = useState<string | null>(null);
  const [appError, setAppError] = useState('');

  const openCount = jobs.filter((j) => j.status === 'open').length;
  const topMatchesCount = applicants.filter((a) => (a.ai_match_score ?? 0) >= 80).length;

  const filteredApplicants = applicants.filter((app) => {
    if (jobFilter !== 'all' && app.job_id !== jobFilter) return false;
    if (statusFilter !== 'all' && app.status !== statusFilter) return false;
    return true;
  });

  function handleNameChange(value: string) {
    setName(value);
    if (!slugEditedManually) {
      setSlug(slugify(value));
    }
  }

  function addHighlight(text: string) {
    const cleaned = text.trim();
    if (!cleaned) return;
    if (highlights.some((h) => h.toLowerCase() === cleaned.toLowerCase())) {
      setNewHighlight('');
      return;
    }
    setHighlights((prev) => [...prev, cleaned]);
    setNewHighlight('');
  }

  function removeHighlight(target: string) {
    setHighlights((prev) => prev.filter((item) => item !== target));
  }

  async function handleSaveCompany(e: React.FormEvent) {
    e.preventDefault();
    setBrandError('');
    setBrandMessage('');

    const cleanSlug = slugify(slug || name);
    if (!name.trim() || !cleanSlug) {
      setBrandError('Company name and a valid URL slug are required.');
      return;
    }

    setSavingBrand(true);

    try {
      const payload = {
        owner_id: userId,
        name: name.trim(),
        slug: cleanSlug,
        tagline: tagline.trim() || null,
        industry: industry.trim() || null,
        company_size: companySize || null,
        headquarters: headquarters.trim() || null,
        website_url: websiteUrl.trim() || null,
        logo_url: logoUrl.trim() || null,
        banner_url: bannerUrl.trim() || null,
        description: description.trim() || null,
        highlights,
        updated_at: new Date().toISOString(),
      };

      let savedId = companyId;

      if (companyId) {
        const { error } = await supabase
          .from('companies')
          .update(payload)
          .eq('id', companyId)
          .eq('owner_id', userId);

        if (error) throw error;
      } else {
        const { data, error } = await supabase
          .from('companies')
          .insert(payload)
          .select('id')
          .single();

        if (error) throw error;
        savedId = data.id;
        setCompanyId(data.id);
      }

      setSlug(cleanSlug);
      setSlugEditedManually(true);

      if (savedId) {
        await supabase
          .from('jobs')
          .update({ company_id: savedId })
          .eq('employer_id', userId)
          .is('company_id', null);
      }

      setBrandMessage('Company brand page saved and synced with your job listings!');
      router.refresh();
    } catch (err: unknown) {
      const pgErr = err as { code?: string; message?: string };
      if (pgErr?.code === '23505') {
        setBrandError(
          'That URL slug is already taken. Try adding your city or industry (e.g., acme-logistics-nj).'
        );
      } else {
        setBrandError(pgErr?.message || 'Failed to save company page.');
      }
    } finally {
      setSavingBrand(false);
    }
  }

  async function handleToggleJobStatus(job: DashboardJob) {
    setJobsError('');
    setBusyJobId(job.id);
    const nextStatus = job.status === 'open' ? 'closed' : 'open';

    try {
      const { error } = await supabase
        .from('jobs')
        .update({ status: nextStatus })
        .eq('id', job.id)
        .eq('employer_id', userId);

      if (error) throw error;

      setJobs((prev) =>
        prev.map((item) => (item.id === job.id ? { ...item, status: nextStatus } : item))
      );
      router.refresh();
    } catch (err: unknown) {
      setJobsError(err instanceof Error ? err.message : 'Could not update job status.');
    } finally {
      setBusyJobId(null);
    }
  }

  async function handleDeleteJob(jobId: string) {
    if (!window.confirm('Delete this job listing permanently?')) return;
    setJobsError('');
    setBusyJobId(jobId);

    try {
      const { error } = await supabase
        .from('jobs')
        .delete()
        .eq('id', jobId)
        .eq('employer_id', userId);

      if (error) throw error;

      setJobs((prev) => prev.filter((item) => item.id !== jobId));
      setApplicants((prev) => prev.filter((app) => app.job_id !== jobId));
      router.refresh();
    } catch (err: unknown) {
      setJobsError(err instanceof Error ? err.message : 'Could not delete job.');
    } finally {
      setBusyJobId(null);
    }
  }

  async function handleUpdateApplicantStatus(appId: string, nextStatus: string) {
    setAppError('');
    setBusyAppId(appId);

    try {
      const { error } = await supabase
        .from('applications')
        .update({ status: nextStatus, updated_at: new Date().toISOString() })
        .eq('id', appId);

      if (error) throw error;

      setApplicants((prev) =>
        prev.map((item) => (item.id === appId ? { ...item, status: nextStatus } : item))
      );
      router.refresh();
    } catch (err: unknown) {
      setAppError(err instanceof Error ? err.message : 'Failed to update applicant status.');
    } finally {
      setBusyAppId(null);
    }
  }

  async function handleDownloadApplicantResume(resumePath: string) {
    setAppError('');
    try {
      const { data, error } = await supabase.storage
        .from('resumes')
        .createSignedUrl(resumePath, 60);

      if (error || !data?.signedUrl) {
        throw error || new Error('Could not generate secure download link.');
      }

      window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
    } catch (err: unknown) {
      setAppError(
        err instanceof Error ? err.message : 'Unable to download candidate resume.'
      );
    }
  }

  async function handleSignOut() {
    await supabase.auth.signOut();
    router.refresh();
    router.push('/');
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Top Bar */}
      <header className="border-b border-slate-800/80 bg-slate-950/80 backdrop-blur sticky top-0 z-50">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <Link href="/" className="flex items-center gap-2 font-bold text-lg tracking-tight">
              <span className="bg-emerald-500 text-slate-950 px-2 py-0.5 rounded font-extrabold text-sm">
                TS
              </span>
              <span>TalentStack</span>
            </Link>
            <span className="hidden sm:inline-block text-xs px-2.5 py-0.5 rounded-full bg-slate-900 border border-slate-800 text-slate-400">
              Employer Portal
            </span>
          </div>

          <div className="flex items-center gap-3">
            {companyId && slug && (
              <Link
                href={`/companies/${slug}`}
                className="hidden sm:inline-flex items-center gap-1.5 text-xs font-medium px-3.5 py-2 rounded-lg bg-slate-900 border border-slate-800 hover:border-emerald-500/40 text-emerald-300 transition"
              >
                View Public Page
                <ExternalLink className="w-3.5 h-3.5" />
              </Link>
            )}
            <Link
              href="/post-job"
              className="inline-flex items-center gap-1.5 text-xs font-semibold px-3.5 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 transition"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Post Job with AI
            </Link>
            <button
              type="button"
              onClick={handleSignOut}
              title="Sign Out"
              className="p-2 rounded-lg bg-slate-900 border border-slate-800 text-slate-400 hover:text-white transition cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-6 py-10 space-y-8">
        {/* Header & Tab Switcher */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">
              {name || 'Employer Dashboard'}
            </h1>
            <p className="text-sm text-slate-400 mt-1">
              Signed in as {userEmail} — review AI-ranked applicants, manage jobs, and update your
              brand page.
            </p>
          </div>

          <div className="inline-flex flex-wrap rounded-xl bg-slate-900 p-1 border border-slate-800 self-start">
            <button
              type="button"
              onClick={() => setActiveTab('applicants')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                activeTab === 'applicants'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              Applicants ({applicants.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('jobs')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                activeTab === 'jobs'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Briefcase className="w-3.5 h-3.5" />
              Jobs ({jobs.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('brand')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                activeTab === 'brand'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Building2 className="w-3.5 h-3.5" />
              Company Page
            </button>
          </div>
        </div>

        {/* Metrics Summary */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="p-4 rounded-2xl bg-slate-900/60 border border-slate-800">
            <div className="text-xs text-slate-400">Active Open Roles</div>
            <div className="text-2xl font-bold text-white mt-1">{openCount}</div>
          </div>
          <div className="p-4 rounded-2xl bg-slate-900/60 border border-slate-800">
            <div className="text-xs text-slate-400">Total Applicants</div>
            <div className="text-2xl font-bold text-white mt-1">{applicants.length}</div>
          </div>
          <div className="p-4 rounded-2xl bg-slate-900/60 border border-slate-800">
            <div className="text-xs text-slate-400">Top AI Matches (80+)</div>
            <div className="text-2xl font-bold text-emerald-400 mt-1">{topMatchesCount}</div>
          </div>
          <div className="p-4 rounded-2xl bg-slate-900/60 border border-slate-800">
            <div className="text-xs text-slate-400">Syndication Feed</div>
            <div className="text-xs font-semibold mt-2">
              <a
                href="/api/feeds/jobs.xml"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-emerald-400 hover:text-emerald-300"
              >
                /api/feeds/jobs.xml
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        </div>

        {/* TAB 1: AI-RANKED APPLICANTS */}
        {activeTab === 'applicants' && (
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-slate-400">
                Sorted automatically by <strong className="text-emerald-400">AI Match Score</strong>{' '}
                (highest first).
              </p>

              <div className="flex flex-wrap gap-2">
                <select
                  value={jobFilter}
                  onChange={(e) => setJobFilter(e.target.value)}
                  className="rounded-lg bg-slate-900 border border-slate-800 px-3 py-1.5 text-xs text-slate-200 focus:border-emerald-500 focus:outline-none"
                >
                  <option value="all">All Roles</option>
                  {jobs.map((job) => (
                    <option key={job.id} value={job.id}>
                      {job.title}
                    </option>
                  ))}
                </select>

                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="rounded-lg bg-slate-900 border border-slate-800 px-3 py-1.5 text-xs text-slate-200 focus:border-emerald-500 focus:outline-none"
                >
                  <option value="all">All Statuses</option>
                  {APPLICATION_STATUSES.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {appError && (
              <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs">
                {appError}
              </div>
            )}

            {filteredApplicants.length === 0 ? (
              <div className="p-12 rounded-2xl bg-slate-900/50 border border-dashed border-slate-800 text-center">
                <Users className="w-10 h-10 text-slate-600 mx-auto mb-3" />
                <h2 className="text-lg font-semibold text-white">No applicants to review yet</h2>
                <p className="text-sm text-slate-400 mt-1">
                  When candidates click Quick Apply on your listings, TalentStack AI scores their
                  fit and displays a 3-bullet hiring brief here.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {filteredApplicants.map((app) => (
                  <div
                    key={app.id}
                    className="p-6 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-4"
                  >
                    {/* Candidate Top Row */}
                    <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <h3 className="font-bold text-lg text-white">{app.candidate_name}</h3>
                          <span
                            className={`inline-flex items-center gap-1 text-xs font-bold px-2.5 py-0.5 rounded-full border ${getScoreBadgeClasses(
                              app.ai_match_score
                            )}`}
                          >
                            <Sparkles className="w-3 h-3" />
                            {app.ai_match_score !== null
                              ? `${app.ai_match_score}% Match`
                              : 'Pending Score'}
                          </span>
                        </div>

                        {app.candidate_headline && (
                          <p className="text-sm text-slate-300">{app.candidate_headline}</p>
                        )}

                        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400 pt-0.5">
                          <span>
                            Applied for{' '}
                            <Link
                              href={`/jobs/${app.job_id}`}
                              className="text-emerald-400 hover:underline font-medium"
                            >
                              {app.job_title}
                            </Link>
                          </span>
                          {app.candidate_email && (
                            <a
                              href={`mailto:${app.candidate_email}`}
                              className="hover:text-white underline"
                            >
                              {app.candidate_email}
                            </a>
                          )}
                          <span>
                            {new Date(app.created_at).toLocaleDateString('en-US', {
                              month: 'short',
                              day: 'numeric',
                            })}
                          </span>
                        </div>
                      </div>

                      {/* Resume Download + Status Control */}
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {app.resume_url && (
                          <button
                            type="button"
                            onClick={() => handleDownloadApplicantResume(app.resume_url!)}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-white transition cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5 text-emerald-400" />
                            Resume
                          </button>
                        )}

                        <select
                          disabled={busyAppId === app.id}
                          value={app.status}
                          onChange={(e) => handleUpdateApplicantStatus(app.id, e.target.value)}
                          className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs font-semibold text-white focus:border-emerald-500 focus:outline-none cursor-pointer"
                        >
                          {APPLICATION_STATUSES.map((s) => (
                            <option key={s.value} value={s.value}>
                              {s.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {/* 3-Bullet AI Employer Brief */}
                    {app.ai_brief && (
                      <div className="grid md:grid-cols-3 gap-3 pt-2">
                        <div className="p-3.5 rounded-xl bg-slate-950/80 border border-slate-800 space-y-1">
                          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Strengths
                          </div>
                          <p className="text-xs text-slate-300 leading-relaxed">
                            {app.ai_brief.strengths || 'Strong overall profile alignment.'}
                          </p>
                        </div>

                        <div className="p-3.5 rounded-xl bg-slate-950/80 border border-slate-800 space-y-1">
                          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-amber-400">
                            <AlertCircle className="w-3.5 h-3.5" />
                            Gaps to Verify
                          </div>
                          <p className="text-xs text-slate-300 leading-relaxed">
                            {app.ai_brief.gaps || 'No major gaps flagged.'}
                          </p>
                        </div>

                        <div className="p-3.5 rounded-xl bg-slate-950/80 border border-slate-800 space-y-1">
                          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-sky-400">
                            <MessageSquare className="w-3.5 h-3.5" />
                            Ask in Interview
                          </div>
                          <p className="text-xs text-slate-300 leading-relaxed">
                            {app.ai_brief.interview_question ||
                              'Ask about their highest-impact recent project.'}
                          </p>
                        </div>
                      </div>
                    )}

                    {/* Optional Candidate Cover Note */}
                    {app.cover_note && (
                      <div className="p-3.5 rounded-xl bg-slate-950/50 border border-slate-800/80 text-xs text-slate-300">
                        <span className="text-slate-500 font-semibold">Candidate Note: </span>
                        {app.cover_note}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* TAB 2: MANAGE JOB LISTINGS */}
        {activeTab === 'jobs' && (
          <section className="space-y-4">
            {jobsError && (
              <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs">
                {jobsError}
              </div>
            )}

            {jobs.length === 0 ? (
              <div className="p-12 rounded-2xl bg-slate-900/50 border border-dashed border-slate-800 text-center">
                <Briefcase className="w-10 h-10 text-slate-600 mx-auto mb-3" />
                <h2 className="text-lg font-semibold text-white">No jobs posted yet</h2>
                <p className="text-sm text-slate-400 mt-1">
                  Use TalentStack AI to turn 3 bullet points into a live, searchable job listing.
                </p>
                <Link
                  href="/post-job"
                  className="inline-flex items-center gap-2 mt-6 px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm transition"
                >
                  <Sparkles className="w-4 h-4" />
                  Create First Job Post
                </Link>
              </div>
            ) : (
              <div className="space-y-3">
                {jobs.map((job) => {
                  const isOpen = job.status === 'open';
                  const isBusy = busyJobId === job.id;
                  const roleAppCount = applicants.filter((a) => a.job_id === job.id).length;

                  return (
                    <div
                      key={job.id}
                      className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <Link
                            href={`/jobs/${job.id}`}
                            className="font-semibold text-base text-white hover:text-emerald-400 transition"
                          >
                            {job.title}
                          </Link>
                          <span
                            className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${
                              isOpen
                                ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                                : 'bg-slate-800 text-slate-400'
                            }`}
                          >
                            {isOpen ? 'Open' : 'Paused'}
                          </span>
                          <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-slate-950 border border-slate-800 text-slate-300">
                            {roleAppCount} {roleAppCount === 1 ? 'applicant' : 'applicants'}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-4 text-xs text-slate-400">
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5 text-slate-500" />
                            {job.location}
                          </span>
                          {job.salary_range && (
                            <span className="inline-flex items-center gap-1 text-emerald-300">
                              <DollarSign className="w-3.5 h-3.5" />
                              {job.salary_range}
                            </span>
                          )}
                          <span>
                            Posted{' '}
                            {new Date(job.created_at).toLocaleDateString('en-US', {
                              month: 'short',
                              day: 'numeric',
                              year: 'numeric',
                            })}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <Link
                          href={`/jobs/${job.id}`}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 hover:border-slate-700 text-xs text-slate-200 transition"
                        >
                          View
                          <ExternalLink className="w-3.5 h-3.5" />
                        </Link>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleToggleJobStatus(job)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-xs text-white transition cursor-pointer"
                        >
                          {isBusy ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : isOpen ? (
                            <PauseCircle className="w-3.5 h-3.5 text-amber-400" />
                          ) : (
                            <PlayCircle className="w-3.5 h-3.5 text-emerald-400" />
                          )}
                          {isOpen ? 'Pause' : 'Reopen'}
                        </button>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleDeleteJob(job.id)}
                          className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-red-500/10 hover:bg-red-500/20 border border-red-500/20 disabled:opacity-50 text-xs text-red-300 transition cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Delete
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* TAB 3: COMPANY BRAND PAGE EDITOR */}
        {activeTab === 'brand' && (
          <form
            onSubmit={handleSaveCompany}
            className="grid lg:grid-cols-[1fr_360px] gap-8 items-start"
          >
            <div className="p-6 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-5">
              <div>
                <h2 className="text-lg font-bold text-white">Company Brand Identity</h2>
                <p className="text-xs text-slate-400 mt-1">
                  Powers your public storefront at /companies/{slug || 'your-company'} and links
                  automatically to every role you post.
                </p>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Company Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => handleNameChange(e.target.value)}
                    placeholder="e.g. Acme Logistics"
                    className="w-full rounded-xl bg-slate-950 border border-slate-800 px-4 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Public Page URL Slug *
                  </label>
                  <div className="flex items-center rounded-xl bg-slate-950 border border-slate-800 focus-within:border-emerald-500 overflow-hidden">
                    <span className="pl-3 text-xs text-slate-500 select-none">/companies/</span>
                    <input
                      type="text"
                      required
                      value={slug}
                      onChange={(e) => {
                        setSlugEditedManually(true);
                        setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''));
                      }}
                      placeholder="acme-logistics"
                      className="w-full bg-transparent px-1.5 py-2.5 text-sm text-emerald-300 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  One-Line Tagline
                </label>
                <input
                  type="text"
                  value={tagline}
                  onChange={(e) => setTagline(e.target.value)}
                  placeholder="e.g. Fast, reliable regional freight powered by people-first teams."
                  className="w-full rounded-xl bg-slate-950 border border-slate-800 px-4 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div className="grid sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Industry
                  </label>
                  <input
                    type="text"
                    value={industry}
                    onChange={(e) => setIndustry(e.target.value)}
                    placeholder="e.g. Logistics, Healthcare"
                    className="w-full rounded-xl bg-slate-950 border border-slate-800 px-4 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Company Size
                  </label>
                  <select
                    value={companySize}
                    onChange={(e) => setCompanySize(e.target.value)}
                    className="w-full rounded-xl bg-slate-950 border border-slate-800 px-4 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
                  >
                    {COMPANY_SIZES.map((size) => (
                      <option key={size} value={size}>
                        {size} employees
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Headquarters
                  </label>
                  <input
                    type="text"
                    value={headquarters}
                    onChange={(e) => setHeadquarters(e.target.value)}
                    placeholder="e.g. Newark, NJ"
                    className="w-full rounded-xl bg-slate-950 border border-slate-800 px-4 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Company Website
                </label>
                <input
                  type="text"
                  value={websiteUrl}
                  onChange={(e) => setWebsiteUrl(e.target.value)}
                  placeholder="https://acmelogistics.com"
                  className="w-full rounded-xl bg-slate-950 border border-slate-800 px-4 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Logo Image URL (optional)
                  </label>
                  <input
                    type="url"
                    value={logoUrl}
                    onChange={(e) => setLogoUrl(e.target.value)}
                    placeholder="https://.../logo.png"
                    className="w-full rounded-xl bg-slate-950 border border-slate-800 px-4 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Banner Image URL (optional)
                  </label>
                  <input
                    type="url"
                    value={bannerUrl}
                    onChange={(e) => setBannerUrl(e.target.value)}
                    placeholder="https://.../banner.jpg"
                    className="w-full rounded-xl bg-slate-950 border border-slate-800 px-4 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Full Company Description
                </label>
                <textarea
                  rows={8}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Tell candidates about your mission, workplace culture, and why top performers love working with you..."
                  className="w-full rounded-xl bg-slate-950 border border-slate-800 p-4 text-sm text-slate-200 leading-relaxed focus:border-emerald-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="space-y-6">
              <div className="p-6 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-4">
                <div>
                  <h2 className="text-base font-bold text-white">Company Highlights &amp; Perks</h2>
                  <p className="text-xs text-slate-400 mt-1">
                    Add standout benefits, culture wins, or awards shown on your company page.
                  </p>
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newHighlight}
                    onChange={(e) => setNewHighlight(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addHighlight(newHighlight);
                      }
                    }}
                    placeholder="e.g. 4-Day Workweek"
                    className="flex-1 rounded-xl bg-slate-950 border border-slate-800 px-3.5 py-2 text-xs focus:border-emerald-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => addHighlight(newHighlight)}
                    className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-emerald-500 hover:text-slate-950 text-xs font-semibold transition cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>

                {highlights.length > 0 && (
                  <div className="space-y-2">
                    {highlights.map((item) => (
                      <div
                        key={item}
                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-200"
                      >
                        <span className="flex items-center gap-2">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                          {item}
                        </span>
                        <button
                          type="button"
                          onClick={() => removeHighlight(item)}
                          className="text-emerald-300/70 hover:text-white cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <div className="pt-2 border-t border-slate-800">
                  <p className="text-[11px] text-slate-400 mb-2">Quick-add popular highlights:</p>
                  <div className="flex flex-wrap gap-1.5">
                    {SUGGESTED_HIGHLIGHTS.filter((s) => !highlights.includes(s)).map(
                      (suggestion) => (
                        <button
                          key={suggestion}
                          type="button"
                          onClick={() => addHighlight(suggestion)}
                          className="text-[11px] px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 hover:border-emerald-500/40 text-slate-300 hover:text-white transition cursor-pointer"
                        >
                          + {suggestion}
                        </button>
                      )
                    )}
                  </div>
                </div>
              </div>

              <div className="p-6 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-4">
                {brandError && (
                  <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs">
                    {brandError}
                  </div>
                )}

                {brandMessage && (
                  <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs">
                    {brandMessage}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={savingBrand}
                  className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-semibold text-sm transition cursor-pointer"
                >
                  {savingBrand ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Save className="w-4 h-4" />
                  )}
                  {companyId ? 'Save Company Page' : 'Publish Company Page'}
                </button>

                {companyId && slug && (
                  <Link
                    href={`/companies/${slug}`}
                    className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-medium text-xs transition"
                  >
                    Open Public Company Page
                    <ExternalLink className="w-3.5 h-3.5" />
                  </Link>
                )}
              </div>
            </div>
          </form>
        )}
      </main>
    </div>
  );
}
