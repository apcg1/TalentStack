'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Briefcase,
  CheckCircle2,
  Loader2,
  Sparkles,
  FileText,
  AlertCircle,
  Send,
} from 'lucide-react';

export default function QuickApplyButton({
  jobId,
  isSignedIn,
  userRole,
  hasResume,
  resumeFilename,
  initialApplied,
  initialStatus,
  initialScore,
}: {
  jobId: string;
  isSignedIn: boolean;
  userRole: string | null;
  hasResume: boolean;
  resumeFilename: string | null;
  initialApplied: boolean;
  initialStatus: string | null;
  initialScore: number | null;
}) {
  const router = useRouter();
  const [applied, setApplied] = useState(initialApplied);
  const [status, setStatus] = useState(initialStatus || 'submitted');
  const [matchScore, setMatchScore] = useState<number | null>(initialScore);
  const [coverNote, setCoverNote] = useState('');
  const [showNote, setShowNote] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (!isSignedIn) {
    return (
      <div className="space-y-3">
        <Link
          href="/login"
          className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm transition"
        >
          <Briefcase className="w-4 h-4" />
          Sign In to Quick Apply
        </Link>
        <p className="text-[11px] text-slate-400 text-center">
          New to TalentStack? Create a free candidate account to apply in 1 click.
        </p>
      </div>
    );
  }

  if (userRole === 'employer') {
    return (
      <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2.5 text-center">
        <p className="text-xs text-slate-300">
          You&apos;re signed in as an <strong>Employer</strong>.
        </p>
        <Link
          href="/dashboard/employer"
          className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white transition"
        >
          Open Employer Dashboard
        </Link>
      </div>
    );
  }

  if (applied) {
    return (
      <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 space-y-3">
        <div className="flex items-center gap-2 text-emerald-300 font-semibold text-sm">
          <CheckCircle2 className="w-5 h-5 shrink-0" />
          Application Submitted
        </div>

        <div className="flex items-center justify-between text-xs text-slate-300">
          <span>Status:</span>
          <span className="capitalize font-semibold text-white">{status}</span>
        </div>

        {matchScore !== null && (
          <div className="flex items-center justify-between text-xs text-slate-300">
            <span className="inline-flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
              AI Match Score:
            </span>
            <span className="font-bold text-emerald-300">{matchScore} / 100</span>
          </div>
        )}

        <Link
          href="/dashboard/candidate"
          className="w-full inline-flex items-center justify-center py-2 rounded-lg bg-slate-900 border border-slate-800 hover:border-slate-700 text-xs font-medium text-slate-200 transition"
        >
          Track in Candidate Portal
        </Link>
      </div>
    );
  }

  async function handleQuickApply() {
    setError('');
    setSubmitting(true);

    try {
      const res = await fetch('/api/apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jobId, coverNote }),
      });

      const data = (await res.json()) as {
        error?: string;
        score?: number;
        application?: { status?: string };
      };
      if (!res.ok) throw new Error(data.error || 'Failed to submit application.');

      setApplied(true);
      setStatus(data.application?.status || 'submitted');
      if (typeof data.score === 'number') {
        setMatchScore(data.score);
      }
      router.refresh();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Application failed.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-3">
      {hasResume ? (
        <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-300">
          <FileText className="w-4 h-4 text-emerald-400 shrink-0" />
          <span className="truncate">
            Using:{' '}
            <strong className="text-white">{resumeFilename || 'Saved Profile Resume'}</strong>
          </span>
        </div>
      ) : (
        <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-200 space-y-1.5">
          <div className="flex items-center gap-1.5 font-semibold">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            No resume on file yet
          </div>
          <p className="text-[11px] text-amber-200/80">
            Uploading or generating a resume boosts your AI Match Score.{' '}
            <Link href="/dashboard/candidate" className="underline hover:text-white">
              Upload now
            </Link>{' '}
            or apply with your profile.
          </p>
        </div>
      )}

      {showNote ? (
        <textarea
          rows={3}
          value={coverNote}
          onChange={(e) => setCoverNote(e.target.value)}
          placeholder="Optional 1–2 sentence note for the hiring manager..."
          className="w-full rounded-xl bg-slate-950 border border-slate-800 p-3 text-xs text-slate-200 focus:border-emerald-500 focus:outline-none"
        />
      ) : (
        <button
          type="button"
          onClick={() => setShowNote(true)}
          className="text-xs text-slate-400 hover:text-emerald-400 transition cursor-pointer"
        >
          + Add an optional note to the hiring team
        </button>
      )}

      {error && (
        <div className="p-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs">
          {error}
        </div>
      )}

      <button
        type="button"
        disabled={submitting}
        onClick={handleQuickApply}
        className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-semibold text-sm transition cursor-pointer"
      >
        {submitting ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin" />
            Scoring &amp; Submitting...
          </>
        ) : (
          <>
            <Send className="w-4 h-4" />
            1-Click Quick Apply
          </>
        )}
      </button>
    </div>
  );
}
