'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowRight,
  Briefcase,
  CheckCircle2,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  User,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { TERMS_VERSION } from '@/lib/legal/constants';

function LoginFormInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = searchParams.get('next') || '';
  const initialModeParam = searchParams.get('mode');

  const [mode, setMode] = useState<'signin' | 'signup' | 'forgot'>(
    initialModeParam === 'forgot'
      ? 'forgot'
      : initialModeParam === 'signup'
        ? 'signup'
        : 'signin'
  );
  const [accountRole, setAccountRole] = useState<'candidate' | 'employer'>('employer');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (initialModeParam === 'forgot') setMode('forgot');
    else if (initialModeParam === 'signup') setMode('signup');
  }, [initialModeParam]);

  async function handleForgotSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setMessage('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim() }),
      });
      const data = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) throw new Error(data.error || 'Could not send password reset email.');
      setMessage(
        data.message ||
          'If an account exists for that email address, a password reset link has been sent.'
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Password reset request failed.');
    } finally {
      setLoading(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setMessage('');

    if (mode === 'signup' && !acceptedTerms) {
      setError(
        'Please confirm that you are at least 18 years old and agree to the Terms of Service and Privacy Policy.'
      );
      return;
    }

    setLoading(true);

    try {
      const supabase = createClient();

      if (mode === 'signup') {
        const acceptedAtIso = new Date().toISOString();
        const { data, error: signUpErr } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/auth/callback`,
            data: {
              full_name: fullName.trim(),
              role: accountRole,
              terms_accepted_at: acceptedAtIso,
              terms_version: TERMS_VERSION,
            },
          },
        });

        if (signUpErr) throw new Error(signUpErr.message);

        if (data.user) {
          const { error: v4Err } = await supabase.from('profiles').upsert(
            {
              id: data.user.id,
              role: accountRole,
              full_name: fullName.trim() || null,
              terms_accepted_at: acceptedAtIso,
              terms_version: TERMS_VERSION,
            },
            { onConflict: 'id' }
          );

          if (v4Err) {
            await supabase.from('profiles').upsert(
              {
                id: data.user.id,
                role: accountRole,
              },
              { onConflict: 'id' }
            );
          }
        }

        if (data.session) {
          const target =
            nextPath ||
            (accountRole === 'employer' ? '/dashboard/employer' : '/dashboard/candidate');
          router.refresh();
          router.push(target);
          return;
        }

        setMessage('Account created! Check your inbox to confirm your email, then sign in.');
        setMode('signin');
        return;
      }

      const { data, error: signInErr } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (signInErr) throw new Error(signInErr.message);

      let destination = nextPath;
      if (!destination && data.user) {
        try {
          const meRes = await fetch('/api/admin/me', { cache: 'no-store' });
          if (meRes.ok) {
            const meData = (await meRes.json()) as {
              isAdmin?: boolean;
              role?: string | null;
            };
            if (meData.isAdmin || meData.role === 'admin') {
              destination = '/admin';
            } else if (meData.role === 'employer') {
              destination = '/dashboard/employer';
            } else {
              destination = '/dashboard/candidate';
            }
          }
        } catch {
          const { data: prof } = await supabase
            .from('profiles')
            .select('role')
            .eq('id', data.user.id)
            .maybeSingle();

          destination =
            prof?.role === 'admin'
              ? '/admin'
              : prof?.role === 'employer'
                ? '/dashboard/employer'
                : '/dashboard/candidate';
        }
      }

      router.refresh();
      router.push(destination || '/');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="cobalt-card-featured max-w-md w-full rounded-2xl p-8 space-y-6">
      <div className="text-center space-y-2">
        <span className="cobalt-pill inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold">
          {mode === 'forgot' ? (
            <KeyRound className="w-3.5 h-3.5 text-sky-300" />
          ) : (
            <Lock className="w-3.5 h-3.5 text-sky-300" />
          )}
          {mode === 'forgot' ? 'Self-Service Password Recovery' : 'TalentStack Workspace Access'}
        </span>
        <h1 className="text-2xl font-extrabold text-white">
          {mode === 'signin'
            ? 'Sign In to Your Account'
            : mode === 'signup'
              ? 'Create Your Account'
              : 'Reset Your Password'}
        </h1>
        <p className="text-xs text-slate-200">
          {mode === 'signin'
            ? 'Access your hiring pipeline, candidate workspace, or admin console.'
            : mode === 'signup'
              ? 'Choose your workspace type below to get started.'
              : 'Enter your registered email address and we will send you a secure reset link.'}
        </p>
      </div>

      {mode !== 'forgot' && (
        <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#060b19] border border-blue-400/25">
          <button
            type="button"
            onClick={() => {
              setMode('signin');
              setError('');
              setMessage('');
            }}
            className={`py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
              mode === 'signin' ? 'cobalt-btn' : 'text-slate-200 hover:text-white'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('signup');
              setError('');
              setMessage('');
            }}
            className={`py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
              mode === 'signup' ? 'cobalt-btn' : 'text-slate-200 hover:text-white'
            }`}
          >
            Create Account
          </button>
        </div>
      )}

      {message && (
        <div className="p-3.5 rounded-xl bg-blue-600/25 border border-sky-400/45 text-white text-xs flex items-start gap-2">
          <CheckCircle2 className="w-4 h-4 text-sky-300 shrink-0 mt-0.5" />
          <span>{message}</span>
        </div>
      )}

      {error && (
        <div className="p-3.5 rounded-xl bg-red-500/15 border border-red-400/40 text-red-100 text-xs">
          {error}
        </div>
      )}

      {mode === 'forgot' ? (
        <form onSubmit={handleForgotSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-200 mb-1">
              Registered Email Address
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-sky-300 absolute left-3.5 top-3" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@company.com"
                className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-[#060b19] border border-blue-400/35 text-sm text-white"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="cobalt-btn w-full py-3 rounded-xl font-bold text-xs inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Mail className="w-4 h-4" />}
            Send Password Reset Link
          </button>

          <div className="text-center pt-1">
            <button
              type="button"
              onClick={() => {
                setMode('signin');
                setError('');
                setMessage('');
              }}
              className="text-xs font-bold text-sky-300 hover:underline cursor-pointer"
            >
              &larr; Back to Sign In
            </button>
          </div>
        </form>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'signup' && (
            <>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setAccountRole('employer')}
                  className={`p-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition ${
                    accountRole === 'employer'
                      ? 'bg-blue-600/25 border-sky-400 text-white'
                      : 'bg-[#060b19] border-blue-400/25 text-slate-200'
                  }`}
                >
                  <Briefcase className="w-3.5 h-3.5 text-sky-300" />
                  Employer
                </button>
                <button
                  type="button"
                  onClick={() => setAccountRole('candidate')}
                  className={`p-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition ${
                    accountRole === 'candidate'
                      ? 'bg-blue-600/25 border-sky-400 text-white'
                      : 'bg-[#060b19] border-blue-400/25 text-slate-200'
                  }`}
                >
                  <User className="w-3.5 h-3.5 text-sky-300" />
                  Candidate
                </button>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-200 mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Jordan Taylor"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#060b19] border border-blue-400/35 text-sm text-white"
                />
              </div>
            </>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-200 mb-1">Email Address</label>
            <div className="relative">
              <Mail className="w-4 h-4 text-sky-300 absolute left-3.5 top-3" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@company.com"
                className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-[#060b19] border border-blue-400/35 text-sm text-white"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-xs font-semibold text-slate-200">Password</label>
              {mode === 'signin' && (
                <button
                  type="button"
                  onClick={() => {
                    setMode('forgot');
                    setError('');
                    setMessage('');
                  }}
                  className="text-xs font-bold text-sky-300 hover:underline cursor-pointer"
                >
                  Forgot password?
                </button>
              )}
            </div>
            <input
              type="password"
              required
              minLength={mode === 'signup' ? 8 : 6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#060b19] border border-blue-400/35 text-sm text-white"
            />
          </div>

          {mode === 'signup' && (
            <label className="flex items-start gap-2.5 p-3 rounded-xl bg-[#060b19] border border-blue-400/25 text-[11px] text-slate-200 cursor-pointer leading-relaxed">
              <input
                type="checkbox"
                required
                checked={acceptedTerms}
                onChange={(e) => setAcceptedTerms(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                I confirm that I am at least 18 years old and agree to the TalentStack{' '}
                <Link href="/terms" target="_blank" className="text-sky-300 font-bold hover:underline">
                  Terms of Service
                </Link>{' '}
                (including binding arbitration and liability limitations),{' '}
                <Link href="/privacy" target="_blank" className="text-sky-300 font-bold hover:underline">
                  Privacy Policy
                </Link>
                , and{' '}
                <Link href="/disclaimer" target="_blank" className="text-sky-300 font-bold hover:underline">
                  Hiring &amp; Automated Pre-Screen Disclosures
                </Link>
                .
              </span>
            </label>
          )}

          <button
            type="submit"
            disabled={loading}
            className="cobalt-btn w-full py-3 rounded-xl font-bold text-xs inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowRight className="w-4 h-4" />}
            {mode === 'signin' ? 'Sign In' : 'Create Workspace Account'}
          </button>

          {mode === 'signin' && (
            <p className="text-[11px] text-center text-slate-300 pt-1">
              By signing in, you agree to our{' '}
              <Link href="/terms" className="text-sky-300 hover:underline">
                Terms
              </Link>{' '}
              and{' '}
              <Link href="/privacy" className="text-sky-300 hover:underline">
                Privacy Policy
              </Link>
              .
            </p>
          )}
        </form>
      )}
    </div>
  );
}

export default function LoginPage() {
  return (
    <div className="min-h-[calc(100vh-4rem)] power-room-bg flex items-center justify-center px-6 py-12">
      <Suspense
        fallback={
          <div className="cobalt-card p-10 rounded-2xl flex items-center justify-center">
            <Loader2 className="w-6 h-6 animate-spin text-sky-300" />
          </div>
        }
      >
        <LoginFormInner />
      </Suspense>
    </div>
  );
}
