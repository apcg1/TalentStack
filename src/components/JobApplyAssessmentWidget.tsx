'use client';

import { useEffect, useRef, useState } from 'react';
import {
  Brain,
  CheckCircle2,
  Clock,
  Loader2,
  Send,
  Shield,
  Zap,
} from 'lucide-react';

interface SanitizedQuestion {
  id: string;
  section: 'knowledge' | 'logic';
  type: 'multiple_choice' | 'short_answer' | 'knockout';
  prompt: string;
  options: string[];
}

interface Props {
  jobId: string;
  jobTitle: string;
  companyName: string;
  inviteToken?: string;
  prefillName?: string;
  prefillEmail?: string;
  prefillPhone?: string;
}

export default function JobApplyAssessmentWidget({
  jobId,
  jobTitle,
  companyName,
  inviteToken,
  prefillName = '',
  prefillEmail = '',
  prefillPhone = '',
}: Props) {
  const [stage, setStage] = useState<'resume' | 'assessment' | 'done'>('resume');
  const [candidateName, setCandidateName] = useState(prefillName);
  const [candidateEmail, setCandidateEmail] = useState(prefillEmail);
  const [candidatePhone, setCandidatePhone] = useState(prefillPhone);
  const [smsOptIn, setSmsOptIn] = useState(true);
  const [resumeText, setResumeText] = useState('');

  const [applicationId, setApplicationId] = useState('');
  const [assessmentToken, setAssessmentToken] = useState('');
  const [questions, setQuestions] = useState<SanitizedQuestion[]>([]);
  const [answers, setAnswers] = useState<
    Record<string, { selectedIndex?: number; textAnswer?: string }>
  >({});

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [resultSummary, setResultSummary] = useState<{
    matchScore?: number;
    knowledgeScore?: number;
    logicScore?: number | null;
    qualified?: boolean;
  } | null>(null);

  const startTimeRef = useRef<number>(Date.now());
  const pasteCountRef = useRef<number>(0);
  const tabSwitchesRef = useRef<number>(0);
  const [elapsedSec, setElapsedSec] = useState(0);

  useEffect(() => {
    if (stage !== 'assessment') return;
    startTimeRef.current = Date.now();

    const timer = window.setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - startTimeRef.current) / 1000));
    }, 1000);

    function onVisibility() {
      if (document.hidden) tabSwitchesRef.current += 1;
    }
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [stage]);

  async function handleStage1Submit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await fetch('/api/applications/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jobId,
          candidateName,
          candidateEmail,
          candidatePhone,
          smsOptIn,
          resumeText,
          inviteToken,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not submit application.');

      setApplicationId(data.applicationId);
      setAssessmentToken(data.assessmentToken || '');
      if (data.requiresAssessment && Array.isArray(data.questions) && data.questions.length > 0) {
        setQuestions(data.questions);
        setStage('assessment');
      } else {
        setResultSummary({ matchScore: data.matchScore, qualified: true });
        setStage('done');
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Submission error.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleStage2Assessment(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const formattedAnswers = questions.map((q) => ({
        questionId: q.id,
        selectedIndex: answers[q.id]?.selectedIndex,
        textAnswer: answers[q.id]?.textAnswer || '',
      }));

      const res = await fetch('/api/applications/complete-assessment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          applicationId,
          assessmentToken,
          answers: formattedAnswers,
          completionSeconds: Math.max(5, Math.floor((Date.now() - startTimeRef.current) / 1000)),
          pasteCount: pasteCountRef.current,
          tabSwitches: tabSwitchesRef.current,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not submit assessment.');

      setResultSummary({
        knowledgeScore: data.knowledgeScore,
        logicScore: data.logicScore,
        qualified: data.qualifiedForEmployerReview,
      });
      setStage('done');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Assessment grading failed.');
    } finally {
      setSubmitting(false);
    }
  }

  if (stage === 'done') {
    return (
      <div className="cobalt-card-featured p-7 rounded-2xl space-y-4">
        <div className="flex items-center gap-2.5 text-sky-300 font-extrabold text-lg">
          <CheckCircle2 className="w-6 h-6 text-sky-400" />
          Fast-Track Application &amp; Screening Complete!
        </div>
        <p className="text-sm text-slate-200">
          Your profile for <strong>{jobTitle}</strong> at <strong>{companyName}</strong> has been
          analyzed and logged in our AI Hiring Vault.
        </p>
        {resultSummary && (
          <div className="flex flex-wrap gap-2 pt-1">
            {typeof resultSummary.knowledgeScore === 'number' && (
              <span className="cobalt-pill px-3 py-1 rounded-full text-xs font-bold">
                Role Knowledge: {resultSummary.knowledgeScore}%
              </span>
            )}
            {typeof resultSummary.logicScore === 'number' && (
              <span className="cobalt-pill px-3 py-1 rounded-full text-xs font-bold">
                Applied Logic: {resultSummary.logicScore}%
              </span>
            )}
          </div>
        )}
      </div>
    );
  }

  if (stage === 'assessment') {
    return (
      <form onSubmit={handleStage2Assessment} className="cobalt-card-featured p-7 rounded-2xl space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-blue-500/25 pb-4">
          <div>
            <span className="cobalt-pill text-[11px] font-bold px-2.5 py-1 rounded-full inline-flex items-center gap-1">
              <Brain className="w-3.5 h-3.5" />
              Step 2 of 2 • Fast-Track Knowledge &amp; Logic Screen
            </span>
            <h3 className="text-xl font-extrabold text-white mt-2">
              Complete Your 3-Minute {jobTitle} Screen
            </h3>
            <p className="text-xs text-slate-300">
              Your resume is already saved! Finish these {questions.length} role-specific items so
              AI can fast-track your dossier straight to {companyName}&apos;s hiring manager.
            </p>
          </div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#050811] border border-blue-500/30 text-xs text-sky-300 font-mono shrink-0">
            <Clock className="w-3.5 h-3.5" />
            {Math.floor(elapsedSec / 60)}:{String(elapsedSec % 60).padStart(2, '0')}
          </div>
        </div>

        {error && (
          <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs">
            {error}
          </div>
        )}

        <div className="space-y-5">
          {questions.map((q, idx) => (
            <div
              key={q.id}
              className="p-5 rounded-xl bg-[#050811]/90 border border-blue-500/25 space-y-3"
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-sky-300">
                  Question {idx + 1} of {questions.length} •{' '}
                  {q.section === 'logic' ? 'Applied Logic' : 'Role Knowledge'}
                </span>
              </div>
              <p className="text-sm font-semibold text-white leading-relaxed">{q.prompt}</p>

              {q.type === 'short_answer' ? (
                <textarea
                  rows={4}
                  required
                  value={answers[q.id]?.textAnswer || ''}
                  onPaste={() => {
                    pasteCountRef.current += 1;
                  }}
                  onChange={(e) =>
                    setAnswers((prev) => ({
                      ...prev,
                      [q.id]: { ...prev[q.id], textAnswer: e.target.value },
                    }))
                  }
                  placeholder="Write your concise practical approach and measurable outcome..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-blue-500/30 text-sm text-white"
                />
              ) : (
                <div className="space-y-2">
                  {q.options.map((opt, optIdx) => {
                    const selected = answers[q.id]?.selectedIndex === optIdx;
                    return (
                      <label
                        key={optIdx}
                        className={`flex items-start gap-3 p-3 rounded-xl border text-xs cursor-pointer transition ${
                          selected
                            ? 'bg-blue-600/20 border-sky-400 text-white'
                            : 'bg-slate-950/80 border-slate-800 hover:border-blue-500/40 text-slate-200'
                        }`}
                      >
                        <input
                          type="radio"
                          required
                          name={`ans_${q.id}`}
                          checked={selected}
                          onChange={() =>
                            setAnswers((prev) => ({
                              ...prev,
                              [q.id]: { selectedIndex: optIdx },
                            }))
                          }
                          className="mt-0.5"
                        />
                        <span>{opt}</span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          ))}
        </div>

        <div className="p-3 rounded-xl bg-slate-950/70 border border-blue-500/15 text-[11px] text-slate-400 flex items-start gap-2">
          <Shield className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
          <span>
            Automated Screening Disclosure &amp; ADA Accommodation: TalentStack assists{' '}
            {companyName} by scoring job-related responses against employer-defined rubrics. If you
            require a disability or testing accommodation, reply directly to your confirmation or
            note it in any written response for human review.
          </span>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="cobalt-btn w-full py-3.5 rounded-xl font-extrabold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" />}
          Submit Screening &amp; Send Dossier to {companyName}
        </button>
      </form>
    );
  }

  return (
    <form onSubmit={handleStage1Submit} className="cobalt-card p-6 rounded-2xl space-y-4">
      <div>
        <span className="cobalt-pill text-[11px] font-bold px-2.5 py-1 rounded-full">
          {inviteToken ? 'AI Fast-Track Invitation' : '1-Minute Fast-Track Apply'}
        </span>
        <h3 className="text-lg font-extrabold text-white mt-2">
          Apply for {jobTitle} at {companyName}
        </h3>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs">
          {error}
        </div>
      )}

      <div className="grid sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-xs text-slate-300 mb-1">Full Name *</label>
          <input
            type="text"
            required
            value={candidateName}
            onChange={(e) => setCandidateName(e.target.value)}
            placeholder="Jordan Taylor"
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#050811] border border-blue-500/30 text-sm text-white"
          />
        </div>
        <div>
          <label className="block text-xs text-slate-300 mb-1">Email Address *</label>
          <input
            type="email"
            required
            value={candidateEmail}
            onChange={(e) => setCandidateEmail(e.target.value)}
            placeholder="jordan@email.com"
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#050811] border border-blue-500/30 text-sm text-white"
          />
        </div>
      </div>

      <div>
        <label className="block text-xs text-slate-300 mb-1">Mobile Phone (Optional)</label>
        <input
          type="tel"
          value={candidatePhone}
          onChange={(e) => setCandidatePhone(e.target.value)}
          placeholder="(732) 555-0144"
          className="w-full px-3.5 py-2.5 rounded-xl bg-[#050811] border border-blue-500/30 text-sm text-white"
        />
      </div>

      <div>
        <label className="block text-xs text-slate-300 mb-1">
          Resume / Experience Summary * (Paste Resume or Key Experience)
        </label>
        <textarea
          rows={5}
          required
          value={resumeText}
          onChange={(e) => setResumeText(e.target.value)}
          placeholder="Paste your resume text, LinkedIn summary, certifications, and key achievements..."
          className="w-full px-3.5 py-2.5 rounded-xl bg-[#050811] border border-blue-500/30 text-sm text-white"
        />
      </div>

      <label className="flex items-start gap-2 text-[11px] text-slate-300 cursor-pointer">
        <input
          type="checkbox"
          checked={smsOptIn}
          onChange={(e) => setSmsOptIn(e.target.checked)}
          className="mt-0.5"
        />
        <span>
          Text me fast-track interview status updates &amp; high-fit role matches from TalentStack
          (msg/data rates may apply; reply STOP anytime to opt out).
        </span>
      </label>

      <button
        type="submit"
        disabled={submitting}
        className="cobalt-btn w-full py-3 rounded-xl font-bold text-xs inline-flex items-center justify-center gap-2 cursor-pointer"
      >
        {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
        Continue to Fast-Track Screen &rarr;
      </button>
    </form>
  );
}
