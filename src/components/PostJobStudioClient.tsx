'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  Brain,
  CheckCircle2,
  Loader2,
  Plus,
  Shield,
  Sparkles,
  Target,
  Trash2,
  Zap,
} from 'lucide-react';
import type { AssessmentQuestion } from '@/lib/ai/engine';

interface Props {
  defaultCompanyName: string;
  defaultLocation: string;
  slotsRemaining: number;
  subscriptionTier: string;
}

export default function PostJobStudioClient({
  defaultCompanyName,
  defaultLocation,
  slotsRemaining,
  subscriptionTier,
}: Props) {
  const router = useRouter();

  // Panel 1: Job & NJ/NY Pay Transparency
  const [title, setTitle] = useState('');
  const [companyName, setCompanyName] = useState(defaultCompanyName);
  const [location, setLocation] = useState(defaultLocation);
  const [workMode, setWorkMode] = useState('onsite');
  const [employmentType, setEmploymentType] = useState('FULL_TIME');
  const [payMin, setPayMin] = useState<string>('75000');
  const [payMax, setPayMax] = useState<string>('95000');
  const [payUnit, setPayUnit] = useState<'year' | 'hour'>('year');
  const [benefitsSummary, setBenefitsSummary] = useState(
    'Medical, Dental & Vision insurance, 401(k) with employer match, 15 days PTO + paid holidays'
  );
  const [skillsInput, setSkillsInput] = useState('');
  const [requiredLicense, setRequiredLicense] = useState('');
  const [description, setDescription] = useState('');

  // Panel 2: Adaptive Knowledge + Applied Logic Assessment Builder
  const [assessmentEnabled, setAssessmentEnabled] = useState(true);
  const [logicEnabled, setLogicEnabled] = useState(true);
  const [logicRecommended, setLogicRecommended] = useState<boolean | null>(null);
  const [logicRationale, setLogicRationale] = useState('');
  const [roleCategory, setRoleCategory] = useState('general');
  const [passingScore, setPassingScore] = useState(70);
  const [questions, setQuestions] = useState<AssessmentQuestion[]>([]);
  const [complianceWarnings, setComplianceWarnings] = useState<string[]>([]);

  // Panel 3: Autonomous AI Hunt Mode & Employer Thresholds
  const [huntMode, setHuntMode] = useState<'off' | 'copilot' | 'autonomous'>('autonomous');
  const [huntMinFit, setHuntMinFit] = useState(75);
  const [huntMinKnowledge, setHuntMinKnowledge] = useState(70);
  const [huntMinLogic, setHuntMinLogic] = useState(70);

  const [generatingCopy, setGeneratingCopy] = useState(false);
  const [generatingTest, setGeneratingTest] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState('');

  const parsedSkills = skillsInput
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  async function handleGenerateCopy() {
    if (!title.trim()) {
      setError('Enter a job title first so AI can draft tailored copy.');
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
      setError('Enter a job title before generating the AI Knowledge & Logic test.');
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
      if (!res.ok) throw new Error(data.error || 'AI generator error');

      setComplianceWarnings(data.compliance?.warnings || []);
      setRoleCategory(data.assessment.roleCategory);
      setLogicRecommended(data.assessment.logicRecommended);
      setLogicEnabled(data.assessment.logicRecommended);
      setLogicRationale(data.assessment.logicRationale);
      setQuestions(data.assessment.questions || []);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to generate assessment.');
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
            ? 'Enter your custom Applied Logic scenario or rule check...'
            : 'Enter your custom Role Knowledge question...',
        options: ['Option A (Correct)', 'Option B', 'Option C', 'Option D'],
        correctIndex: 0,
        rubric: 'Evaluates job-related precision.',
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
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="cobalt-pill inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold mb-2">
              <Zap className="w-3.5 h-3.5 text-sky-300" />
              Electric Cobalt Hiring Studio • {slotsRemaining} Active Slot(s) Open ({subscriptionTier.toUpperCase()})
            </div>
            <h1 className="text-3xl font-extrabold text-white">
              Publish Role, Configure Logic Test &amp; Launch Autonomous AI Hunt
            </h1>
          </div>
        </div>

        {error && (
          <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs">
            {error}
          </div>
        )}

        <form onSubmit={handlePublish} className="space-y-8">
          {/* PANEL 1: ROLE DETAILS + NJ/NY PAY TRANSPARENCY SHIELD */}
          <section className="cobalt-card p-7 rounded-2xl space-y-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-bold text-white flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-sky-400" />
                1. Role Specification &amp; NJ/NY Pay Transparency Shield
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
                AI Write Job Post
              </button>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-slate-300 mb-1">Job Title *</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Senior Logistics Operations Coordinator"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#050811] border border-blue-500/30 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Company Name *</label>
                <input
                  type="text"
                  required
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder="AllPower Logistics NJ"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#050811] border border-blue-500/30 text-sm text-white"
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs text-slate-300 mb-1">City, State (or Remote) *</label>
                <input
                  type="text"
                  required
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="Clark, NJ"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#050811] border border-blue-500/30 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Work Mode</label>
                <select
                  value={workMode}
                  onChange={(e) => setWorkMode(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#050811] border border-blue-500/30 text-sm text-white"
                >
                  <option value="onsite">On-Site</option>
                  <option value="hybrid">Hybrid</option>
                  <option value="remote">100% Remote</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Employment Type</label>
                <select
                  value={employmentType}
                  onChange={(e) => setEmploymentType(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#050811] border border-blue-500/30 text-sm text-white"
                >
                  <option value="FULL_TIME">Full-Time</option>
                  <option value="PART_TIME">Part-Time</option>
                  <option value="CONTRACTOR">Contract</option>
                </select>
              </div>
            </div>

            <div className="grid sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs text-slate-300 mb-1">Minimum Pay ($)</label>
                <input
                  type="number"
                  value={payMin}
                  onChange={(e) => setPayMin(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#050811] border border-blue-500/30 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Maximum Pay ($)</label>
                <input
                  type="number"
                  value={payMax}
                  onChange={(e) => setPayMax(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#050811] border border-blue-500/30 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Pay Unit</label>
                <select
                  value={payUnit}
                  onChange={(e) => setPayUnit(e.target.value as 'year' | 'hour')}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#050811] border border-blue-500/30 text-sm text-white"
                >
                  <option value="year">Per Year (Salary)</option>
                  <option value="hour">Per Hour</option>
                </select>
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-slate-300 mb-1">
                  Core Skills (comma-separated)
                </label>
                <input
                  type="text"
                  value={skillsInput}
                  onChange={(e) => setSkillsInput(e.target.value)}
                  placeholder="Dispatch Routing, ERP, Excel Margin Analysis, DOT Compliance"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#050811] border border-blue-500/30 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">
                  Required License / Certification (Optional Knock-Out)
                </label>
                <input
                  type="text"
                  value={requiredLicense}
                  onChange={(e) => setRequiredLicense(e.target.value)}
                  placeholder="CDL Class A, RN License, CPA, OSHA-30..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#050811] border border-blue-500/30 text-sm text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs text-slate-300 mb-1">
                Explicit Benefits Offered (Required for NJ/NY Pay Transparency Compliance)
              </label>
              <input
                type="text"
                value={benefitsSummary}
                onChange={(e) => setBenefitsSummary(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#050811] border border-blue-500/30 text-sm text-white"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-300 mb-1">Job Description *</label>
              <textarea
                rows={6}
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Click 'AI Write Job Post' above or paste your role details..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#050811] border border-blue-500/30 text-sm text-white"
              />
            </div>

            {complianceWarnings.length > 0 && (
              <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-400/40 text-amber-200 text-xs space-y-1">
                <div className="font-bold flex items-center gap-1.5">
                  <Shield className="w-4 h-4 text-amber-400" />
                  Pay Transparency Compliance Check:
                </div>
                {complianceWarnings.map((w, i) => (
                  <div key={i}>• {w}</div>
                ))}
              </div>
            )}
          </section>

          {/* PANEL 2: ADAPTIVE AI KNOWLEDGE + APPLIED LOGIC ASSESSMENT BUILDER */}
          <section className="cobalt-card-featured p-7 rounded-2xl space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-white flex items-center gap-2">
                  <Brain className="w-5 h-5 text-sky-400" />
                  2. Adaptive AI Knowledge + Applied Logic Assessment Builder
                </h2>
                <p className="text-xs text-slate-300 mt-0.5">
                  AI detects whether this position warrants an Applied Logic test alongside Role
                  Knowledge—and every question is 100% editable before you publish.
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
                  <Brain className="w-4 h-4" />
                )}
                {questions.length > 0 ? 'Regenerate AI Assessment' : 'Auto-Build AI Assessment'}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-5 p-4 rounded-xl bg-[#050811]/85 border border-blue-500/25 text-xs">
              <label className="flex items-center gap-2 cursor-pointer font-semibold text-white">
                <input
                  type="checkbox"
                  checked={assessmentEnabled}
                  onChange={(e) => setAssessmentEnabled(e.target.checked)}
                />
                Enable Post-Apply Candidate Screening
              </label>

              <label className="flex items-center gap-2 cursor-pointer font-semibold text-sky-300">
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
                Include Applied Logic Test Section
              </label>

              <div className="flex items-center gap-2 ml-auto">
                <span className="text-slate-300">Passing Benchmark:</span>
                <input
                  type="number"
                  min={40}
                  max={95}
                  value={passingScore}
                  onChange={(e) => setPassingScore(Number(e.target.value) || 70)}
                  className="w-16 px-2 py-1 rounded-lg bg-slate-900 border border-blue-500/30 text-white text-center font-bold"
                />
                <span className="text-slate-400">%</span>
              </div>
            </div>

            {logicRecommended !== null && (
              <div className="p-3.5 rounded-xl bg-blue-600/15 border border-sky-400/35 text-xs text-sky-200 flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
                <div>
                  <strong>
                    AI Role Analysis ({roleCategory.replace('_', ' ').toUpperCase()}):{' '}
                    {logicRecommended
                      ? 'Applied Logic Module Recommended & Added'
                      : 'Applied Logic Module Optional (Knowledge-First Selected)'}
                  </strong>
                  <div className="text-slate-300 mt-0.5">{logicRationale}</div>
                </div>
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
                      className="p-4 rounded-xl bg-[#050811]/90 border border-blue-500/25 space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span
                            className={`text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full ${
                              q.section === 'logic'
                                ? 'bg-sky-400 text-slate-950'
                                : 'bg-blue-600/30 text-sky-200 border border-blue-400/30'
                            }`}
                          >
                            Q{displayNum + 1} •{' '}
                            {q.section === 'logic' ? 'Applied Logic' : 'Role Knowledge'}
                          </span>

                          <select
                            value={q.type}
                            onChange={(e) =>
                              updateQuestion(idx, {
                                type: e.target.value as AssessmentQuestion['type'],
                              })
                            }
                            className="px-2 py-1 rounded-lg bg-slate-900 border border-blue-500/25 text-xs text-slate-200"
                          >
                            <option value="multiple_choice">Multiple Choice</option>
                            <option value="short_answer">Short Practical Response (AI Graded)</option>
                          </select>
                        </div>

                        <button
                          type="button"
                          onClick={() => setQuestions((prev) => prev.filter((_, i) => i !== idx))}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-red-300 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      <textarea
                        rows={2}
                        value={q.prompt}
                        onChange={(e) => updateQuestion(idx, { prompt: e.target.value })}
                        className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-blue-500/25 text-xs text-white"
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
                                className={`w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border text-xs ${
                                  q.correctIndex === optIdx
                                    ? 'border-sky-400 text-sky-200'
                                    : 'border-slate-800 text-slate-300'
                                }`}
                              />
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div>
                          <label className="block text-[11px] text-sky-300 mb-1">
                            AI Grading Rubric (Editable):
                          </label>
                          <input
                            type="text"
                            value={q.rubric}
                            onChange={(e) => updateQuestion(idx, { rubric: e.target.value })}
                            className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-blue-500/25 text-xs text-slate-200"
                          />
                        </div>
                      )}
                    </div>
                  ))}

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => addCustomQuestion('knowledge')}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 border border-blue-500/30 text-xs text-slate-200 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5 text-sky-400" />
                    Add Knowledge Question
                  </button>
                  <button
                    type="button"
                    onClick={() => addCustomQuestion('logic')}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 border border-sky-400/40 text-xs text-sky-300 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Applied Logic Question
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* PANEL 3: AUTONOMOUS AI HUNT MODE & ESCALATION THRESHOLDS */}
          <section className="cobalt-card p-7 rounded-2xl space-y-5">
            <div>
              <h2 className="text-lg font-bold text-white flex items-center gap-2">
                <Target className="w-5 h-5 text-sky-400" />
                3. Autonomous AI Candidate Hunt Mode &amp; Escalation Standards
              </h2>
              <p className="text-xs text-slate-300 mt-0.5">
                Let TalentStack scan LinkedIn open-to-work/layoff signals, public portfolios, and
                our internal Talent Vault—inviting &amp; screening prospects automatically and only
                sending you candidates who clear your minimum standards.
              </p>
            </div>

            <div className="grid sm:grid-cols-3 gap-3">
              {[
                {
                  key: 'autonomous',
                  title: 'Full Autonomous Hunt',
                  desc: 'AI discovers signals, emails/texts opt-in invites, screens automatically & alerts you only when standards are met.',
                },
                {
                  key: 'copilot',
                  title: 'Co-Pilot Approval Mode',
                  desc: 'AI discovers & scores open-to-work leads daily; you click 1 button to approve outreach.',
                },
                {
                  key: 'off',
                  title: 'Inbound Only (Off)',
                  desc: 'Rely strictly on direct applicants, Google for Jobs, and outbound XML feeds.',
                },
              ].map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setHuntMode(opt.key as 'off' | 'copilot' | 'autonomous')}
                  className={`p-4 rounded-xl text-left border transition cursor-pointer ${
                    huntMode === opt.key
                      ? 'bg-blue-600/20 border-sky-400 text-white shadow-[0_0_22px_rgba(56,189,248,0.28)]'
                      : 'bg-[#050811] border-blue-500/20 text-slate-300'
                  }`}
                >
                  <div className="text-xs font-extrabold text-sky-300">{opt.title}</div>
                  <p className="text-[11px] text-slate-300 mt-1">{opt.desc}</p>
                </button>
              ))}
            </div>

            {huntMode !== 'off' && (
              <div className="grid sm:grid-cols-3 gap-4 p-4 rounded-xl bg-[#050811]/85 border border-blue-500/25">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">
                    Min Profile / Resume Fit: <strong className="text-sky-300">{huntMinFit}%</strong>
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
                  <label className="block text-xs text-slate-300 mb-1">
                    Min Role Knowledge Score:{' '}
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
                  <label className="block text-xs text-slate-300 mb-1">
                    Min Applied Logic Score:{' '}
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

          <button
            type="submit"
            disabled={publishing}
            className="cobalt-btn w-full py-4 rounded-2xl font-extrabold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            {publishing ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : (
              <Zap className="w-5 h-5" />
            )}
            Publish Job, Activate Assessment &amp; Start AI Syndication
          </button>
        </form>
      </main>
    </div>
  );
}
