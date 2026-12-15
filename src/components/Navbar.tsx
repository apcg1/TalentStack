'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Briefcase,
  Building2,
  CreditCard,
  DollarSign,
  FileText,
  LogOut,
  Sparkles,
  User,
  X,
  Zap,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

export default function Navbar() {
  const pathname = usePathname();
  const router = useRouter();

  const [isSignedIn, setIsSignedIn] = useState(false);
  const [role, setRole] = useState<'employer' | 'candidate' | null>(null);
  const [companySlug, setCompanySlug] = useState<string | null>(null);
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const saved = window.localStorage.getItem('ts-theme');
    const resolved = saved === 'light' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', resolved);
    document.documentElement.setAttribute('data-brand', 'cobalt');
    setTheme(resolved);
  }, []);

  useEffect(() => {
    const supabase = createClient();
    let active = true;

    async function loadUserState(userId: string | null) {
      if (!active) return;
      if (!userId) {
        setIsSignedIn(false);
        setRole(null);
        setCompanySlug(null);
        return;
      }

      setIsSignedIn(true);
      const { data: profile } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', userId)
        .maybeSingle();

      if (!active) return;
      const resolvedRole = profile?.role === 'employer' ? 'employer' : 'candidate';
      setRole(resolvedRole);

      if (resolvedRole === 'employer') {
        const { data: company } = await supabase
          .from('companies')
          .select('slug')
          .eq('owner_id', userId)
          .limit(1)
          .maybeSingle();
        if (active) setCompanySlug(company?.slug ?? null);
      } else {
        setCompanySlug(null);
      }
    }

    supabase.auth.getUser().then(({ data }) => {
      void loadUserState(data.user?.id ?? null);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      void loadUserState(session?.user?.id ?? null);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [pathname]);

  function toggleTheme() {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    document.documentElement.setAttribute('data-theme', next);
    window.localStorage.setItem('ts-theme', next);
  }

  async function handleSignOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    setMobileOpen(false);
    router.refresh();
    router.push('/');
  }

  const dashboardHref = role === 'employer' ? '/dashboard/employer' : '/dashboard/candidate';

  return (
    <header
      id="ts-global-navbar"
      className="no-print border-b border-blue-500/25 bg-[#050811]/90 backdrop-blur-xl sticky top-0 z-50 shadow-[0_4px_30px_rgba(37,99,235,0.18)]"
    >
      <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-4">
        <Link
          href="/"
          onClick={() => setMobileOpen(false)}
          className="flex items-center gap-2.5 font-extrabold text-xl tracking-tight text-white"
        >
          <span className="cobalt-btn px-2.5 py-1 rounded-lg font-black text-xs flex items-center gap-1">
            <Zap className="w-3.5 h-3.5 text-sky-300" />
            TS
          </span>
          <span>TalentStack</span>
        </Link>

        {/* Desktop Links */}
        <nav className="hidden md:flex items-center gap-1 text-sm font-medium">
          <Link
            href="/#jobs"
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg transition ${
              pathname === '/' || pathname.startsWith('/jobs')
                ? 'bg-blue-600/20 text-sky-300 border border-blue-500/30'
                : 'text-slate-300 hover:text-white hover:bg-blue-950/50'
            }`}
          >
            <Briefcase className="w-4 h-4" />
            Jobs
          </Link>

          <Link
            href="/resume-builder"
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg transition ${
              pathname.startsWith('/resume-builder')
                ? 'bg-blue-600/20 text-sky-300 border border-blue-500/30'
                : 'text-slate-300 hover:text-white hover:bg-blue-950/50'
            }`}
          >
            <FileText className="w-4 h-4" />
            AI Resume Writer
          </Link>

          <Link
            href="/pricing"
            className={`inline-flex items-center gap-1 px-3 py-2 rounded-lg transition ${
              pathname.startsWith('/pricing')
                ? 'bg-blue-600/20 text-sky-300 border border-blue-500/30'
                : 'text-slate-300 hover:text-white hover:bg-blue-950/50'
            }`}
          >
            <DollarSign className="w-4 h-4" />
            Pricing
          </Link>

          {isSignedIn && role === 'employer' && companySlug && (
            <Link
              href={`/companies/${companySlug}`}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg transition ${
                pathname.startsWith('/companies/')
                  ? 'bg-blue-600/20 text-sky-300 border border-blue-500/30'
                  : 'text-slate-300 hover:text-white hover:bg-blue-950/50'
              }`}
            >
              <Building2 className="w-4 h-4" />
              Company Hub
            </Link>
          )}
        </nav>

        {/* Desktop Actions */}
        <div className="hidden md:flex items-center gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle color theme"
            className="p-2 rounded-lg bg-slate-900/90 border border-blue-500/25 text-slate-300 hover:text-white transition cursor-pointer"
          >
            {theme === 'dark' ? '☀' : '☾'}
          </button>

          {role !== 'candidate' && (
            <Link
              href="/post-job"
              className="cobalt-btn inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg font-semibold text-xs"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Post a Job
            </Link>
          )}

          {isSignedIn ? (
            <>
              {role !== 'candidate' && (
                <Link
                  href="/settings/billing"
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border transition ${
                    pathname.startsWith('/settings/billing')
                      ? 'bg-blue-600/20 border-sky-400/50 text-sky-300'
                      : 'bg-slate-900/90 border-blue-500/25 hover:border-sky-400/40 text-slate-200'
                  }`}
                >
                  <CreditCard className="w-3.5 h-3.5 text-sky-400" />
                  Billing &amp; Cards
                </Link>
              )}

              <Link
                href={dashboardHref}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border transition ${
                  pathname.startsWith('/dashboard')
                    ? 'bg-blue-600/20 border-sky-400/50 text-sky-300'
                    : 'bg-slate-900/90 border-blue-500/25 hover:border-sky-400/40 text-white'
                }`}
              >
                <User className="w-3.5 h-3.5 text-sky-400" />
                {role === 'employer' ? 'Employer Command' : 'Candidate Portal'}
              </Link>

              <button
                type="button"
                onClick={handleSignOut}
                title="Sign Out"
                className="p-2 rounded-lg bg-slate-900/90 border border-blue-500/25 text-slate-400 hover:text-white transition cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </>
          ) : (
            <Link
              href="/login"
              className="px-4 py-2 rounded-lg bg-slate-900 border border-blue-500/30 hover:border-sky-400/50 text-white font-semibold text-xs transition"
            >
              Sign In
            </Link>
          )}
        </div>

        {/* Mobile Toggle */}
        <div className="flex md:hidden items-center gap-2">
          <button
            type="button"
            onClick={() => setMobileOpen((p) => !p)}
            aria-label="Menu"
            className="p-2 rounded-lg bg-slate-900 border border-blue-500/30 text-slate-200"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : '☰'}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="md:hidden border-t border-blue-500/25 bg-[#050811] px-6 py-4 space-y-2.5">
          <Link href="/#jobs" onClick={() => setMobileOpen(false)} className="block py-2 text-sm text-slate-200">
            Browse Jobs
          </Link>
          <Link href="/resume-builder" onClick={() => setMobileOpen(false)} className="block py-2 text-sm text-slate-200">
            AI Resume Writer
          </Link>
          <Link href="/pricing" onClick={() => setMobileOpen(false)} className="block py-2 text-sm text-sky-300 font-semibold">
            Employer Pricing ($99/mo+)
          </Link>
          {isSignedIn && role !== 'candidate' && (
            <Link href="/settings/billing" onClick={() => setMobileOpen(false)} className="block py-2 text-sm text-slate-200">
              Billing &amp; Saved Cards
            </Link>
          )}
          <div className="pt-2 border-t border-blue-500/20 flex flex-col gap-2">
            {role !== 'candidate' && (
              <Link
                href="/post-job"
                onClick={() => setMobileOpen(false)}
                className="cobalt-btn w-full py-2.5 rounded-xl text-center font-semibold text-xs"
              >
                Post a Job
              </Link>
            )}
            {isSignedIn ? (
              <>
                <Link
                  href={dashboardHref}
                  onClick={() => setMobileOpen(false)}
                  className="w-full py-2.5 rounded-xl bg-slate-900 border border-blue-500/30 text-center text-white font-semibold text-xs"
                >
                  {role === 'employer' ? 'Employer Command Center' : 'Candidate Portal'}
                </Link>
                <button type="button" onClick={handleSignOut} className="py-2 text-xs text-slate-400">
                  Sign Out
                </button>
              </>
            ) : (
              <Link
                href="/login"
                onClick={() => setMobileOpen(false)}
                className="w-full py-2.5 rounded-xl bg-slate-900 border border-blue-500/30 text-center text-white font-semibold text-xs"
              >
                Sign In
              </Link>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
