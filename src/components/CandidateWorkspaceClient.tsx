'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  Briefcase,
  CheckCircle2,
  Copy,
  FileText,
  Loader2,
  MapPin,
  Printer,
  KeyRound,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import {
  DEFAULT_JOB_FILTER_PREFERENCES,
  JOB_FILTER_STORAGE_KEY,
  type GeoScopeMode,
  type JobFilterPreferences,
  type NearbyCityOption,
} from '@/lib/jobs/us-geo';

export interface CandidateApplicationRow {
  id: string;
  jobId: string;
  jobTitle: string;
  companyName: string;
  location: string;
  stage: string;
  screeningStatus: string;
  createdAt: string;
}

interface ResumeStructured {
  fullName: string;
  headline: string;
  email: string;
  phone: string;
  location: string;
  summary: string;
  skills: string[];
  experience: Array<{
    company: string;
    role: string;
    dates: string;
    bullets: string[];
  }>;
  education: Array<{
    school: string;
    degree: string;
    year: string;
  }>;
}

const STAGE_LABELS: Record<string, string> = {
  new: 'Application Received',
  screened: 'Under Employer Review',
  interviewing: 'Interview Stage',
  offer: 'Offer Extended',
  hired: 'Hired',
  archived: 'Closed',
};

export default function CandidateWorkspaceClient({
  userEmail,
  initialTab,
  applications,
  initialLocation = 'United States',
  detectedEdgeLocation = '',
  initialClosestCities = [],
  initialDefaultFilters = DEFAULT_JOB_FILTER_PREFERENCES,
}: {
  userEmail: string;
  initialTab: 'applications' | 'resume';
  applications: CandidateApplicationRow[];
  initialLocation?: string;
  detectedEdgeLocation?: string;
  initialClosestCities?: NearbyCityOption[];
  initialDefaultFilters?: JobFilterPreferences;
}) {
  const [tab, setTab] = useState<'applications' | 'resume'>(initialTab);

  // Candidate Default Location & Listing Filter Preferences
  const [defaultPrefs, setDefaultPrefs] = useState<JobFilterPreferences>({
    ...initialDefaultFilters,
    anchorLocation:
      initialDefaultFilters.anchorLocation || initialLocation || detectedEdgeLocation,
  });
  const [editingPrefs, setEditingPrefs] = useState(false);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [prefsSavedMsg, setPrefsSavedMsg] = useState('');

  // Embedded AI Resume Writer state inside Candidate Workspace
  const [fullName, setFullName] = useState('');
  const [targetRole, setTargetRole] = useState('');
  const [location, setLocation] = useState(initialLocation);
  const [phone, setPhone] = useState('');
  const [rawExperience, setRawExperience] = useState('');
  const [generating, setGenerating] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');

  const [resumeDoc, setResumeDoc] = useState<ResumeStructured | null>(null);
  const [plainResumeText, setPlainResumeText] = useState('');

  async function handleBuildResume(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setGenerating(true);
    setCopied(false);

    try {
      const res = await fetch('/api/ai-resume', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName,
          targetRole,
          email: userEmail,
          phone,
          location,
          rawText: rawExperience,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Unable to generate resume.');
      }

      if (data.resume) {
        setResumeDoc({
          fullName: data.resume.fullName || fullName || 'Candidate',
          headline: data.resume.headline || targetRole || 'Professional',
          email: data.resume.email || userEmail,
          phone: data.resume.phone || phone,
          location: data.resume.location || location,
          summary: data.resume.summary || '',
          skills: Array.isArray(data.resume.skills) ? data.resume.skills : [],
          experience: Array.isArray(data.resume.experience) ? data.resume.experience : [],
          education: Array.isArray(data.resume.education) ? data.resume.education : [],
        });
      }
      setPlainResumeText(data.resumeText || '');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Resume generation failed.');
    } finally {
      setGenerating(false);
    }
  }

  async function handleSaveCandidateDefaults(e: React.FormEvent) {
    e.preventDefault();
    setSavingPrefs(true);
    setPrefsSavedMsg('');
    try {
      const effectiveCity = defaultPrefs.useAutoLocation
        ? detectedEdgeLocation || initialLocation
        : defaultPrefs.anchorLocation.trim();

      const payload: JobFilterPreferences = {
        ...defaultPrefs,
        anchorLocation: effectiveCity,
      };

      try {
        window.localStorage.setItem(JOB_FILTER_STORAGE_KEY, JSON.stringify(payload));
      } catch {
        // ignore
      }

      await fetch('/api/preferences/filters', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'save_job_defaults',
          filters: payload,
          preferredLocation: effectiveCity,
        }),
      });

      setDefaultPrefs(payload);
      if (effectiveCity) setLocation(effectiveCity);
      setEditingPrefs(false);
      setPrefsSavedMsg('Saved your default target cities & job board filters.');
    } finally {
      setSavingPrefs(false);
    }
  }

  async function handleCopyText() {
    if (!plainResumeText) return;
    await navigator.clipboard.writeText(plainResumeText);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2500);
  }

  return (
    <div className="min-h-screen power-room-bg text-slate-100">
      <main className="max-w-6xl mx-auto px-6 py-10 space-y-8">
        {/* Workspace Header */}
        <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-blue-400/25 pb-6">
          <div>
            <h1 className="text-3xl font-extrabold text-white">Candidate Workspace</h1>
            <p className="text-sm text-slate-200 mt-1">
              Track your active applications and build your ATS-ready resume in one place.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
            <Link
              href="/auth/reset-password"
              className="px-3.5 py-2.5 rounded-xl bg-[#0c142c] border border-blue-400/35 text-white font-bold text-xs inline-flex items-center gap-1.5 hover:border-sky-300 transition"
            >
              <KeyRound className="w-3.5 h-3.5 text-sky-300" />
              Change Password
            </Link>
            <Link
              href="/#jobs"
              className="cobalt-btn px-4 py-2.5 rounded-xl font-bold text-xs inline-flex items-center gap-2"
            >
              <Briefcase className="w-4 h-4" />
              Browse Open Roles
            </Link>
          </div>
        </div>

        {/* Candidate Default Location, Closest Target Cities & Listing Filter Bar */}
        <section className="no-print cobalt-card p-5 rounded-2xl space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="cobalt-pill px-2.5 py-1 rounded-full font-bold inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-sky-300" />
                  Default Search Area:{' '}
                  {defaultPrefs.anchorLocation || detectedEdgeLocation || 'US + Closest Cities'}
                </span>
                <span className="text-slate-300">
                  Mode: <strong>{defaultPrefs.workMode.toUpperCase()}</strong> • Min Pay:{' '}
                  <strong>
                    {defaultPrefs.minAnnualPay > 0
                      ? `$${Math.round(defaultPrefs.minAnnualPay / 1000)}k+`
                      : 'Any'}
                  </strong>
                </span>
              </div>
              {initialClosestCities.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[11px]">
                  <span className="text-slate-300 font-semibold">Closest Target Cities:</span>
                  {initialClosestCities.map((c) => (
                    <Link
                      key={c.label}
                      href={`/?loc=${encodeURIComponent(c.label)}&scope=nearby_25#jobs`}
                      className="px-2.5 py-0.5 rounded-full bg-[#060b19] border border-blue-400/30 hover:border-sky-300 text-sky-200 font-semibold transition"
                    >
                      {c.label}
                    </Link>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setEditingPrefs((p) => !p)}
              className="px-3.5 py-2 rounded-xl bg-[#0c142c] border border-blue-400/35 hover:border-sky-300 text-xs font-bold text-white inline-flex items-center gap-1.5 self-start sm:self-auto cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-sky-300" />
              {editingPrefs ? 'Close Filter Settings' : 'Change Default Filters'}
            </button>
          </div>

          {prefsSavedMsg && (
            <div className="text-xs text-sky-200 font-semibold flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-sky-300" />
              {prefsSavedMsg}
            </div>
          )}

          {editingPrefs && (
            <form
              onSubmit={handleSaveCandidateDefaults}
              className="p-4 rounded-xl bg-[#060b19] border border-sky-300/40 space-y-3 text-xs"
            >
              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block font-semibold text-slate-200 mb-1">
                    Default Home City, State
                  </label>
                  <input
                    type="text"
                    disabled={defaultPrefs.useAutoLocation}
                    value={
                      defaultPrefs.useAutoLocation
                        ? detectedEdgeLocation || initialLocation
                        : defaultPrefs.anchorLocation
                    }
                    onChange={(e) =>
                      setDefaultPrefs({
                        ...defaultPrefs,
                        useAutoLocation: false,
                        anchorLocation: e.target.value,
                      })
                    }
                    placeholder="e.g. Clark, NJ"
                    className="w-full px-3 py-2 rounded-xl bg-[#0c142c] border border-blue-400/35 text-white disabled:opacity-70"
                  />
                  <label className="inline-flex items-center gap-1.5 mt-1 text-[11px] text-sky-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={defaultPrefs.useAutoLocation}
                      onChange={(e) =>
                        setDefaultPrefs({
                          ...defaultPrefs,
                          useAutoLocation: e.target.checked,
                        })
                      }
                    />
                    Auto-detect closest US city
                  </label>
                </div>

                <div>
                  <label className="block font-semibold text-slate-200 mb-1">
                    Default Distance Scope
                  </label>
                  <select
                    value={defaultPrefs.geoScope}
                    onChange={(e) =>
                      setDefaultPrefs({
                        ...defaultPrefs,
                        geoScope: e.target.value as GeoScopeMode,
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl bg-[#0c142c] border border-blue-400/35 text-white"
                  >
                    <option value="us_plus_nearby">US + Closest Cities (Default)</option>
                    <option value="nearby_25">Within 25 Miles</option>
                    <option value="nearby_50">Within 50 Miles</option>
                    <option value="nearby_100">Within 100 Miles</option>
                    <option value="state_only">My State Only</option>
                    <option value="remote_us">US Remote Only</option>
                    <option value="all_us">All United States</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-200 mb-1">
                    Default Work Mode
                  </label>
                  <select
                    value={defaultPrefs.workMode}
                    onChange={(e) =>
                      setDefaultPrefs({
                        ...defaultPrefs,
                        workMode: e.target.value as JobFilterPreferences['workMode'],
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl bg-[#0c142c] border border-blue-400/35 text-white"
                  >
                    <option value="all">All Modes</option>
                    <option value="onsite">On-Site</option>
                    <option value="hybrid">Hybrid</option>
                    <option value="remote">Remote</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-200 mb-1">
                    Default Minimum Pay
                  </label>
                  <select
                    value={defaultPrefs.minAnnualPay}
                    onChange={(e) =>
                      setDefaultPrefs({
                        ...defaultPrefs,
                        minAnnualPay: Number(e.target.value) || 0,
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl bg-[#0c142c] border border-blue-400/35 text-white"
                  >
                    <option value={0}>Any Pay</option>
                    <option value={50000}>$50k+ ($25+/hr)</option>
                    <option value={75000}>$75k+ ($36+/hr)</option>
                    <option value={100000}>$100k+ ($48+/hr)</option>
                    <option value={125000}>$125k+ ($60+/hr)</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="submit"
                  disabled={savingPrefs}
                  className="cobalt-btn px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {savingPrefs && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Save My Default Filters
                </button>
              </div>
            </form>
          )}
        </section>

        {/* Workspace Tabs */}
        <div className="no-print flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => setTab('applications')}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer ${
              tab === 'applications'
                ? 'cobalt-btn'
                : 'bg-[#0c142c] border border-blue-400/30 text-slate-200 hover:text-white'
            }`}
          >
            <Briefcase className="w-4 h-4" />
            My Applications ({applications.length})
          </button>

          <button
            type="button"
            onClick={() => setTab('resume')}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer ${
              tab === 'resume'
                ? 'cobalt-btn'
                : 'bg-[#0c142c] border border-blue-400/30 text-slate-200 hover:text-white'
            }`}
          >
            <FileText className="w-4 h-4" />
            AI Resume Writer
          </button>
        </div>

        {/* TAB 1: APPLICATIONS TRACKER */}
        {tab === 'applications' && (
          <section className="cobalt-card p-6 rounded-2xl space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-extrabold text-white">Submitted Applications</h2>
              <button
                type="button"
                onClick={() => setTab('resume')}
                className="text-xs font-bold text-sky-300 hover:underline cursor-pointer"
              >
                Open AI Resume Writer &rarr;
              </button>
            </div>

            {applications.length === 0 ? (
              <div className="p-10 rounded-xl bg-[#060b19] border border-blue-400/20 text-center space-y-3">
                <p className="text-sm font-bold text-white">No applications submitted yet.</p>
                <p className="text-xs text-slate-200">
                  Prepare your resume in the AI Resume Writer tab, then apply directly to open
                  positions.
                </p>
                <div className="pt-2 flex justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => setTab('resume')}
                    className="cobalt-btn px-4 py-2.5 rounded-xl text-xs font-bold cursor-pointer"
                  >
                    Build My Resume
                  </button>
                  <Link
                    href="/#jobs"
                    className="px-4 py-2.5 rounded-xl bg-[#0c142c] border border-blue-400/35 text-xs font-bold text-white"
                  >
                    Explore Jobs
                  </Link>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                {applications.map((app) => (
                  <div
                    key={app.id}
                    className="p-4 rounded-xl bg-[#060b19] border border-blue-400/25 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <Link
                        href={`/jobs/${app.jobId}`}
                        className="text-base font-extrabold text-white hover:text-sky-300 transition"
                      >
                        {app.jobTitle}
                      </Link>
                      <div className="flex flex-wrap items-center gap-3 text-xs text-slate-200">
                        <span className="font-semibold text-sky-300">{app.companyName}</span>
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-sky-300" />
                          {app.location}
                        </span>
                        <span>Applied {new Date(app.createdAt).toLocaleDateString()}</span>
                      </div>
                    </div>

                    <span className="cobalt-pill px-3 py-1.5 rounded-full text-xs font-bold self-start sm:self-auto">
                      {STAGE_LABELS[app.stage] || 'Under Review'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* TAB 2: EMBEDDED AI RESUME WRITER */}
        {tab === 'resume' && (
          <div className="grid lg:grid-cols-12 gap-8 items-start">
            {/* Left Builder Form */}
            <form
              onSubmit={handleBuildResume}
              className="no-print lg:col-span-5 cobalt-card p-6 rounded-2xl space-y-4"
            >
              <div>
                <span className="cobalt-pill text-[11px] font-bold px-2.5 py-1 rounded-full">
                  Workspace Resume Studio
                </span>
                <h2 className="text-xl font-extrabold text-white mt-2">AI Resume Writer</h2>
                <p className="text-xs text-slate-200 mt-1">
                  Paste your past roles, skills, or rough notes to generate a clean, executive
                  resume formatted for immediate applications.
                </p>
              </div>

              {error && (
                <div className="p-3 rounded-xl bg-red-500/15 border border-red-400/40 text-red-100 text-xs">
                  {error}
                </div>
              )}

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-200 mb-1">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Jordan Taylor"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#060b19] border border-blue-400/35 text-sm text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-200 mb-1">
                    Target Title *
                  </label>
                  <input
                    type="text"
                    required
                    value={targetRole}
                    onChange={(e) => setTargetRole(e.target.value)}
                    placeholder="Operations Manager"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#060b19] border border-blue-400/35 text-sm text-white"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-200 mb-1">
                    City, State
                  </label>
                  <input
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="Clark, NJ"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#060b19] border border-blue-400/35 text-sm text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-200 mb-1">Phone</label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="(732) 555-0144"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#060b19] border border-blue-400/35 text-sm text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-200 mb-1">
                  Work History, Skills &amp; Achievements *
                </label>
                <textarea
                  rows={6}
                  required
                  value={rawExperience}
                  onChange={(e) => setRawExperience(e.target.value)}
                  placeholder="Paste your existing resume text, LinkedIn experience, licenses, and accomplishments..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#060b19] border border-blue-400/35 text-sm text-white"
                />
              </div>

              <button
                type="submit"
                disabled={generating}
                className="cobalt-btn w-full py-3 rounded-xl font-bold text-xs inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                {generating ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Sparkles className="w-4 h-4" />
                )}
                Generate Polished Resume
              </button>

              <p className="text-[11px] text-slate-300 leading-relaxed">
                <strong>Accuracy Notice:</strong> Generated resume drafts are automated formatting
                suggestions. Review and verify that all dates, job titles, licenses, and metrics are
                100% accurate before submitting to any employer.
              </p>
            </form>

            {/* Right High-Contrast Printable ATS Resume Sheet */}
            <div className="lg:col-span-7 space-y-4">
              {resumeDoc ? (
                <>
                  <div className="no-print flex flex-wrap items-center justify-end gap-2.5">
                    <button
                      type="button"
                      onClick={() => void handleCopyText()}
                      className="px-4 py-2 rounded-xl bg-[#0c142c] border border-blue-400/35 text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      {copied ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-sky-300" />
                      ) : (
                        <Copy className="w-3.5 h-3.5 text-sky-300" />
                      )}
                      {copied ? 'Copied for Fast-Track Apply!' : 'Copy Resume Text'}
                    </button>

                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="cobalt-btn px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      Print / Save PDF
                    </button>
                  </div>

                  <div className="resume-paper rounded-2xl p-8 sm:p-10 shadow-2xl space-y-6 border border-slate-300">
                    <div className="border-b-2 border-slate-900 pb-4">
                      <h2 className="text-2xl font-extrabold text-slate-950">
                        {resumeDoc.fullName}
                      </h2>
                      <div className="text-sm font-bold text-blue-800 mt-0.5">
                        {resumeDoc.headline}
                      </div>
                      <div className="text-xs text-slate-700 mt-1 flex flex-wrap gap-3">
                        {resumeDoc.location && <span>{resumeDoc.location}</span>}
                        {resumeDoc.email && <span>{resumeDoc.email}</span>}
                        {resumeDoc.phone && <span>{resumeDoc.phone}</span>}
                      </div>
                    </div>

                    {resumeDoc.summary && (
                      <div className="space-y-1.5">
                        <h3 className="text-xs font-black uppercase tracking-wider text-slate-900">
                          Executive Summary
                        </h3>
                        <p className="text-xs leading-relaxed text-slate-800">
                          {resumeDoc.summary}
                        </p>
                      </div>
                    )}

                    {resumeDoc.skills.length > 0 && (
                      <div className="space-y-1.5">
                        <h3 className="text-xs font-black uppercase tracking-wider text-slate-900">
                          Core Competencies
                        </h3>
                        <p className="text-xs text-slate-800 font-medium">
                          {resumeDoc.skills.join(' • ')}
                        </p>
                      </div>
                    )}

                    {resumeDoc.experience.length > 0 && (
                      <div className="space-y-3">
                        <h3 className="text-xs font-black uppercase tracking-wider text-slate-900">
                          Professional Experience
                        </h3>
                        {resumeDoc.experience.map((exp, idx) => (
                          <div key={idx} className="space-y-1">
                            <div className="flex items-baseline justify-between gap-2">
                              <div className="text-xs font-bold text-slate-950">
                                {exp.role} — {exp.company}
                              </div>
                              <div className="text-xs text-slate-600">{exp.dates}</div>
                            </div>
                            <ul className="list-disc pl-4 space-y-1 text-xs text-slate-800">
                              {exp.bullets.map((b, bIdx) => (
                                <li key={bIdx}>{b}</li>
                              ))}
                            </ul>
                          </div>
                        ))}
                      </div>
                    )}

                    {resumeDoc.education.length > 0 && (
                      <div className="space-y-1.5">
                        <h3 className="text-xs font-black uppercase tracking-wider text-slate-900">
                          Education &amp; Credentials
                        </h3>
                        {resumeDoc.education.map((ed, idx) => (
                          <div key={idx} className="text-xs text-slate-800">
                            <strong>{ed.degree}</strong> — {ed.school}{' '}
                            {ed.year ? `(${ed.year})` : ''}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <div className="cobalt-card p-12 rounded-2xl text-center space-y-3">
                  <FileText className="w-8 h-8 text-sky-300 mx-auto" />
                  <div className="text-base font-bold text-white">
                    Your Formatted Resume Preview Appears Here
                  </div>
                  <p className="text-xs text-slate-200 max-w-md mx-auto">
                    Fill in your target role and experience on the left to generate a print-ready
                    resume you can copy straight into any application.
                  </p>
                </div>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
