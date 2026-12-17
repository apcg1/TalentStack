'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Briefcase,
  Building2,
  ClipboardList,
  ExternalLink,
  Loader2,
  Mail,
  Plus,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  Star,
  BookmarkCheck,
  RotateCcw,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  DEFAULT_EMPLOYER_VAULT_FILTERS,
  EMPLOYER_FILTER_STORAGE_KEY,
  type EmployerVaultFilterDefaults,
} from '@/lib/jobs/us-geo';
import CompanyBrandEditor, { type CompanyRecord } from '@/components/CompanyBrandEditor';
import type { InterviewQuestionItem } from '@/lib/ai/engine';

interface ApplicationItem {
  id: string;
  job_id: string;
  job_title: string;
  candidate_name: string;
  candidate_email: string;
  candidate_phone: string | null;
  resume_text: string | null;
  match_score: number | null;
  knowledge_score: number | null;
  logic_score: number | null;
  combined_score: number | null;
  ai_brief: string[];
  pipeline_stage: string;
  source_channel: string;
  integrity_flag: string;
  meets_employer_standards: boolean;
  created_at: string;
}

interface ReviewRecord {
  application_id: string;
  skills_stars: number;
  experience_stars: number;
  screening_stars: number;
  communication_stars: number;
  overall_rating: number;
  tags: string[];
  private_notes: string | null;
}

interface EmployerJobRow {
  id: string;
  title: string;
  location: string;
  status: string;
  hunt_mode: string;
  logic_enabled: boolean;
  created_at: string;
}

interface HuntProspectRow {
  id: string;
  job_id: string;
  full_name: string;
  headline: string | null;
  source_url: string | null;
  signal_label: string;
  signal_snippet: string | null;
  email: string | null;
  profile_fit_score: number;
  knowledge_score: number | null;
  logic_score: number | null;
  outreach_status: string;
  created_at: string;
}

export default function EmployerPortalClient({
  userId,
  schedulingUrl,
  activeSlots,
  jobs: initialJobs,
  applications: initialApps,
  reviews: initialReviews,
  huntProspects: initialProspects,
  company,
}: {
  userId: string;
  schedulingUrl: string;
  activeSlots: number;
  huntQuota: number;
  huntsUsed: number;
  jobs: EmployerJobRow[];
  applications: ApplicationItem[];
  reviews: ReviewRecord[];
  huntProspects: HuntProspectRow[];
  company: CompanyRecord | null;
}) {
  const [tab, setTab] = useState<'vault' | 'matches' | 'jobs' | 'brand'>('vault');
  const [apps, setApps] = useState(initialApps);
  const [jobs, setJobs] = useState(initialJobs);
  const [prospects, setProspects] = useState(initialProspects);
  const [reviewMap, setReviewMap] = useState<Record<string, ReviewRecord>>(() => {
    const m: Record<string, ReviewRecord> = {};
    for (const r of initialReviews) m[r.application_id] = r;
    return m;
  });

  const [savedVaultDefaults, setSavedVaultDefaults] = useState<EmployerVaultFilterDefaults>(
    DEFAULT_EMPLOYER_VAULT_FILTERS
  );
  const [stageFilter, setStageFilter] = useState('all');
  const [jobRoleFilter, setJobRoleFilter] = useState('all');
  const [minFitFilter, setMinFitFilter] = useState(0);
  const [vaultSortBy, setVaultSortBy] = useState<'score_desc' | 'newest' | 'rating_desc'>(
    'score_desc'
  );
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(EMPLOYER_FILTER_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<EmployerVaultFilterDefaults>;
        const next: EmployerVaultFilterDefaults = {
          stageFilter: parsed.stageFilter || 'all',
          jobFilter: parsed.jobFilter || 'all',
          minFitScore: Number(parsed.minFitScore || 0),
          sortBy:
            parsed.sortBy === 'newest' || parsed.sortBy === 'rating_desc'
              ? parsed.sortBy
              : 'score_desc',
        };
        setSavedVaultDefaults(next);
        setStageFilter(next.stageFilter);
        setJobRoleFilter(next.jobFilter);
        setMinFitFilter(next.minFitScore);
        setVaultSortBy(next.sortBy);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  async function handleSaveEmployerDefaultFilters() {
    const next: EmployerVaultFilterDefaults = {
      stageFilter,
      jobFilter: jobRoleFilter,
      minFitScore: minFitFilter,
      sortBy: vaultSortBy,
    };
    setSavedVaultDefaults(next);
    try {
      window.localStorage.setItem(EMPLOYER_FILTER_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
    await fetch('/api/preferences/filters', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'save_employer_defaults',
        employerFilters: next,
      }),
    }).catch(() => {});
    setStatusToast('Saved current shortlist filters as your workspace default.');
  }
  const [selectedApp, setSelectedApp] = useState<ApplicationItem | null>(initialApps[0] || null);

  const currentRev = selectedApp ? reviewMap[selectedApp.id] : undefined;
  const [skillsStars, setSkillsStars] = useState(currentRev?.skills_stars ?? 0);
  const [expStars, setExpStars] = useState(currentRev?.experience_stars ?? 0);
  const [screenStars, setScreenStars] = useState(currentRev?.screening_stars ?? 0);
  const [commStars, setCommStars] = useState(currentRev?.communication_stars ?? 0);
  const [tagsText, setTagsText] = useState((currentRev?.tags || []).join(', '));
  const [privateNotes, setPrivateNotes] = useState(currentRev?.private_notes || '');
  const [savingReview, setSavingReview] = useState(false);

  // Interview Guide Modal
  const [kitOpen, setKitOpen] = useState(false);
  const [kitLoading, setKitLoading] = useState(false);
  const [kitFocus, setKitFocus] = useState('');
  const [kitQuestions, setKitQuestions] = useState<InterviewQuestionItem[]>([]);
  const [kitDebrief, setKitDebrief] = useState('');
  const [kitRec, setKitRec] = useState('pending');
  const [savingKit, setSavingKit] = useState(false);

  // Candidate Email Modal
  const [emailModalOpen, setEmailModalOpen] = useState(false);
  const [emailType, setEmailType] = useState<'interview' | 'rejection'>('interview');
  const [emailSubject, setEmailSubject] = useState('');
  const [emailBody, setEmailBody] = useState('');
  const [sendingEmail, setSendingEmail] = useState(false);

  const [refreshingMatches, setRefreshingMatches] = useState(false);
  const [statusToast, setStatusToast] = useState('');

  function selectCandidate(app: ApplicationItem) {
    setSelectedApp(app);
    const r = reviewMap[app.id];
    setSkillsStars(r?.skills_stars ?? 0);
    setExpStars(r?.experience_stars ?? 0);
    setScreenStars(r?.screening_stars ?? 0);
    setCommStars(r?.communication_stars ?? 0);
    setTagsText((r?.tags || []).join(', '));
    setPrivateNotes(r?.private_notes || '');
  }

  async function handleSaveReview() {
    if (!selectedApp) return;
    setSavingReview(true);
    try {
      const res = await fetch('/api/employer/reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'save_review',
          applicationId: selectedApp.id,
          jobId: selectedApp.job_id,
          candidateName: selectedApp.candidate_name,
          candidateEmail: selectedApp.candidate_email,
          skillsStars,
          experienceStars: expStars,
          screeningStars: screenStars,
          communicationStars: commStars,
          tags: tagsText.split(',').map((t) => t.trim()).filter(Boolean),
          privateNotes,
        }),
      });
      const data = await res.json();
      if (res.ok && data.review) {
        setReviewMap((prev) => ({ ...prev, [selectedApp.id]: data.review }));
        setStatusToast('Candidate rating & review saved.');
      }
    } finally {
      setSavingReview(false);
    }
  }

  async function handleStageChange(appId: string, nextStage: string) {
    setApps((prev) =>
      prev.map((a) => (a.id === appId ? { ...a, pipeline_stage: nextStage } : a))
    );
    if (selectedApp?.id === appId) {
      setSelectedApp((p) => (p ? { ...p, pipeline_stage: nextStage } : null));
    }
    await fetch('/api/employer/reviews', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'update_stage', applicationId: appId, pipelineStage: nextStage }),
    });
  }

  async function openInterviewToolkit(regenerate = false) {
    if (!selectedApp) return;
    setKitOpen(true);
    setKitLoading(true);
    try {
      const res = await fetch(
        `/api/ai/interview-kit?applicationId=${selectedApp.id}${regenerate ? '&regenerate=true' : ''}`
      );
      const data = await res.json();
      if (data.kit) {
        setKitFocus(data.kit.focus_summary || '');
        setKitQuestions(data.kit.questions || []);
        setKitDebrief(data.kit.debrief_notes || '');
        setKitRec(data.kit.recommendation || 'pending');
      }
    } finally {
      setKitLoading(false);
    }
  }

  async function saveInterviewToolkit() {
    if (!selectedApp) return;
    setSavingKit(true);
    try {
      await fetch('/api/ai/interview-kit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          applicationId: selectedApp.id,
          focusSummary: kitFocus,
          questions: kitQuestions,
          debriefNotes: kitDebrief,
          recommendation: kitRec,
        }),
      });
      setStatusToast('Interview guide & scorecard saved.');
    } finally {
      setSavingKit(false);
    }
  }

  function prepareStatusEmail(kind: 'interview' | 'rejection') {
    if (!selectedApp) return;
    setEmailType(kind);
    if (kind === 'interview') {
      setEmailSubject(`Interview Invitation: ${selectedApp.job_title}`);
      setEmailBody(
        `Hi ${selectedApp.candidate_name.split(' ')[0]},\n\nThank you for your interest in ${selectedApp.job_title}. Your background stood out and we would like to schedule a brief interview.\n\n${
          schedulingUrl
            ? `Select a convenient time here: ${schedulingUrl}`
            : 'Reply directly to this email with two times that work well for you over the next few days.'
        }\n\nBest regards,\nHiring Team`
      );
    } else {
      setEmailSubject(`Update on your application for ${selectedApp.job_title}`);
      setEmailBody(
        `Hi ${selectedApp.candidate_name.split(' ')[0]},\n\nThank you for applying for ${selectedApp.job_title}. While we are moving forward with another candidate for this specific opening, we appreciate your time and will keep your profile on file for future opportunities.\n\nBest wishes,\nHiring Team`
      );
    }
    setEmailModalOpen(true);
  }

  async function handleSendCandidateEmail(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedApp) return;
    setSendingEmail(true);
    try {
      await fetch('/api/employer/send-status-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          applicationId: selectedApp.id,
          templateType: emailType,
          subject: emailSubject,
          message: emailBody,
        }),
      });
      await handleStageChange(
        selectedApp.id,
        emailType === 'interview' ? 'interviewing' : 'archived'
      );
      setEmailModalOpen(false);
      setStatusToast('Message sent & candidate stage updated.');
    } finally {
      setSendingEmail(false);
    }
  }

  async function handleRefreshMatches() {
    setRefreshingMatches(true);
    setStatusToast('');
    try {
      await fetch('/api/hunt/run', { method: 'POST' });
      setStatusToast('Candidate pipeline refreshed.');
      window.setTimeout(() => window.location.reload(), 1000);
    } finally {
      setRefreshingMatches(false);
    }
  }

  const visibleApps = apps
    .filter((a) => {
      if (stageFilter !== 'all' && a.pipeline_stage !== stageFilter) return false;
      if (jobRoleFilter !== 'all' && a.job_id !== jobRoleFilter) return false;
      if (!a.meets_employer_standards && stageFilter !== 'archived') return false;
      if (minFitFilter > 0) {
        const bestScore = a.combined_score ?? a.match_score ?? 0;
        if (bestScore < minFitFilter) return false;
      }
      if (searchQuery) {
        const rev = reviewMap[a.id];
        const hay = `${a.candidate_name} ${a.candidate_email} ${a.job_title} ${(rev?.tags || []).join(' ')}`.toLowerCase();
        if (!hay.includes(searchQuery.toLowerCase())) return false;
      }
      return true;
    })
    .sort((a, b) => {
      if (vaultSortBy === 'rating_desc') {
        const rA = reviewMap[a.id]?.overall_rating ?? 0;
        const rB = reviewMap[b.id]?.overall_rating ?? 0;
        if (rA !== rB) return rB - rA;
      }
      if (vaultSortBy === 'newest') {
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      }
      const sA = a.combined_score ?? a.match_score ?? 0;
      const sB = b.combined_score ?? b.match_score ?? 0;
      if (sA !== sB) return sB - sA;
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });

  const openJobsCount = jobs.filter((j) => j.status === 'open').length;

  return (
    <div className="min-h-screen power-room-bg text-slate-100">
      <main className="max-w-6xl mx-auto px-6 py-10 space-y-8">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="cobalt-pill inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold mb-2">
              {openJobsCount} / {activeSlots} Active Job Slots Open
            </div>
            <h1 className="text-3xl font-extrabold text-white">Employer Workspace</h1>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href="/post-job"
              className="cobalt-btn px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5"
            >
              <Sparkles className="w-4 h-4" />
              Post a Role
            </Link>
            <Link
              href="/settings/billing"
              className="px-4 py-2.5 rounded-xl bg-[#0c142c] border border-blue-400/35 text-xs font-bold text-white"
            >
              Plan &amp; Billing
            </Link>
          </div>
        </div>

        {statusToast && (
          <div className="p-3.5 rounded-xl bg-blue-600/25 border border-sky-400/45 text-white text-xs flex items-center justify-between">
            <span>{statusToast}</span>
            <button
              type="button"
              onClick={() => setStatusToast('')}
              className="text-slate-200 cursor-pointer"
            >
              ✕
            </button>
          </div>
        )}

        {/* Navigation Tabs */}
        <div className="flex flex-wrap gap-2 border-b border-blue-400/25 pb-3">
          {[
            { id: 'vault', label: `Shortlist & Reviews (${apps.length})`, icon: Users },
            { id: 'matches', label: `Matched Pipeline (${prospects.length})`, icon: Sparkles },
            { id: 'jobs', label: `Active Roles (${openJobsCount}/${activeSlots})`, icon: Briefcase },
            { id: 'brand', label: 'Company Profile & Media', icon: Building2 },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id as typeof tab)}
                className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                  tab === t.id
                    ? 'cobalt-btn'
                    : 'bg-[#0c142c] border border-blue-400/30 text-slate-200 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4" />
                {t.label}
              </button>
            );
          })}
        </div>

        {/* TAB 1: CANDIDATE SHORTLIST & REVIEW VAULT */}
        {tab === 'vault' && (
          <div className="grid lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-5 cobalt-card p-5 rounded-2xl space-y-4">
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <Search className="w-3.5 h-3.5 text-sky-300 absolute left-3 top-3" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search name, role, or tag..."
                      className="w-full pl-8 pr-3 py-2 rounded-xl bg-[#060b19] border border-blue-400/35 text-xs text-white"
                    />
                  </div>
                  <select
                    value={stageFilter}
                    onChange={(e) => setStageFilter(e.target.value)}
                    className="px-2.5 py-2 rounded-xl bg-[#060b19] border border-blue-400/35 text-xs text-white"
                  >
                    <option value="all">All Stages</option>
                    <option value="new">New</option>
                    <option value="screened">Shortlisted</option>
                    <option value="interviewing">Interviewing</option>
                    <option value="offer">Offer</option>
                    <option value="hired">Hired</option>
                    <option value="archived">Archived</option>
                  </select>
                </div>

                <div className="grid grid-cols-3 gap-2 text-[11px]">
                  <select
                    value={jobRoleFilter}
                    onChange={(e) => setJobRoleFilter(e.target.value)}
                    aria-label="Filter by role"
                    className="px-2.5 py-1.5 rounded-lg bg-[#060b19] border border-blue-400/30 text-white"
                  >
                    <option value="all">All Roles</option>
                    {jobs.map((j) => (
                      <option key={j.id} value={j.id}>
                        {j.title}
                      </option>
                    ))}
                  </select>

                  <select
                    value={minFitFilter}
                    onChange={(e) => setMinFitFilter(Number(e.target.value) || 0)}
                    aria-label="Minimum fit score"
                    className="px-2.5 py-1.5 rounded-lg bg-[#060b19] border border-blue-400/30 text-white"
                  >
                    <option value={0}>Any Score</option>
                    <option value={70}>70%+ Match</option>
                    <option value={80}>80%+ Match</option>
                    <option value={90}>90%+ Match</option>
                  </select>

                  <select
                    value={vaultSortBy}
                    onChange={(e) =>
                      setVaultSortBy(
                        e.target.value as 'score_desc' | 'newest' | 'rating_desc'
                      )
                    }
                    aria-label="Sort candidates"
                    className="px-2.5 py-1.5 rounded-lg bg-[#060b19] border border-blue-400/30 text-white"
                  >
                    <option value="score_desc">Highest Fit</option>
                    <option value="rating_desc">Top Rated</option>
                    <option value="newest">Newest</option>
                  </select>
                </div>

                <div className="flex items-center justify-between pt-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => void handleSaveEmployerDefaultFilters()}
                    className="inline-flex items-center gap-1 font-bold text-sky-300 hover:underline cursor-pointer"
                  >
                    <BookmarkCheck className="w-3.5 h-3.5" />
                    Save as Default Filter
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setStageFilter(savedVaultDefaults.stageFilter);
                      setJobRoleFilter(savedVaultDefaults.jobFilter);
                      setMinFitFilter(savedVaultDefaults.minFitScore);
                      setVaultSortBy(savedVaultDefaults.sortBy);
                    }}
                    className="inline-flex items-center gap-1 text-slate-300 hover:text-white cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Reset to Default
                  </button>
                </div>
              </div>

              {visibleApps.length === 0 ? (
                <p className="text-xs text-slate-200 py-6 text-center">
                  No candidates in this view yet.
                </p>
              ) : (
                <div className="space-y-2.5 max-h-[640px] overflow-y-auto pr-1">
                  {visibleApps.map((app) => {
                    const rev = reviewMap[app.id];
                    const active = selectedApp?.id === app.id;
                    return (
                      <button
                        key={app.id}
                        type="button"
                        onClick={() => selectCandidate(app)}
                        className={`w-full text-left p-4 rounded-xl border transition cursor-pointer space-y-2 ${
                          active
                            ? 'bg-blue-600/25 border-sky-300'
                            : 'bg-[#060b19] border-blue-400/25 hover:border-blue-300/50'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="font-bold text-sm text-white">{app.candidate_name}</div>
                            <div className="text-[11px] text-slate-200">{app.job_title}</div>
                          </div>
                          {rev && rev.overall_rating > 0 && (
                            <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-300">
                              <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                              {rev.overall_rating}
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap gap-1.5 text-[10px] font-bold">
                          {app.source_channel === 'autonomous_hunt' && (
                            <span className="px-2 py-0.5 rounded-full bg-sky-300 text-slate-950">
                              Priority Match
                            </span>
                          )}
                          {app.match_score !== null && (
                            <span className="px-2 py-0.5 rounded-full bg-blue-950 border border-blue-400/35 text-sky-100">
                              Fit {app.match_score}%
                            </span>
                          )}
                          {app.knowledge_score !== null && (
                            <span className="px-2 py-0.5 rounded-full bg-blue-950 border border-blue-400/35 text-sky-100">
                              Readiness {app.knowledge_score}%
                            </span>
                          )}
                          {app.logic_score !== null && (
                            <span className="px-2 py-0.5 rounded-full bg-blue-950 border border-sky-300/40 text-sky-100">
                              Analytical {app.logic_score}%
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Candidate Dossier & Rating Vault */}
            <div className="lg:col-span-7">
              {!selectedApp ? (
                <div className="cobalt-card p-10 rounded-2xl text-center text-xs text-slate-200">
                  Select a candidate on the left to review their profile, record ratings, or open
                  their interview guide.
                </div>
              ) : (
                <div className="cobalt-card-featured p-6 rounded-2xl space-y-6">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-blue-400/25 pb-4">
                    <div>
                      <h2 className="text-2xl font-extrabold text-white">
                        {selectedApp.candidate_name}
                      </h2>
                      <div className="text-xs text-slate-200 mt-1">
                        Role: <strong>{selectedApp.job_title}</strong> •{' '}
                        <a
                          href={`mailto:${selectedApp.candidate_email}`}
                          className="text-sky-300 hover:underline"
                        >
                          {selectedApp.candidate_email}
                        </a>
                        {selectedApp.candidate_phone ? ` • ${selectedApp.candidate_phone}` : ''}
                      </div>
                    </div>

                    <select
                      value={selectedApp.pipeline_stage}
                      onChange={(e) => void handleStageChange(selectedApp.id, e.target.value)}
                      className="px-3 py-2 rounded-xl bg-[#060b19] border border-sky-300/45 text-xs font-bold text-white"
                    >
                      <option value="new">Stage: New</option>
                      <option value="screened">Stage: Shortlisted</option>
                      <option value="interviewing">Stage: Interviewing</option>
                      <option value="offer">Stage: Offer Extended</option>
                      <option value="hired">Stage: Hired</option>
                      <option value="archived">Stage: Archived</option>
                    </select>
                  </div>

                  <div className="flex flex-wrap gap-2.5">
                    <button
                      type="button"
                      onClick={() => void openInterviewToolkit(false)}
                      className="cobalt-btn px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <ClipboardList className="w-4 h-4" />
                      Interview Guide &amp; Scorecard
                    </button>
                    <button
                      type="button"
                      onClick={() => prepareStatusEmail('interview')}
                      className="px-3.5 py-2.5 rounded-xl bg-[#0c142c] border border-sky-300/45 text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Mail className="w-3.5 h-3.5 text-sky-300" />
                      Invite to Interview
                    </button>
                    <button
                      type="button"
                      onClick={() => prepareStatusEmail('rejection')}
                      className="px-3.5 py-2.5 rounded-xl bg-[#0c142c] border border-blue-400/30 text-xs font-semibold text-slate-200 cursor-pointer"
                    >
                      Send Polite Pass
                    </button>
                  </div>

                  {Array.isArray(selectedApp.ai_brief) && selectedApp.ai_brief.length > 0 && (
                    <div className="p-4 rounded-xl bg-[#060b19] border border-blue-400/25 space-y-2">
                      <div className="text-xs font-bold text-sky-300">Executive Summary</div>
                      <ul className="space-y-1 text-xs text-slate-100 list-disc pl-4">
                        {selectedApp.ai_brief.map((b, i) => (
                          <li key={i}>{b}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {selectedApp.resume_text && (
                    <div className="p-4 rounded-xl bg-[#060b19] border border-blue-400/25 space-y-1.5">
                      <div className="text-xs font-bold text-sky-200">
                        Experience &amp; Resume Summary
                      </div>
                      <div className="text-xs text-slate-100 whitespace-pre-line max-h-44 overflow-y-auto leading-relaxed">
                        {selectedApp.resume_text}
                      </div>
                    </div>
                  )}

                  {/* 4-Dimension Rating & Private Notes */}
                  <div className="p-5 rounded-xl bg-[#060b19] border border-blue-400/30 space-y-4">
                    <div className="text-sm font-extrabold text-white">
                      Candidate Rating &amp; Private Notes
                    </div>

                    <div className="grid sm:grid-cols-2 gap-3 text-xs">
                      {[
                        { label: 'Role Skills', val: skillsStars, set: setSkillsStars },
                        { label: 'Experience Fit', val: expStars, set: setExpStars },
                        { label: 'Pre-Screen Results', val: screenStars, set: setScreenStars },
                        { label: 'Communication', val: commStars, set: setCommStars },
                      ].map((dim) => (
                        <div
                          key={dim.label}
                          className="p-3 rounded-lg bg-[#0c142c] border border-blue-400/25 flex items-center justify-between"
                        >
                          <span className="text-slate-100 font-medium">{dim.label}</span>
                          <div className="flex items-center gap-1">
                            {[1, 2, 3, 4, 5].map((n) => (
                              <button
                                key={n}
                                type="button"
                                onClick={() => dim.set(n)}
                                className="cursor-pointer"
                              >
                                <Star
                                  className={`w-4 h-4 ${
                                    n <= dim.val
                                      ? 'fill-amber-400 text-amber-400'
                                      : 'text-slate-500'
                                  }`}
                                />
                              </button>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-200 mb-1">
                        Tags (comma-separated)
                      </label>
                      <input
                        type="text"
                        value={tagsText}
                        onChange={(e) => setTagsText(e.target.value)}
                        placeholder="Top Pick, Licensed, Second Round"
                        className="w-full px-3 py-2 rounded-xl bg-[#0c142c] border border-blue-400/30 text-xs text-white"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-200 mb-1">
                        Private Notes
                      </label>
                      <textarea
                        rows={3}
                        value={privateNotes}
                        onChange={(e) => setPrivateNotes(e.target.value)}
                        placeholder="Availability, compensation notes, team feedback..."
                        className="w-full px-3 py-2 rounded-xl bg-[#0c142c] border border-blue-400/30 text-xs text-white"
                      />
                    </div>

                    <button
                      type="button"
                      disabled={savingReview}
                      onClick={() => void handleSaveReview()}
                      className="cobalt-btn px-5 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
                    >
                      {savingReview && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      Save Rating &amp; Notes
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: MATCHED PIPELINE (Conceals Scraping/Signal Internals; Clean Outcome View) */}
        {tab === 'matches' && (
          <div className="space-y-6">
            <div className="cobalt-card p-6 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-extrabold text-white">Matched Candidate Pipeline</h2>
                <p className="text-xs text-slate-200 mt-1">
                  Track invited candidates and promote qualified matches directly into your
                  shortlist.
                </p>
              </div>
              <button
                type="button"
                disabled={refreshingMatches}
                onClick={() => void handleRefreshMatches()}
                className="cobalt-btn px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                {refreshingMatches ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <RefreshCw className="w-4 h-4" />
                )}
                Refresh Pipeline
              </button>
            </div>

            {prospects.length === 0 ? (
              <div className="cobalt-card p-8 rounded-2xl text-center text-xs text-slate-200">
                No matched candidates queued yet. Active roles automatically populate this pipeline
                as matches are identified.
              </div>
            ) : (
              <div className="cobalt-card p-6 rounded-2xl space-y-3">
                {prospects.map((p) => (
                  <div
                    key={p.id}
                    className="p-4 rounded-xl bg-[#060b19] border border-blue-400/25 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-sm text-white">{p.full_name}</span>
                        <span className="cobalt-pill text-[10px] font-bold px-2.5 py-0.5 rounded-full">
                          Alignment: {p.profile_fit_score}%
                        </span>
                      </div>
                      {p.headline && <p className="text-xs text-slate-200">{p.headline}</p>}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[11px] px-2.5 py-1 rounded-lg bg-[#0c142c] border border-blue-400/25 text-slate-100 capitalize">
                        {p.outreach_status.replace(/_/g, ' ')}
                      </span>
                      {p.source_url && (
                        <a
                          href={p.source_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-2 rounded-lg bg-[#0c142c] border border-blue-400/35 text-sky-300"
                          title="View Profile"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                      {p.outreach_status === 'discovered' && p.email && (
                        <button
                          type="button"
                          onClick={async () => {
                            await fetch('/api/hunt/run', {
                              method: 'POST',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({ approveProspectId: p.id }),
                            });
                            setProspects((prev) =>
                              prev.map((x) =>
                                x.id === p.id ? { ...x, outreach_status: 'contacted' } : x
                              )
                            );
                          }}
                          className="cobalt-btn px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer"
                        >
                          Send Invite
                        </button>
                      )}
                      {p.outreach_status === 'filtered_below_threshold' && (
                        <button
                          type="button"
                          onClick={async () => {
                            await fetch('/api/hunt/run', {
                              method: 'POST',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({ manualOverrideProspectId: p.id }),
                            });
                            window.location.reload();
                          }}
                          className="px-3 py-1.5 rounded-lg bg-[#0c142c] border border-sky-300/45 text-xs font-semibold text-white cursor-pointer"
                        >
                          Move to Shortlist
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: ACTIVE JOB SLOTS */}
        {tab === 'jobs' && (
          <div className="cobalt-card p-6 rounded-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-extrabold text-white">
                  Active Job Slots ({openJobsCount} / {activeSlots} Open)
                </h2>
                <p className="text-xs text-slate-200">
                  Close a filled position anytime to free its slot for a new opening.
                </p>
              </div>
              <Link
                href="/post-job"
                className="cobalt-btn px-4 py-2 rounded-xl text-xs font-bold"
              >
                + Post New Role
              </Link>
            </div>

            <div className="space-y-3">
              {jobs.map((j) => (
                <div
                  key={j.id}
                  className="p-4 rounded-xl bg-[#060b19] border border-blue-400/25 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <Link
                        href={`/jobs/${j.id}`}
                        className="font-bold text-sm text-white hover:text-sky-300"
                      >
                        {j.title}
                      </Link>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          j.status === 'open'
                            ? 'bg-blue-600/30 text-sky-200 border border-sky-300/40'
                            : 'bg-slate-800 text-slate-300'
                        }`}
                      >
                        {j.status.toUpperCase()}
                      </span>
                    </div>
                    <div className="text-xs text-slate-200 mt-0.5">{j.location}</div>
                  </div>

                  <button
                    type="button"
                    onClick={async () => {
                      const next = j.status === 'open' ? 'closed' : 'open';
                      const res = await fetch('/api/employer/reviews', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                          action: 'toggle_job_status',
                          jobId: j.id,
                          jobStatus: next,
                        }),
                      });
                      const data = await res.json();
                      if (!res.ok) {
                        setStatusToast(data.error || 'Slot limit reached.');
                        return;
                      }
                      setJobs((prev) =>
                        prev.map((x) => (x.id === j.id ? { ...x, status: next } : x))
                      );
                    }}
                    className="px-3.5 py-2 rounded-xl bg-[#0c142c] border border-blue-400/35 text-xs font-bold text-white cursor-pointer"
                  >
                    {j.status === 'open' ? 'Close Role & Free Slot' : 'Re-Open Role'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 4: COMPANY PROFILE & MEDIA */}
        {tab === 'brand' && <CompanyBrandEditor userId={userId} initialCompany={company} />}
      </main>

      {/* INTERVIEW GUIDE MODAL (100% Electric Cobalt — Zero Green Classes) */}
      {kitOpen && selectedApp && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="cobalt-card-featured max-w-3xl w-full max-h-[90vh] overflow-y-auto rounded-2xl p-6 space-y-5 relative">
            <button
              type="button"
              onClick={() => setKitOpen(false)}
              className="absolute top-4 right-4 p-1.5 rounded-lg bg-[#060b19] text-slate-200 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pr-8">
              <div>
                <span className="cobalt-pill text-[10px] font-bold px-2.5 py-0.5 rounded-full">
                  Structured Interview Guide
                </span>
                <h3 className="text-xl font-extrabold text-white mt-1">
                  {selectedApp.candidate_name} — {selectedApp.job_title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => void openInterviewToolkit(true)}
                className="text-xs font-bold text-sky-300 hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Refresh Questions
              </button>
            </div>

            {kitLoading ? (
              <div className="py-12 flex justify-center">
                <Loader2 className="w-6 h-6 animate-spin text-sky-300" />
              </div>
            ) : (
              <>
                <div className="p-3.5 rounded-xl bg-[#060b19] border border-sky-300/35 text-xs text-slate-100">
                  <strong>Interview Focus:</strong> {kitFocus}
                </div>

                <div className="space-y-4">
                  {kitQuestions.map((q, idx) => (
                    <div
                      key={q.id}
                      className="p-4 rounded-xl bg-[#060b19] border border-blue-400/25 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-sky-300 uppercase">
                          Question {idx + 1}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <span className="text-[11px] text-slate-200">Score:</span>
                          {[1, 2, 3, 4, 5].map((n) => (
                            <button
                              key={n}
                              type="button"
                              onClick={() =>
                                setKitQuestions((prev) =>
                                  prev.map((item, i) => (i === idx ? { ...item, score: n } : item))
                                )
                              }
                              className={`w-6 h-6 rounded text-xs font-bold cursor-pointer ${
                                q.score === n
                                  ? 'bg-sky-300 text-slate-950'
                                  : 'bg-[#0c142c] text-slate-200 border border-blue-400/25'
                              }`}
                            >
                              {n}
                            </button>
                          ))}
                          <button
                            type="button"
                            onClick={() =>
                              setKitQuestions((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="text-slate-300 hover:text-red-300 ml-1 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <textarea
                        rows={2}
                        value={q.prompt}
                        onChange={(e) =>
                          setKitQuestions((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, prompt: e.target.value } : item
                            )
                          )
                        }
                        className="w-full px-3 py-2 rounded-lg bg-[#0c142c] border border-blue-400/30 text-xs text-white font-semibold"
                      />

                      <div className="grid sm:grid-cols-2 gap-2 text-[11px]">
                        <div className="p-2.5 rounded-lg bg-sky-500/15 border border-sky-400/35 text-sky-100">
                          <strong>Strong Signal:</strong> {q.greenFlags}
                        </div>
                        <div className="p-2.5 rounded-lg bg-amber-500/15 border border-amber-400/35 text-amber-100">
                          <strong>Watch Out For:</strong> {q.redFlags}
                        </div>
                      </div>

                      <input
                        type="text"
                        value={q.notes}
                        onChange={(e) =>
                          setKitQuestions((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, notes: e.target.value } : item
                            )
                          )
                        }
                        placeholder="Record live interview notes..."
                        className="w-full px-3 py-1.5 rounded-lg bg-[#0c142c] border border-blue-400/25 text-xs text-white"
                      />
                    </div>
                  ))}

                  <button
                    type="button"
                    onClick={() =>
                      setKitQuestions((prev) => [
                        ...prev,
                        {
                          id: `custom_ik_${Date.now()}`,
                          category: 'execution',
                          prompt: 'Enter your custom interview question...',
                          whyAsk: 'Custom verification',
                          greenFlags: 'Clear ownership and measurable results',
                          redFlags: 'Vague or incomplete examples',
                          score: 0,
                          notes: '',
                        },
                      ])
                    }
                    className="px-3 py-2 rounded-xl bg-[#0c142c] border border-blue-400/35 text-xs font-bold text-white inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5 text-sky-300" />
                    Add Question
                  </button>
                </div>

                <div className="grid sm:grid-cols-3 gap-3 pt-2">
                  <div>
                    <label className="block text-xs font-semibold text-slate-200 mb-1">
                      Decision
                    </label>
                    <select
                      value={kitRec}
                      onChange={(e) => setKitRec(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-[#060b19] border border-blue-400/35 text-xs text-white"
                    >
                      <option value="pending">Pending</option>
                      <option value="strong_hire">Strong Hire</option>
                      <option value="hire">Hire</option>
                      <option value="hold">Hold</option>
                      <option value="pass">Pass</option>
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-200 mb-1">
                      Summary Notes
                    </label>
                    <input
                      type="text"
                      value={kitDebrief}
                      onChange={(e) => setKitDebrief(e.target.value)}
                      placeholder="Final takeaways, availability, compensation..."
                      className="w-full px-3 py-2 rounded-xl bg-[#060b19] border border-blue-400/35 text-xs text-white"
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    disabled={savingKit}
                    onClick={() => void saveInterviewToolkit()}
                    className="cobalt-btn px-5 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {savingKit && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    Save Guide &amp; Scorecard
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* CANDIDATE INVITE / STATUS EMAIL MODAL */}
      {emailModalOpen && selectedApp && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSendCandidateEmail}
            className="cobalt-card-featured max-w-lg w-full rounded-2xl p-6 space-y-4 relative"
          >
            <button
              type="button"
              onClick={() => setEmailModalOpen(false)}
              className="absolute top-4 right-4 p-1.5 rounded-lg bg-[#060b19] text-slate-200 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
            <h3 className="text-lg font-extrabold text-white">
              {emailType === 'interview' ? 'Send Interview Invitation' : 'Send Status Update'}
            </h3>
            <div>
              <label className="block text-xs font-semibold text-slate-200 mb-1">Subject</label>
              <input
                type="text"
                required
                value={emailSubject}
                onChange={(e) => setEmailSubject(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#060b19] border border-blue-400/35 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-200 mb-1">Message</label>
              <textarea
                rows={6}
                required
                value={emailBody}
                onChange={(e) => setEmailBody(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#060b19] border border-blue-400/35 text-xs text-white"
              />
            </div>
            <button
              type="submit"
              disabled={sendingEmail}
              className="cobalt-btn w-full py-2.5 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              {sendingEmail ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Send className="w-3.5 h-3.5" />
              )}
              Send Email
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
