'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Loader2,
  Send,
  Shield,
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
  const [smsOptIn, setSmsOptIn] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [resumeText, setResumeText] = useState('');

  const [applicationId, setApplicationId] = useState('');
  const [assessmentToken, setAssessmentToken] = useState('');
  const [questions, setQuestions] = useState<SanitizedQuestion[]>([]);
  const [answers, setAnswers] = useState<
    Record<string, { selectedIndex?: number; textAnswer?: string }>
  >({});

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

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
          termsAccepted,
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
      if (!res.ok) throw new Error(data.error || 'Could not submit responses.');

      setStage('done');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Submission failed.');
    } finally {
      setSubmitting(false);
    }
  }

  if (stage === 'done') {
    return (
      <div className="cobalt-card-featured p-7 rounded-2xl space-y-3">
        <div className="flex items-center gap-2.5 text-sky-300 font-extrabold text-lg">
          <CheckCircle2 className="w-6 h-6 text-sky-300" />
          Application Complete
        </div>
        <p className="text-sm text-slate-100 leading-relaxed">
          Thank you for applying for <strong>{jobTitle}</strong> at <strong>{companyName}</strong>.
          Your profile has been delivered directly to the hiring team for review.
        </p>
      </div>
    );
  }

  if (stage === 'assessment') {
    return (
      <form
        onSubmit={handleStage2Assessment}
        className="cobalt-card-featured p-7 rounded-2xl space-y-6"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-blue-400/25 pb-4">
          <div>
            <span className="cobalt-pill text-[11px] font-bold px-2.5 py-1 rounded-full inline-flex items-center gap-1">
              <ClipboardCheck className="w-3.5 h-3.5" />
              Step 2 of 2 • Quick Role Check
            </span>
            <h3 className="text-xl font-extrabold text-white mt-2">
              Complete Your {jobTitle} Pre-Screen
            </h3>
            <p className="text-xs text-slate-200 mt-0.5">
              Answer {questions.length} brief role questions to finalize your priority application
              with {companyName}.
            </p>
          </div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#060b19] border border-blue-400/35 text-xs text-sky-200 font-mono shrink-0">
            <Clock className="w-3.5 h-3.5" />
            {Math.floor(elapsedSec / 60)}:{String(elapsedSec % 60).padStart(2, '0')}
          </div>
        </div>

        {error && (
          <div className="p-3.5 rounded-xl bg-red-500/15 border border-red-400/40 text-red-100 text-xs">
            {error}
          </div>
        )}

        <div className="space-y-5">
          {questions.map((q, idx) => (
            <div
              key={q.id}
              className="p-5 rounded-xl bg-[#060b19] border border-blue-400/25 space-y-3"
            >
              <span className="text-[11px] font-bold uppercase tracking-wider text-sky-300 block">
                Question {idx + 1} of {questions.length}
              </span>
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
                  placeholder="Share your practical approach and outcome..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#0c142c] border border-blue-400/35 text-sm text-white"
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
                            ? 'bg-blue-600/25 border-sky-300 text-white font-semibold'
                            : 'bg-[#0c142c] border-blue-400/20 hover:border-blue-300/45 text-slate-100'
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

        <div className="p-3 rounded-xl bg-[#060b19] border border-blue-400/20 text-[11px] text-slate-200 flex items-start gap-2">
          <Shield className="w-4 h-4 text-sky-300 shrink-0 mt-0.5" />
          <span>
            Equal Opportunity, Non-FCRA &amp; ADA Accommodation Notice: Pre-screen responses are
            assistive job-related indicators reviewed by {companyName} (not an FCRA consumer
            report). Need a disability accommodation? Note it in any response or see our{' '}
            <Link href="/disclaimer" target="_blank" className="text-sky-300 underline">
              Hiring &amp; Pre-Screen Disclaimer
            </Link>
            .
          </span>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="cobalt-btn w-full py-3.5 rounded-xl font-extrabold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
          Submit Application
        </button>
      </form>
    );
  }

  return (
    <form onSubmit={handleStage1Submit} className="cobalt-card p-6 rounded-2xl space-y-4">
      <div>
        <span className="cobalt-pill text-[11px] font-bold px-2.5 py-1 rounded-full">
          {inviteToken ? 'Priority Shortlist Invitation' : 'Direct Application'}
        </span>
        <h3 className="text-lg font-extrabold text-white mt-2">
          Apply for {jobTitle}
        </h3>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-500/15 border border-red-400/40 text-red-100 text-xs">
          {error}
        </div>
      )}

      <div className="grid sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-semibold text-slate-200 mb-1">Full Name *</label>
          <input
            type="text"
            required
            value={candidateName}
            onChange={(e) => setCandidateName(e.target.value)}
            placeholder="Jordan Taylor"
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#060b19] border border-blue-400/35 text-sm text-white"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-200 mb-1">
            Email Address *
          </label>
          <input
            type="email"
            required
            value={candidateEmail}
            onChange={(e) => setCandidateEmail(e.target.value)}
            placeholder="jordan@email.com"
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#060b19] border border-blue-400/35 text-sm text-white"
          />
        </div>
      </div>

      <div>
        <label className="block text-xs font-semibold text-slate-200 mb-1">
          Mobile Phone (Optional)
        </label>
        <input
          type="tel"
          value={candidatePhone}
          onChange={(e) => setCandidatePhone(e.target.value)}
          placeholder="(732) 555-0144"
          className="w-full px-3.5 py-2.5 rounded-xl bg-[#060b19] border border-blue-400/35 text-sm text-white"
        />
      </div>

      <div>
        <label className="block text-xs font-semibold text-slate-200 mb-1">
          Resume / Experience Summary *
        </label>
        <textarea
          rows={5}
          required
          value={resumeText}
          onChange={(e) => setResumeText(e.target.value)}
          placeholder="Paste your resume text, relevant experience, licenses, and key accomplishments..."
          className="w-full px-3.5 py-2.5 rounded-xl bg-[#060b19] border border-blue-400/35 text-sm text-white"
        />
      </div>

      <label className="flex items-start gap-2.5 p-3 rounded-xl bg-[#060b19] border border-blue-400/25 text-[11px] text-slate-200 cursor-pointer leading-relaxed">
        <input
          type="checkbox"
          required
          checked={termsAccepted}
          onChange={(e) => setTermsAccepted(e.target.checked)}
          className="mt-0.5"
        />
        <span>
          I certify my application information is truthful and agree to the TalentStack{' '}
          <Link href="/terms" target="_blank" className="text-sky-300 font-bold hover:underline">
            Terms of Service
          </Link>
          ,{' '}
          <Link href="/privacy" target="_blank" className="text-sky-300 font-bold hover:underline">
            Privacy Policy
          </Link>
          , and{' '}
          <Link href="/disclaimer" target="_blank" className="text-sky-300 font-bold hover:underline">
            Automated Pre-Screen &amp; Non-FCRA Disclosure
          </Link>{' '}
          (TalentStack is a software platform, not the hiring employer). *
        </span>
      </label>

      <label className="flex items-start gap-2.5 text-[11px] text-slate-300 cursor-pointer leading-relaxed">
        <input
          type="checkbox"
          checked={smsOptIn}
          onChange={(e) => setSmsOptIn(e.target.checked)}
          className="mt-0.5"
        />
        <span>
          <strong>Optional SMS Updates:</strong> I agree to receive automated application status
          and direct role invitation texts from TalentStack at the mobile number provided. Consent
          is not required to apply. Msg &amp; data rates may apply; msg frequency varies. Reply
          STOP to cancel or HELP for help.
        </span>
      </label>

      <button
        type="submit"
        disabled={submitting}
        className="cobalt-btn w-full py-3 rounded-xl font-bold text-xs inline-flex items-center justify-center gap-2 cursor-pointer"
      >
        {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
        Continue &rarr;
      </button>
    </form>
  );
}
