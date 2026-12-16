'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowRight, CheckCircle2, KeyRound, Loader2 } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

export default function ResetPasswordPage() {
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) setReady(true);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY' || Boolean(session)) {
        setReady(true);
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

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

  return (
    <div className="min-h-[calc(100vh-4rem)] power-room-bg flex items-center justify-center px-6 py-12 text-slate-100">
      <div className="cobalt-card-featured max-w-md w-full rounded-2xl p-8 space-y-6">
        <div className="text-center space-y-2">
          <span className="cobalt-pill inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold">
            <KeyRound className="w-3.5 h-3.5 text-sky-300" />
            Account Recovery
          </span>
          <h1 className="text-2xl font-extrabold text-white">Set Your New Password</h1>
          <p className="text-xs text-slate-200">
            Choose a strong password (8+ characters) to secure your TalentStack account.
          </p>
        </div>

        {done ? (
          <div className="p-4 rounded-xl bg-blue-600/25 border border-sky-400/45 text-white text-xs flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-sky-300 shrink-0" />
            <span>Password updated! Redirecting you to sign in...</span>
          </div>
        ) : !ready ? (
          <div className="space-y-4 text-center">
            <p className="text-xs text-slate-200">
              Open this page directly from your password recovery link, or sign in below.
            </p>
            <Link
              href="/login"
              className="cobalt-btn w-full py-3 rounded-xl font-bold text-xs inline-flex items-center justify-center gap-2"
            >
              Return to Sign In
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        ) : (
          <form onSubmit={handleUpdatePassword} className="space-y-4">
            {error && (
              <div className="p-3.5 rounded-xl bg-red-500/15 border border-red-400/40 text-red-100 text-xs">
                {error}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-200 mb-1">
                New Password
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
        )}
      </div>
    </div>
  );
}
