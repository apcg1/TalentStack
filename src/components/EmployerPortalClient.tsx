'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  Brain,
  Briefcase,
  Building2,
  CheckCircle2,
  ExternalLink,
  Loader2,
  Mail,
  Plus,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  Star,
  Target,
  Trash2,
  Users,
  X,
  Zap,
} from 'lucide-react';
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
  huntQuota,
  huntsUsed,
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
  const [tab, setTab] = useState<'vault' | 'hunt' | 'jobs' | 'brand'>('vault');
  const [apps, setApps] = useState(initialApps);
  const [jobs, setJobs] = useState(initialJobs);
  const [prospects, setProspects] = useState(initialProspects);
  const [reviewMap, setReviewMap] = useState<Record<string, ReviewRecord>>(() => {
    const m: Record<string, ReviewRecord> = {};
    for (const r of initialReviews) m[r.application_id] = r;
    return m;
  });

  const [stageFilter, setStageFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedApp, setSelectedApp] = useState<ApplicationItem | null>(initialApps[0] || null);

  // Rating & Review Form state
  const currentRev = selectedApp ? reviewMap[selectedApp.id] : undefined;
  const [skillsStars, setSkillsStars] = useState(currentRev?.skills_stars ?? 0);
  const [expStars, setExpStars] = useState(currentRev?.experience_stars ?? 0);
  const [screenStars, setScreenStars] = useState(currentRev?.screening_stars ?? 0);
  const [commStars, setCommStars] = useState(currentRev?.communication_stars ?? 0);
  const [tagsText, setTagsText] = useState((currentRev?.tags || []).join(', '));
  const [privateNotes, setPrivateNotes] = useState(currentRev?.private_notes || '');
  const [savingReview, setSavingReview] = useState(false);

  // Editable AI Interview Toolkit Drawer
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

  // Hunt Runner
  const [runningHunt, setRunningHunt] = useState(false);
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
        setStatusToast('Candidate scorecard & review saved to your Vault.');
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
      setStatusToast('Editable AI Interview Toolkit & live scorecard saved.');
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
        `Hi ${selectedApp.candidate_name.split(' ')[0]},\n\nThank you for completing your Fast-Track screen for ${selectedApp.job_title}. Your results stood out and we would love to schedule a brief interview.\n\n${
          schedulingUrl
            ? `Pick a time that works best for you here: ${schedulingUrl}`
            : 'Reply directly to this email with two times that work well for you over the next few days.'
        }\n\nBest regards,\nHiring Team`
      );
    } else {
      setEmailSubject(`Update on your application for ${selectedApp.job_title}`);
      setEmailBody(
        `Hi ${selectedApp.candidate_name.split(' ')[0]},\n\nThank you for taking the time to apply and complete our role screen for ${selectedApp.job_title}. While we are moving forward with another candidate whose experience more closely matches this specific opening, we will keep your profile in our Talent Vault for future roles.\n\nBest wishes,\nHiring Team`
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
      setStatusToast('Candidate email sent & pipeline stage updated.');
    } finally {
      setSendingEmail(false);
    }
  }

  async function handleRunAutonomousHunt() {
    setRunningHunt(true);
    setStatusToast('');
    try {
      const res = await fetch('/api/hunt/run', { method: 'POST' });
      const data = await res.json();
      setStatusToast(
        `Autonomous Hunt Sweep complete: ${data.discovered ?? 0} new open-to-work signals found, ${
          data.contacted ?? 0
        } Fast-Track invites sent.`
      );
      window.setTimeout(() => window.location.reload(), 1200);
    } finally {
      setRunningHunt(false);
    }
  }

  const visibleApps = apps.filter((a) => {
    if (stageFilter !== 'all' && a.pipeline_stage !== stageFilter) return false;
    if (!a.meets_employer_standards && stageFilter !== 'archived') return false;
    if (searchQuery) {
      const rev = reviewMap[a.id];
      const hay = `${a.candidate_name} ${a.candidate_email} ${a.job_title} ${(rev?.tags || []).join(' ')}`.toLowerCase();
      if (!hay.includes(searchQuery.toLowerCase())) return false;
    }
    return true;
  });

  const openJobsCount = jobs.filter((j) => j.status === 'open').length;

  return (
    <div className="min-h-screen power-room-bg text-slate-100">
      <main className="max-w-6xl mx-auto px-6 py-10 space-y-8">
        {/* Top Command Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="cobalt-pill inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold mb-2">
              <Zap className="w-3.5 h-3.5 text-sky-300" />
              Electric Cobalt Command • {openJobsCount}/{activeSlots} Active Job Slots • {huntsUsed}/
              {huntQuota} Autonomous Hunts
            </div>
            <h1 className="text-3xl font-extrabold text-white">Employer Hiring Command Center</h1>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href="/post-job"
              className="cobalt-btn px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5"
            >
              <Sparkles className="w-4 h-4" />
              Post Role &amp; Launch Hunt
            </Link>
            <Link
              href="/settings/billing"
              className="px-4 py-2.5 rounded-xl bg-slate-900 border border-blue-500/30 text-xs font-semibold text-slate-200"
            >
              Slots &amp; Saved Cards
            </Link>
          </div>
        </div>

        {statusToast && (
          <div className="p-3.5 rounded-xl bg-blue-600/20 border border-sky-400/40 text-sky-200 text-xs flex items-center justify-between">
            <span>{statusToast}</span>
            <button type="button" onClick={() => setStatusToast('')} className="text-slate-300">
              ✕
            </button>
          </div>
        )}

        {/* Navigation Tabs */}
        <div className="flex flex-wrap gap-2 border-b border-blue-500/25 pb-3">
          {[
            { id: 'vault', label: `Candidate Rating Vault (${apps.length})`, icon: Users },
            {
              id: 'hunt',
              label: `Autonomous AI Hunt (${prospects.length})`,
              icon: Target,
            },
            { id: 'jobs', label: `Active Job Slots (${openJobsCount}/${activeSlots})`, icon: Briefcase },
            { id: 'brand', label: '10x Company Hub & Logo/Banner', icon: Building2 },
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
                    : 'bg-slate-900/90 border border-blue-500/25 text-slate-300 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4" />
                {t.label}
              </button>
            );
          })}
        </div>

        {/* TAB 1: CANDIDATE RATING & REVIEW VAULT */}
        {tab === 'vault' && (
          <div className="grid lg:grid-cols-12 gap-6 items-start">
            {/* Candidate List */}
            <div className="lg:col-span-5 cobalt-card p-5 rounded-2xl space-y-4">
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-3" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search candidates, roles, or tags..."
                    className="w-full pl-8 pr-3 py-2 rounded-xl bg-[#050811] border border-blue-500/30 text-xs text-white"
                  />
                </div>
                <select
                  value={stageFilter}
                  onChange={(e) => setStageFilter(e.target.value)}
                  className="px-2.5 py-2 rounded-xl bg-[#050811] border border-blue-500/30 text-xs text-white"
                >
                  <option value="all">All Qualified</option>
                  <option value="new">New</option>
                  <option value="screened">Screened</option>
                  <option value="interviewing">Interviewing</option>
                  <option value="offer">Offer</option>
                  <option value="hired">Hired</option>
                  <option value="archived">Archived / Below Threshold</option>
                </select>
              </div>

              {visibleApps.length === 0 ? (
                <p className="text-xs text-slate-400 py-6 text-center">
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
                            ? 'bg-blue-600/20 border-sky-400 shadow-[0_0_20px_rgba(56,189,248,0.25)]'
                            : 'bg-[#050811] border-blue-500/20 hover:border-blue-400/45'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="font-bold text-sm text-white">{app.candidate_name}</div>
                            <div className="text-[11px] text-slate-400">{app.job_title}</div>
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
                            <span className="px-2 py-0.5 rounded-full bg-sky-400 text-slate-950">
                              AI Hunted
                            </span>
                          )}
                          {app.match_score !== null && (
                            <span className="px-2 py-0.5 rounded-full bg-blue-950 border border-blue-500/30 text-sky-200">
                              Fit {app.match_score}%
                            </span>
                          )}
                          {app.knowledge_score !== null && (
                            <span className="px-2 py-0.5 rounded-full bg-blue-950 border border-blue-500/30 text-sky-300">
                              Know {app.knowledge_score}%
                            </span>
                          )}
                          {app.logic_score !== null && (
                            <span className="px-2 py-0.5 rounded-full bg-blue-950 border border-sky-400/40 text-sky-300">
                              Logic {app.logic_score}%
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Candidate Dossier, Scorecard & Interview Kit */}
            <div className="lg:col-span-7">
              {!selectedApp ? (
                <div className="cobalt-card p-10 rounded-2xl text-center text-xs text-slate-400">
                  Select a candidate on the left to review their AI screening brief, rate &amp; tag
                  them, or launch a tailored AI Interview Toolkit.
                </div>
              ) : (
                <div className="cobalt-card-featured p-6 rounded-2xl space-y-6">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-blue-500/25 pb-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-2xl font-extrabold text-white">
                          {selectedApp.candidate_name}
                        </h2>
                        <span className="cobalt-pill text-[11px] font-bold px-2.5 py-0.5 rounded-full">
                          Integrity: {selectedApp.integrity_flag}
                        </span>
                      </div>
                      <div className="text-xs text-slate-300 mt-1">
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
                      className="px-3 py-2 rounded-xl bg-[#050811] border border-sky-400/45 text-xs font-bold text-sky-300"
                    >
                      <option value="new">Stage: New</option>
                      <option value="screened">Stage: Screened</option>
                      <option value="interviewing">Stage: Interviewing</option>
                      <option value="offer">Stage: Offer Extended</option>
                      <option value="hired">Stage: Hired</option>
                      <option value="archived">Stage: Archived / Silver Medalist</option>
                    </select>
                  </div>

                  {/* Quick Actions: AI Interview Toolkit + Invite / Reject */}
                  <div className="flex flex-wrap gap-2.5">
                    <button
                      type="button"
                      onClick={() => void openInterviewToolkit(false)}
                      className="cobalt-btn px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Brain className="w-4 h-4" />
                      Open Editable AI Interview Toolkit
                    </button>
                    <button
                      type="button"
                      onClick={() => prepareStatusEmail('interview')}
                      className="px-3.5 py-2.5 rounded-xl bg-slate-900 border border-sky-400/40 text-xs font-bold text-sky-300 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      Invite to Interview
                    </button>
                    <button
                      type="button"
                      onClick={() => prepareStatusEmail('rejection')}
                      className="px-3.5 py-2.5 rounded-xl bg-slate-900 border border-blue-500/25 text-xs text-slate-300 cursor-pointer"
                    >
                      Send Polite Pass
                    </button>
                  </div>

                  {/* AI Executive Screening Brief */}
                  {Array.isArray(selectedApp.ai_brief) && selectedApp.ai_brief.length > 0 && (
                    <div className="p-4 rounded-xl bg-[#050811]/90 border border-blue-500/25 space-y-2">
                      <div className="text-xs font-bold text-sky-300">
                        AI Executive Screening Dossier
                      </div>
                      <ul className="space-y-1 text-xs text-slate-200 list-disc pl-4">
                        {selectedApp.ai_brief.map((b, i) => (
                          <li key={i}>{b}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Resume Excerpt */}
                  {selectedApp.resume_text && (
                    <div className="p-4 rounded-xl bg-[#050811]/80 border border-blue-500/20 space-y-1.5">
                      <div className="text-xs font-bold text-slate-300">
                        Submitted Resume &amp; Experience
                      </div>
                      <div className="text-xs text-slate-300 whitespace-pre-line max-h-44 overflow-y-auto">
                        {selectedApp.resume_text}
                      </div>
                    </div>
                  )}

                  {/* 4-Dimension Employer Star Scorecard & Private Vault Notes */}
                  <div className="p-5 rounded-xl bg-[#050811]/90 border border-blue-500/30 space-y-4">
                    <div className="text-sm font-extrabold text-white">
                      Employer Scorecard, Tags &amp; Private Review Vault
                    </div>

                    <div className="grid sm:grid-cols-2 gap-3 text-xs">
                      {[
                        { label: 'Role & Technical Skills', val: skillsStars, set: setSkillsStars },
                        { label: 'Experience Fit', val: expStars, set: setExpStars },
                        { label: 'Logic & Test Mastery', val: screenStars, set: setScreenStars },
                        { label: 'Communication & Reliability', val: commStars, set: setCommStars },
                      ].map((dim) => (
                        <div
                          key={dim.label}
                          className="p-3 rounded-lg bg-slate-950 border border-blue-500/20 flex items-center justify-between"
                        >
                          <span className="text-slate-300">{dim.label}</span>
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
                                      : 'text-slate-600'
                                  }`}
                                />
                              </button>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>

                    <div>
                      <label className="block text-xs text-slate-300 mb-1">
                        Vault Tags (comma-separated: Top Pick, Licensed, Call Next Quarter...)
                      </label>
                      <input
                        type="text"
                        value={tagsText}
                        onChange={(e) => setTagsText(e.target.value)}
                        placeholder="Top Pick, Bilingual, Strong Logic"
                        className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-blue-500/30 text-xs text-white"
                      />
                    </div>

                    <div>
                      <label className="block text-xs text-slate-300 mb-1">
                        Private Hiring Manager Notes (Never shown to candidate)
                      </label>
                      <textarea
                        rows={3}
                        value={privateNotes}
                        onChange={(e) => setPrivateNotes(e.target.value)}
                        placeholder=" Compensation expectations, availability date, reference notes..."
                        className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-blue-500/30 text-xs text-white"
                      />
                    </div>

                    <button
                      type="button"
                      disabled={savingReview}
                      onClick={() => void handleSaveReview()}
                      className="cobalt-btn px-5 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
                    >
                      {savingReview && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      Save Candidate Rating &amp; Review
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: AUTONOMOUS AI HUNT COMMAND CENTER */}
        {tab === 'hunt' && (
          <div className="space-y-6">
            <div className="cobalt-card-featured p-6 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-extrabold text-white flex items-center gap-2">
                  <Target className="w-5 h-5 text-sky-400" />
                  Autonomous AI Candidate Hunt Telemetry
                </h2>
                <p className="text-xs text-slate-300 mt-1">
                  Scans public LinkedIn open-to-work &amp; layoff posts, web portfolios, and
                  TalentStack&apos;s Vault—auto-screening prospects and escalating those who meet
                  your thresholds.
                </p>
              </div>
              <button
                type="button"
                disabled={runningHunt}
                onClick={() => void handleRunAutonomousHunt()}
                className="cobalt-btn px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                {runningHunt ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <RefreshCw className="w-4 h-4" />
                )}
                Run Autonomous Hunt Sweep Now
              </button>
            </div>

            {prospects.length === 0 ? (
              <div className="cobalt-card p-8 rounded-2xl text-center text-xs text-slate-300 space-y-2">
                <p>No hunted leads logged yet.</p>
                <p className="text-slate-400">
                  Publish a job with <strong>Full Autonomous Hunt</strong> enabled (and add{' '}
                  <code>SERPER_API_KEY</code> or <code>EXA_API_KEY</code> in Cloudflare Variables for
                  live LinkedIn/web signal discovery) then click Run Autonomous Hunt Sweep Now.
                </p>
              </div>
            ) : (
              <div className="cobalt-card p-6 rounded-2xl space-y-3">
                {prospects.map((p) => (
                  <div
                    key={p.id}
                    className="p-4 rounded-xl bg-[#050811] border border-blue-500/25 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-sm text-white">{p.full_name}</span>
                        <span className="cobalt-pill text-[10px] font-bold px-2 py-0.5 rounded-full">
                          {p.signal_label}
                        </span>
                        <span className="text-[11px] text-sky-300 font-bold">
                          Signal Fit: {p.profile_fit_score}%
                        </span>
                      </div>
                      {p.signal_snippet && (
                        <p className="text-xs text-slate-400 line-clamp-2">{p.signal_snippet}</p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[11px] px-2.5 py-1 rounded-lg bg-slate-900 border border-blue-500/20 text-slate-300">
                        {p.outreach_status.replace(/_/g, ' ')}
                      </span>
                      {p.source_url && (
                        <a
                          href={p.source_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-2 rounded-lg bg-slate-900 border border-blue-500/30 text-sky-300"
                          title="Open Public Signal URL"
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
                          Approve &amp; Invite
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
                          className="px-3 py-1.5 rounded-lg bg-slate-900 border border-sky-400/40 text-xs text-sky-300 cursor-pointer"
                        >
                          Promote to Vault
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: ACTIVE JOB SLOTS MANAGER */}
        {tab === 'jobs' && (
          <div className="cobalt-card p-6 rounded-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-extrabold text-white">
                  Manage Active Job Slots ({openJobsCount} / {activeSlots} Open)
                </h2>
                <p className="text-xs text-slate-400">
                  Close any filled role in 1 click to immediately free up an active slot for your
                  next opening.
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
                  className="p-4 rounded-xl bg-[#050811] border border-blue-500/25 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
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
                            ? 'bg-sky-400/20 text-sky-300 border border-sky-400/40'
                            : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        {j.status.toUpperCase()}
                      </span>
                    </div>
                    <div className="text-xs text-slate-400 mt-0.5">
                      {j.location} • Hunt: {j.hunt_mode.toUpperCase()} • Logic Test:{' '}
                      {j.logic_enabled ? 'ON' : 'OFF'}
                    </div>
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
                    className="px-3.5 py-2 rounded-xl bg-slate-900 border border-blue-500/30 text-xs font-semibold text-slate-200 cursor-pointer"
                  >
                    {j.status === 'open' ? 'Close Role & Free Slot' : 'Re-Open Role'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 4: 10X COMPANY BRAND HUB & MEDIA UPLOADER */}
        {tab === 'brand' && <CompanyBrandEditor userId={userId} initialCompany={company} />}
      </main>

      {/* EDITABLE AI INTERVIEW TOOLKIT MODAL */}
      {kitOpen && selectedApp && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="cobalt-card-featured max-w-3xl w-full max-h-[90vh] overflow-y-auto rounded-2xl p-6 space-y-5 relative">
            <button
              type="button"
              onClick={() => setKitOpen(false)}
              className="absolute top-4 right-4 p-1.5 rounded-lg bg-slate-900 text-slate-300 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pr-8">
              <div>
                <span className="cobalt-pill text-[10px] font-bold px-2.5 py-0.5 rounded-full">
                  Editable AI Interview Toolkit
                </span>
                <h3 className="text-xl font-extrabold text-white mt-1">
                  Interview Plan: {selectedApp.candidate_name} ({selectedApp.job_title})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => void openInterviewToolkit(true)}
                className="text-xs text-sky-300 hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Regenerate With AI
              </button>
            </div>

            {kitLoading ? (
              <div className="py-12 flex justify-center">
                <Loader2 className="w-6 h-6 animate-spin text-sky-400" />
              </div>
            ) : (
              <>
                <div className="p-3.5 rounded-xl bg-[#050811] border border-sky-400/35 text-xs text-sky-200">
                  <strong>Coaching Focus:</strong> {kitFocus}
                </div>

                <div className="space-y-4">
                  {kitQuestions.map((q, idx) => (
                    <div
                      key={q.id}
                      className="p-4 rounded-xl bg-[#050811]/90 border border-blue-500/25 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-sky-300 uppercase">
                          Q{idx + 1} • {q.category.replace('_', ' ')}
                        </span>
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] text-slate-400">Live Score:</span>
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
                                  ? 'bg-sky-400 text-slate-950'
                                  : 'bg-slate-900 text-slate-400'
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
                            className="text-slate-500 hover:text-red-300 ml-1 cursor-pointer"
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
                        className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-blue-500/25 text-xs text-white font-semibold"
                      />

                      <div className="grid sm:grid-cols-2 gap-2 text-[11px]">
                        <div className="p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-emerald-200">
                          <strong>Strong Signal:</strong> {q.greenFlags}
                        </div>
                        <div className="p-2.5 rounded-lg bg-red-500/10 border border-red-500/25 text-red-200">
                          <strong>Red Flag:</strong> {q.redFlags}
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
                        placeholder="Type live answer notes during interview..."
                        className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-200"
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
                          prompt: 'Type your custom interview question...',
                          whyAsk: 'Custom employer verification',
                          greenFlags: 'Clear ownership and concrete examples',
                          redFlags: 'Vague or evasive answer',
                          score: 0,
                          notes: '',
                        },
                      ])
                    }
                    className="px-3 py-2 rounded-xl bg-slate-900 border border-blue-500/30 text-xs text-sky-300 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Custom Interview Question
                  </button>
                </div>

                <div className="grid sm:grid-cols-3 gap-3 pt-2">
                  <div>
                    <label className="block text-xs text-slate-300 mb-1">Final Recommendation</label>
                    <select
                      value={kitRec}
                      onChange={(e) => setKitRec(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-[#050811] border border-blue-500/30 text-xs text-white"
                    >
                      <option value="pending">Pending Interview</option>
                      <option value="strong_hire">Strong Hire</option>
                      <option value="hire">Hire</option>
                      <option value="hold">Hold / Backup</option>
                      <option value="pass">Pass</option>
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs text-slate-300 mb-1">
                      Overall Debrief Summary
                    </label>
                    <input
                      type="text"
                      value={kitDebrief}
                      onChange={(e) => setKitDebrief(e.target.value)}
                      placeholder="Key takeaways, start date, compensation alignment..."
                      className="w-full px-3 py-2 rounded-xl bg-[#050811] border border-blue-500/30 text-xs text-white"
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
                    Save Interview Kit &amp; Scorecard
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
              className="absolute top-4 right-4 p-1.5 rounded-lg bg-slate-900 text-slate-300 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
            <h3 className="text-lg font-extrabold text-white">
              {emailType === 'interview' ? 'Send Interview Invitation' : 'Send Polite Status Update'}
            </h3>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Subject</label>
              <input
                type="text"
                required
                value={emailSubject}
                onChange={(e) => setEmailSubject(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#050811] border border-blue-500/30 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Editable Email Body</label>
              <textarea
                rows={6}
                required
                value={emailBody}
                onChange={(e) => setEmailBody(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#050811] border border-blue-500/30 text-xs text-white"
              />
            </div>
            <button
              type="submit"
              disabled={sendingEmail}
              className="cobalt-btn w-full py-2.5 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              {sendingEmail ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              Send Email Now
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
