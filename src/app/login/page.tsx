'use client';

import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowRight, Briefcase, CheckCircle2, Loader2, Lock, Mail, User } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

function LoginFormInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = searchParams.get('next') || '';

  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [accountRole, setAccountRole] = useState<'candidate' | 'employer'>('employer');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setMessage('');
    setLoading(true);

    try {
      const supabase = createClient();

      if (mode === 'signup') {
        const { data, error: signUpErr } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: {
              full_name: fullName.trim(),
              role: accountRole,
            },
          },
        });

        if (signUpErr) throw new Error(signUpErr.message);

        if (data.user) {
          await supabase.from('profiles').upsert(
            {
              id: data.user.id,
              role: accountRole,
            },
            { onConflict: 'id' }
          );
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
          <Lock className="w-3.5 h-3.5 text-sky-300" />
          TalentStack Workspace Access
        </span>
        <h1 className="text-2xl font-extrabold text-white">
          {mode === 'signin' ? 'Sign In to Your Account' : 'Create Your Account'}
        </h1>
        <p className="text-xs text-slate-200">
          {mode === 'signin'
            ? 'Access your hiring pipeline, candidate workspace, or admin console.'
            : 'Choose your workspace type below to get started.'}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#060b19] border border-blue-400/25">
        <button
          type="button"
          onClick={() => {
            setMode('signin');
            setError('');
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
          }}
          className={`py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
            mode === 'signup' ? 'cobalt-btn' : 'text-slate-200 hover:text-white'
          }`}
        >
          Create Account
        </button>
      </div>

      {message && (
        <div className="p-3.5 rounded-xl bg-blue-600/25 border border-sky-400/45 text-white text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-sky-300 shrink-0" />
          <span>{message}</span>
        </div>
      )}

      {error && (
        <div className="p-3.5 rounded-xl bg-red-500/15 border border-red-400/40 text-red-100 text-xs">
          {error}
        </div>
      )}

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
          <label className="block text-xs font-semibold text-slate-200 mb-1">Password</label>
          <input
            type="password"
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#060b19] border border-blue-400/35 text-sm text-white"
          />
        </div>

        <button
          type="submit"
          disabled={loading}
          className="cobalt-btn w-full py-3 rounded-xl font-bold text-xs inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowRight className="w-4 h-4" />}
          {mode === 'signin' ? 'Sign In' : 'Create Workspace Account'}
        </button>
      </form>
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
