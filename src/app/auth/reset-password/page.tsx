'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import type { EmailOtpType } from '@supabase/supabase-js';
import { ArrowRight, CheckCircle2, KeyRound, Loader2, Mail } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

function ResetPasswordInner() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [verifyingLink, setVerifyingLink] = useState(true);
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');

  // Inline re-request reset link state if link expired
  const [retryEmail, setRetryEmail] = useState('');
  const [retrySending, setRetrySending] = useState(false);
  const [retrySentMessage, setRetrySentMessage] = useState('');

  useEffect(() => {
    let active = true;
    const supabase = createClient();

    const urlError = searchParams.get('error');
    const tokenHash = searchParams.get('token_hash');
    const otpType = (searchParams.get('type') || 'recovery') as EmailOtpType;
    const code = searchParams.get('code');

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (event === 'PASSWORD_RECOVERY' || Boolean(session)) {
        setReady(true);
        setVerifyingLink(false);
      }
    });

    async function verifyArrivalSession() {
      try {
        if (urlError === 'expired_link') {
          if (active) {
            setError('This password recovery link has expired or was already used.');
            setVerifyingLink(false);
          }
          return;
        }

        if (tokenHash) {
          const { error: otpErr } = await supabase.auth.verifyOtp({
            type: otpType,
            token_hash: tokenHash,
          });
          if (!active) return;
          if (otpErr) {
            setError('This password recovery link has expired or was already used.');
          } else {
            setReady(true);
          }
          setVerifyingLink(false);
          return;
        }

        if (code) {
          const { error: codeErr } = await supabase.auth.exchangeCodeForSession(code);
          if (!active) return;
          if (!codeErr) {
            setReady(true);
            setVerifyingLink(false);
            return;
          }
        }

        const { data } = await supabase.auth.getSession();
        if (!active) return;
        if (data.session) {
          setReady(true);
        }
      } finally {
        if (active) setVerifyingLink(false);
      }
    }

    void verifyArrivalSession();

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [searchParams]);

  async function handleUpdatePassword(e: React.FormEvent) {
    e.preventDefault();
    setError('');

    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSaving(true);
    try {
      const supabase = createClient();
      const { error: updErr } = await supabase.auth.updateUser({ password });
      if (updErr) throw new Error(updErr.message);

      setDone(true);
      window.setTimeout(() => {
        router.refresh();
        router.push('/login');
      }, 1800);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to update password.');
    } finally {
      setSaving(false);
    }
  }

  async function handleRequestFreshLink(e: React.FormEvent) {
    e.preventDefault();
    setRetrySending(true);
    setError('');
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: retryEmail.trim() }),
      });
      const data = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) throw new Error(data.error || 'Could not send reset link.');
      setRetrySentMessage(
        data.message ||
          'If an account exists for that email, a fresh password reset link is on its way.'
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to send reset email.');
    } finally {
      setRetrySending(false);
    }
  }

  return (
    <div className="cobalt-card-featured max-w-md w-full rounded-2xl p-8 space-y-6">
      <div className="text-center space-y-2">
        <span className="cobalt-pill inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold">
          <KeyRound className="w-3.5 h-3.5 text-sky-300" />
          Account Security
        </span>
        <h1 className="text-2xl font-extrabold text-white">
          {ready ? 'Set Your New Password' : 'Reset Your Password'}
        </h1>
        <p className="text-xs text-slate-200">
          {ready
            ? 'Choose a strong new password (at least 8 characters) for your TalentStack account.'
            : 'Enter your account email below to receive a secure one-time password reset link.'}
        </p>
      </div>

      {verifyingLink ? (
        <div className="py-10 flex flex-col items-center justify-center gap-3 text-xs text-sky-200">
          <Loader2 className="w-6 h-6 animate-spin text-sky-300" />
          <span>Verifying your recovery session...</span>
        </div>
      ) : done ? (
        <div className="p-4 rounded-xl bg-blue-600/25 border border-sky-400/45 text-white text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-sky-300 shrink-0" />
          <span>Password updated! Redirecting you to sign in...</span>
        </div>
      ) : ready ? (
        <form onSubmit={handleUpdatePassword} className="space-y-4">
          {error && (
            <div className="p-3.5 rounded-xl bg-red-500/15 border border-red-400/40 text-red-100 text-xs">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-200 mb-1">
              New Password (8+ characters)
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#060b19] border border-blue-400/35 text-sm text-white"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-200 mb-1">
              Confirm New Password
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#060b19] border border-blue-400/35 text-sm text-white"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="cobalt-btn w-full py-3 rounded-xl font-bold text-xs inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            {saving ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <ArrowRight className="w-4 h-4" />
            )}
            Save New Password
          </button>
        </form>
      ) : (
        <div className="space-y-4">
          {error && (
            <div className="p-3.5 rounded-xl bg-amber-500/15 border border-amber-400/45 text-amber-100 text-xs">
              {error}
            </div>
          )}

          {retrySentMessage ? (
            <div className="p-4 rounded-xl bg-blue-600/25 border border-sky-400/45 text-white text-xs space-y-2">
              <div className="flex items-center gap-2 font-bold">
                <CheckCircle2 className="w-4 h-4 text-sky-300 shrink-0" />
                <span>Check Your Email</span>
              </div>
              <p className="text-slate-100 leading-relaxed">{retrySentMessage}</p>
            </div>
          ) : (
            <form onSubmit={handleRequestFreshLink} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-200 mb-1">
                  Account Email Address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-sky-300 absolute left-3.5 top-3" />
                  <input
                    type="email"
                    required
                    value={retryEmail}
                    onChange={(e) => setRetryEmail(e.target.value)}
                    placeholder="you@company.com"
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-[#060b19] border border-blue-400/35 text-sm text-white"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={retrySending}
                className="cobalt-btn w-full py-3 rounded-xl font-bold text-xs inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                {retrySending ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Mail className="w-4 h-4" />
                )}
                Send Password Reset Link
              </button>
            </form>
          )}

          <div className="text-center pt-2">
            <Link href="/login" className="text-xs font-bold text-sky-300 hover:underline">
              &larr; Back to Sign In
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <div className="min-h-[calc(100vh-4rem)] power-room-bg flex items-center justify-center px-6 py-12 text-slate-100">
      <Suspense
        fallback={
          <div className="cobalt-card p-10 rounded-2xl flex items-center justify-center">
            <Loader2 className="w-6 h-6 animate-spin text-sky-300" />
          </div>
        }
      >
        <ResetPasswordInner />
      </Suspense>
    </div>
  );
}
