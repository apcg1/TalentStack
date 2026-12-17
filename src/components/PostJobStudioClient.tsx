'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  CheckCircle2,
  ClipboardCheck,
  Loader2,
  Plus,
  Shield,
  Sliders,
  Sparkles,
  MapPin,
  Trash2,
} from 'lucide-react';
import type { AssessmentQuestion } from '@/lib/ai/engine';
import type { NearbyCityOption } from '@/lib/jobs/us-geo';

interface Props {
  defaultCompanyName: string;
  defaultLocation: string;
  nearbyTargetCities?: NearbyCityOption[];
  slotsRemaining: number;
  subscriptionTier: string;
}

export default function PostJobStudioClient({
  defaultCompanyName,
  defaultLocation,
  nearbyTargetCities = [],
  slotsRemaining,
}: Props) {
  const router = useRouter();

  const [title, setTitle] = useState('');
  const [companyName, setCompanyName] = useState(defaultCompanyName);
  const [location, setLocation] = useState(defaultLocation);
  const [workMode, setWorkMode] = useState('onsite');
  const [employmentType, setEmploymentType] = useState('FULL_TIME');
  const [payMin, setPayMin] = useState<string>('75000');
  const [payMax, setPayMax] = useState<string>('95000');
  const [payUnit, setPayUnit] = useState<'year' | 'hour'>('year');
  const [benefitsSummary, setBenefitsSummary] = useState(
    'Medical, Dental & Vision insurance, 401(k) match, Paid Time Off'
  );
  const [skillsInput, setSkillsInput] = useState('');
  const [requiredLicense, setRequiredLicense] = useState('');
  const [description, setDescription] = useState('');

  // Pre-Screen Builder (Backend engine unchanged; UI labels discreet & concise)
  const [assessmentEnabled, setAssessmentEnabled] = useState(true);
  const [logicEnabled, setLogicEnabled] = useState(true);
  const [logicRecommended, setLogicRecommended] = useState<boolean | null>(null);
  const [roleCategory, setRoleCategory] = useState('general');
  const [passingScore, setPassingScore] = useState(70);
  const [questions, setQuestions] = useState<AssessmentQuestion[]>([]);
  const [complianceWarnings, setComplianceWarnings] = useState<string[]>([]);

  // Automated Shortlist Delivery Preferences (Conceals internal sourcing mechanics)
  const [huntMode, setHuntMode] = useState<'off' | 'copilot' | 'autonomous'>('autonomous');
  const [huntMinFit, setHuntMinFit] = useState(75);
  const [huntMinKnowledge, setHuntMinKnowledge] = useState(70);
  const [huntMinLogic, setHuntMinLogic] = useState(70);

  const [generatingCopy, setGeneratingCopy] = useState(false);
  const [generatingTest, setGeneratingTest] = useState(false);
  const [employerAttested, setEmployerAttested] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [savedDefaultLocMsg, setSavedDefaultLocMsg] = useState('');
  const [error, setError] = useState('');

  const parsedSkills = skillsInput
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  async function handleGenerateCopy() {
    if (!title.trim()) {
      setError('Enter a job title first.');
      return;
    }
    setError('');
    setGeneratingCopy(true);
    try {
      const res = await fetch('/api/ai/generate-assessment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'job_copy',
          title,
          location,
          skills: parsedSkills,
          description,
        }),
      });
      const data = await res.json();
      if (data.description) setDescription(data.description);
    } finally {
      setGeneratingCopy(false);
    }
  }

  async function handleGenerateAssessment(overrideLogic?: boolean) {
    if (!title.trim()) {
      setError('Enter a job title before generating pre-screen questions.');
      return;
    }
    setError('');
    setGeneratingTest(true);
    try {
      const res = await fetch('/api/ai/generate-assessment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'assessment',
          title,
          description,
          skills: parsedSkills,
          location,
          payMin: Number(payMin) || undefined,
          payMax: Number(payMax) || undefined,
          benefitsSummary,
          forceLogic: overrideLogic,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Unable to build pre-screen.');

      setComplianceWarnings(data.compliance?.warnings || []);
      setRoleCategory(data.assessment.roleCategory);
      setLogicRecommended(data.assessment.logicRecommended);
      setLogicEnabled(data.assessment.logicRecommended);
      setQuestions(data.assessment.questions || []);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to build pre-screen.');
    } finally {
      setGeneratingTest(false);
    }
  }

  function updateQuestion(idx: number, patch: Partial<AssessmentQuestion>) {
    setQuestions((prev) => prev.map((q, i) => (i === idx ? { ...q, ...patch } : q)));
  }

  function addCustomQuestion(section: 'knowledge' | 'logic') {
    if (section === 'logic') setLogicEnabled(true);
    setQuestions((prev) => [
      ...prev,
      {
        id: `custom_${Date.now()}`,
        section,
        type: 'multiple_choice',
        prompt:
          section === 'logic'
            ? 'Enter your analytical scenario question...'
            : 'Enter your role readiness question...',
        options: ['Option A (Correct)', 'Option B', 'Option C', 'Option D'],
        correctIndex: 0,
        rubric: 'Demonstrates clear practical accuracy.',
      },
    ]);
  }

  async function handlePublish(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setPublishing(true);
    try {
      const res = await fetch('/api/jobs/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          companyName,
          location,
          workMode,
          employmentType,
          payMin: Number(payMin) || null,
          payMax: Number(payMax) || null,
          payUnit,
          benefitsSummary,
          description,
          requiredSkills: parsedSkills,
          requiredLicense,
          assessmentEnabled,
          logicEnabled,
          passingScore,
          roleCategory,
          logicRecommended: Boolean(logicRecommended),
          questions,
          huntMode,
          huntMinFit,
          huntMinKnowledge,
          huntMinLogic,
          employerAttested,
        }),
      });
      const data = await res.json();
      if (data.redirectToPricing) {
        window.location.href = '/pricing?reason=no_slots';
        return;
      }
      if (!res.ok) throw new Error(data.error || 'Could not publish job.');
      router.push(`/jobs/${data.jobId}`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Publish failed.');
      setPublishing(false);
    }
  }

  return (
    <div className="min-h-screen power-room-bg text-slate-100">
      <main className="max-w-5xl mx-auto px-6 py-12 space-y-8">
        <div>
          <div className="cobalt-pill inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold mb-2">
            {slotsRemaining} Active Job Slot(s) Available
          </div>
          <h1 className="text-3xl font-extrabold text-white">Create Open Position</h1>
        </div>

        {error && (
          <div className="p-4 rounded-xl bg-red-500/15 border border-red-400/40 text-red-100 text-xs">
            {error}
          </div>
        )}

        <form onSubmit={handlePublish} className="space-y-8">
          {/* PANEL 1: ROLE DETAILS */}
          <section className="cobalt-card p-7 rounded-2xl space-y-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-bold text-white flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-sky-300" />
                1. Position Details
              </h2>
              <button
                type="button"
                disabled={generatingCopy}
                onClick={() => void handleGenerateCopy()}
                className="cobalt-btn px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                {generatingCopy ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                Draft Description
              </button>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-200 mb-1">
                  Job Title *
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Senior Operations Coordinator"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#060b19] border border-blue-400/35 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-200 mb-1">
                  Company Name *
                </label>
                <input
                  type="text"
                  required
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder="Acme Operations"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#060b19] border border-blue-400/35 text-sm text-white"
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-3 gap-4">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-slate-200">
                    U.S. City, State (or US Remote) *
                  </label>
                  <button
                    type="button"
                    onClick={async () => {
                      if (!location.trim()) return;
                      await fetch('/api/preferences/filters', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                          action: 'save_job_defaults',
                          preferredLocation: location.trim(),
                          filters: { useAutoLocation: false, anchorLocation: location.trim() },
                        }),
                      }).catch(() => {});
                      setSavedDefaultLocMsg(`Saved ${location.trim()} as default.`);
                    }}
                    className="text-[11px] font-bold text-sky-300 hover:underline cursor-pointer"
                  >
                    Set as Default
                  </button>
                </div>
                <input
                  type="text"
                  required
                  value={location}
                  onChange={(e) => {
                    setLocation(e.target.value);
                    setSavedDefaultLocMsg('');
                  }}
                  placeholder="e.g. Clark, NJ or Remote (United States)"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#060b19] border border-blue-400/35 text-sm text-white"
                />
                {savedDefaultLocMsg && (
                  <div className="text-[11px] text-sky-300 mt-1 font-semibold">
                    {savedDefaultLocMsg}
                  </div>
                )}
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-200 mb-1">Work Mode</label>
                <select
                  value={workMode}
                  onChange={(e) => setWorkMode(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#060b19] border border-blue-400/35 text-sm text-white"
                >
                  <option value="onsite">On-Site</option>
                  <option value="hybrid">Hybrid</option>
                  <option value="remote">Remote</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-200 mb-1">
                  Employment Type
                </label>
                <select
                  value={employmentType}
                  onChange={(e) => setEmploymentType(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#060b19] border border-blue-400/35 text-sm text-white"
                >
                  <option value="FULL_TIME">Full-Time</option>
                  <option value="PART_TIME">Part-Time</option>
                  <option value="CONTRACTOR">Contract</option>
                </select>
              </div>
            </div>

            {nearbyTargetCities.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <span className="text-slate-300 font-semibold inline-flex items-center gap-1 mr-1">
                  <MapPin className="w-3 h-3 text-sky-300" />
                  Closest Target Cities:
                </span>
                {nearbyTargetCities.map((c) => (
                  <button
                    key={c.label}
                    type="button"
                    onClick={() => {
                      setLocation(c.label);
                      if (workMode === 'remote') setWorkMode('onsite');
                    }}
                    className={`px-2.5 py-0.5 rounded-full border cursor-pointer transition ${
                      location === c.label
                        ? 'bg-blue-600/35 border-sky-300 text-white font-bold'
                        : 'bg-[#060b19] border-blue-400/25 text-slate-200 hover:border-sky-300/60'
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    setLocation('Remote (United States)');
                    setWorkMode('remote');
                  }}
                  className={`px-2.5 py-0.5 rounded-full border cursor-pointer transition ${
                    location === 'Remote (United States)'
                      ? 'bg-blue-600/35 border-sky-300 text-white font-bold'
                      : 'bg-[#060b19] border-blue-400/25 text-sky-200 hover:border-sky-300/60'
                  }`}
                >
                  Remote (United States)
                </button>
              </div>
            )}

            <div className="grid sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-200 mb-1">
                  Minimum Pay ($)
                </label>
                <input
                  type="number"
                  value={payMin}
                  onChange={(e) => setPayMin(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#060b19] border border-blue-400/35 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-200 mb-1">
                  Maximum Pay ($)
                </label>
                <input
                  type="number"
                  value={payMax}
                  onChange={(e) => setPayMax(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#060b19] border border-blue-400/35 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-200 mb-1">Pay Basis</label>
                <select
                  value={payUnit}
                  onChange={(e) => setPayUnit(e.target.value as 'year' | 'hour')}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#060b19] border border-blue-400/35 text-sm text-white"
                >
                  <option value="year">Per Year</option>
                  <option value="hour">Per Hour</option>
                </select>
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-200 mb-1">
                  Key Skills (comma-separated)
                </label>
                <input
                  type="text"
                  value={skillsInput}
                  onChange={(e) => setSkillsInput(e.target.value)}
                  placeholder="Operations, Scheduling, Budgeting"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#060b19] border border-blue-400/35 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-200 mb-1">
                  Required License / Credential (Optional)
                </label>
                <input
                  type="text"
                  value={requiredLicense}
                  onChange={(e) => setRequiredLicense(e.target.value)}
                  placeholder="CDL Class A, RN, CPA..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#060b19] border border-blue-400/35 text-sm text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-200 mb-1">
                Benefits Offered
              </label>
              <input
                type="text"
                value={benefitsSummary}
                onChange={(e) => setBenefitsSummary(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#060b19] border border-blue-400/35 text-sm text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-200 mb-1">
                Role Description *
              </label>
              <textarea
                rows={6}
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe responsibilities and qualifications, or click Draft Description above..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#060b19] border border-blue-400/35 text-sm text-white"
              />
            </div>

            {complianceWarnings.length > 0 && (
              <div className="p-3.5 rounded-xl bg-amber-500/15 border border-amber-400/45 text-amber-100 text-xs space-y-1">
                <div className="font-bold flex items-center gap-1.5">
                  <Shield className="w-4 h-4 text-amber-300" />
                  Informational Posting Reminder (Not Legal Advice):
                </div>
                {complianceWarnings.map((w, i) => (
                  <div key={i}>• {w}</div>
                ))}
              </div>
            )}
          </section>

          {/* PANEL 2: CANDIDATE PRE-SCREEN */}
          <section className="cobalt-card p-7 rounded-2xl space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-white flex items-center gap-2">
                  <ClipboardCheck className="w-5 h-5 text-sky-300" />
                  2. Candidate Pre-Screen
                </h2>
                <p className="text-xs text-slate-200 mt-0.5">
                  Generate a short role-readiness check and customize any question before
                  publishing.
                </p>
              </div>

              <button
                type="button"
                disabled={generatingTest}
                onClick={() => void handleGenerateAssessment()}
                className="cobalt-btn px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                {generatingTest ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <ClipboardCheck className="w-4 h-4" />
                )}
                {questions.length > 0 ? 'Refresh Questions' : 'Generate Pre-Screen'}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-5 p-4 rounded-xl bg-[#060b19] border border-blue-400/25 text-xs">
              <label className="flex items-center gap-2 cursor-pointer font-semibold text-white">
                <input
                  type="checkbox"
                  checked={assessmentEnabled}
                  onChange={(e) => setAssessmentEnabled(e.target.checked)}
                />
                Require Pre-Screen After Application
              </label>

              <label className="flex items-center gap-2 cursor-pointer font-semibold text-sky-200">
                <input
                  type="checkbox"
                  checked={logicEnabled}
                  onChange={(e) => {
                    const next = e.target.checked;
                    setLogicEnabled(next);
                    if (next && !questions.some((q) => q.section === 'logic') && title.trim()) {
                      void handleGenerateAssessment(true);
                    }
                  }}
                />
                Include Problem-Solving Check
              </label>

              <div className="flex items-center gap-2 ml-auto">
                <span className="text-slate-200 font-semibold">Passing Score:</span>
                <input
                  type="number"
                  min={40}
                  max={95}
                  value={passingScore}
                  onChange={(e) => setPassingScore(Number(e.target.value) || 70)}
                  className="w-16 px-2 py-1 rounded-lg bg-[#0c142c] border border-blue-400/35 text-white text-center font-bold"
                />
                <span className="text-slate-200">%</span>
              </div>
            </div>

            {logicRecommended !== null && (
              <div className="p-3.5 rounded-xl bg-blue-600/20 border border-sky-400/40 text-xs text-slate-100 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-sky-300 shrink-0" />
                <span>
                  Pre-screen configured for this role. You can edit, add, or remove any item below.
                </span>
              </div>
            )}

            {assessmentEnabled && questions.length > 0 && (
              <div className="space-y-4">
                {questions
                  .map((q, idx) => ({ q, idx }))
                  .filter(({ q }) => logicEnabled || q.section !== 'logic')
                  .map(({ q, idx }, displayNum) => (
                    <div
                      key={q.id}
                      className="p-4 rounded-xl bg-[#060b19] border border-blue-400/25 space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="cobalt-pill text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full">
                            Q{displayNum + 1} •{' '}
                            {q.section === 'logic' ? 'Problem Solving' : 'Role Readiness'}
                          </span>

                          <select
                            value={q.type}
                            onChange={(e) =>
                              updateQuestion(idx, {
                                type: e.target.value as AssessmentQuestion['type'],
                              })
                            }
                            className="px-2.5 py-1 rounded-lg bg-[#0c142c] border border-blue-400/30 text-xs text-white"
                          >
                            <option value="multiple_choice">Multiple Choice</option>
                            <option value="short_answer">Written Response</option>
                          </select>
                        </div>

                        <button
                          type="button"
                          onClick={() => setQuestions((prev) => prev.filter((_, i) => i !== idx))}
                          className="p-1.5 rounded-lg text-slate-300 hover:text-red-300 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      <textarea
                        rows={2}
                        value={q.prompt}
                        onChange={(e) => updateQuestion(idx, { prompt: e.target.value })}
                        className="w-full px-3 py-2 rounded-lg bg-[#0c142c] border border-blue-400/30 text-xs text-white"
                      />

                      {q.type === 'multiple_choice' ? (
                        <div className="grid sm:grid-cols-2 gap-2">
                          {q.options.map((opt, optIdx) => (
                            <div key={optIdx} className="flex items-center gap-2">
                              <input
                                type="radio"
                                name={`correct_${q.id}`}
                                checked={q.correctIndex === optIdx}
                                onChange={() => updateQuestion(idx, { correctIndex: optIdx })}
                                title="Mark as correct answer"
                              />
                              <input
                                type="text"
                                value={opt}
                                onChange={(e) => {
                                  const nextOpts = [...q.options];
                                  nextOpts[optIdx] = e.target.value;
                                  updateQuestion(idx, { options: nextOpts });
                                }}
                                className={`w-full px-2.5 py-1.5 rounded-lg bg-[#0c142c] border text-xs ${
                                  q.correctIndex === optIdx
                                    ? 'border-sky-300 text-white font-semibold'
                                    : 'border-blue-400/20 text-slate-200'
                                }`}
                              />
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div>
                          <label className="block text-[11px] font-semibold text-sky-200 mb-1">
                            Evaluation Criteria:
                          </label>
                          <input
                            type="text"
                            value={q.rubric}
                            onChange={(e) => updateQuestion(idx, { rubric: e.target.value })}
                            className="w-full px-3 py-1.5 rounded-lg bg-[#0c142c] border border-blue-400/30 text-xs text-white"
                          />
                        </div>
                      )}
                    </div>
                  ))}

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => addCustomQuestion('knowledge')}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#0c142c] border border-blue-400/35 text-xs font-semibold text-white cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5 text-sky-300" />
                    Add Role Question
                  </button>
                  <button
                    type="button"
                    onClick={() => addCustomQuestion('logic')}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#0c142c] border border-blue-400/35 text-xs font-semibold text-sky-200 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Problem-Solving Question
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* PANEL 3: SHORTLIST STANDARDS (Discreet, Outcome-Only Copy) */}
          <section className="cobalt-card p-7 rounded-2xl space-y-5">
            <div>
              <h2 className="text-lg font-bold text-white flex items-center gap-2">
                <Sliders className="w-5 h-5 text-sky-300" />
                3. Shortlist Delivery &amp; Minimum Standards
              </h2>
              <p className="text-xs text-slate-200 mt-0.5">
                Set how matched candidates enter your shortlist and the minimum scores required for
                immediate review notifications.
              </p>
            </div>

            <div className="grid sm:grid-cols-3 gap-3">
              {[
                {
                  key: 'autonomous',
                  title: 'Automatic Shortlist Delivery',
                  desc: 'Deliver candidates automatically once they pass your minimum shortlist standards.',
                },
                {
                  key: 'copilot',
                  title: 'Review Matches First',
                  desc: 'Preview matched profiles in your workspace before sending invitations.',
                },
                {
                  key: 'off',
                  title: 'Direct Applications Only',
                  desc: 'Receive inbound applications without automated candidate matching.',
                },
              ].map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setHuntMode(opt.key as 'off' | 'copilot' | 'autonomous')}
                  className={`p-4 rounded-xl text-left border transition cursor-pointer ${
                    huntMode === opt.key
                      ? 'bg-blue-600/25 border-sky-300 text-white'
                      : 'bg-[#060b19] border-blue-400/25 text-slate-200'
                  }`}
                >
                  <div className="text-xs font-extrabold text-sky-200">{opt.title}</div>
                  <p className="text-[11px] text-slate-200 mt-1">{opt.desc}</p>
                </button>
              ))}
            </div>

            {huntMode !== 'off' && (
              <div className="grid sm:grid-cols-3 gap-4 p-4 rounded-xl bg-[#060b19] border border-blue-400/25">
                <div>
                  <label className="block text-xs font-semibold text-slate-200 mb-1">
                    Min Background Fit: <strong className="text-sky-300">{huntMinFit}%</strong>
                  </label>
                  <input
                    type="range"
                    min={50}
                    max={95}
                    step={5}
                    value={huntMinFit}
                    onChange={(e) => setHuntMinFit(Number(e.target.value))}
                    className="w-full"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-200 mb-1">
                    Min Role Readiness:{' '}
                    <strong className="text-sky-300">{huntMinKnowledge}%</strong>
                  </label>
                  <input
                    type="range"
                    min={50}
                    max={95}
                    step={5}
                    value={huntMinKnowledge}
                    onChange={(e) => setHuntMinKnowledge(Number(e.target.value))}
                    className="w-full"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-200 mb-1">
                    Min Problem-Solving:{' '}
                    <strong className="text-sky-300">{huntMinLogic}%</strong>
                  </label>
                  <input
                    type="range"
                    min={50}
                    max={95}
                    step={5}
                    value={huntMinLogic}
                    onChange={(e) => setHuntMinLogic(Number(e.target.value))}
                    className="w-full"
                  />
                </div>
              </div>
            )}
          </section>

          <label className="cobalt-card p-5 rounded-2xl flex items-start gap-3 text-xs text-slate-200 cursor-pointer leading-relaxed">
            <input
              type="checkbox"
              required
              checked={employerAttested}
              onChange={(e) => setEmployerAttested(e.target.checked)}
              className="mt-0.5"
            />
            <span>
              <strong>Employer Compliance Attestation:</strong> I confirm that this is a bona fide
              open position, that all role requirements, pay disclosures, and pre-screen questions
              are job-related and comply with applicable equal-opportunity (EEOC / ADA / NJLAD),
              pay-transparency, and automated-decision laws, that meaningful human review will be
              applied to applicants, and that I agree to the TalentStack{' '}
              <Link href="/terms" target="_blank" className="text-sky-300 font-bold hover:underline">
                Terms of Service
              </Link>{' '}
              (including employer indemnification and non-FCRA obligations). *
            </span>
          </label>

          <button
            type="submit"
            disabled={publishing}
            className="cobalt-btn w-full py-4 rounded-2xl font-extrabold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            {publishing ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : (
              <Sparkles className="w-5 h-5" />
            )}
            Publish Role
          </button>
        </form>
      </main>
    </div>
  );
}
