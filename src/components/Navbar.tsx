'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Briefcase,
  Building2,
  DollarSign,
  FileText,
  LogOut,
  Sparkles,
  User,
  X,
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
    const currentAttr = document.documentElement.getAttribute('data-theme');
    const saved = window.localStorage.getItem('ts-theme');
    const resolved =
      saved === 'light' || saved === 'dark'
        ? saved
        : currentAttr === 'light'
          ? 'light'
          : 'dark';

    document.documentElement.setAttribute('data-theme', resolved);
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

        if (active) {
          setCompanySlug(company?.slug ?? null);
        }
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

  const dashboardHref =
    role === 'employer' ? '/dashboard/employer' : '/dashboard/candidate';

  const isJobsActive = pathname === '/' || pathname.startsWith('/jobs');
  const isResumeActive = pathname.startsWith('/resume-builder');
  const isPricingActive = pathname.startsWith('/pricing');
  const isBillingActive = pathname.startsWith('/settings/billing');
  const isDashboardActive = pathname.startsWith('/dashboard');

  return (
    <header
      id="ts-global-navbar"
      className="no-print border-b border-slate-800/80 bg-slate-950/85 backdrop-blur-md sticky top-0 z-50"
    >
      <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-4">
        <Link
          href="/"
          onClick={() => setMobileOpen(false)}
          className="flex items-center gap-2.5 font-extrabold text-xl tracking-tight text-white"
        >
          <span className="bg-emerald-500 text-slate-950 px-2.5 py-0.5 rounded-lg font-black text-sm shadow-sm">
            TS
          </span>
          <span>TalentStack</span>
        </Link>

        {/* Desktop Links */}
        <nav className="hidden md:flex items-center gap-1 text-sm font-medium">
          <Link
            href="/#jobs"
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg transition ${
              isJobsActive
                ? 'bg-slate-900 text-emerald-400'
                : 'text-slate-300 hover:text-white hover:bg-slate-900/60'
            }`}
          >
            <Briefcase className="w-4 h-4" />
            Jobs
          </Link>

          <Link
            href="/resume-builder"
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg transition ${
              isResumeActive
                ? 'bg-slate-900 text-emerald-400'
                : 'text-slate-300 hover:text-white hover:bg-slate-900/60'
            }`}
          >
            <FileText className="w-4 h-4" />
            AI Resume Writer
          </Link>

          <Link
            href="/pricing"
            className={`inline-flex items-center gap-1 px-3 py-2 rounded-lg transition ${
              isPricingActive
                ? 'bg-slate-900 text-emerald-400'
                : 'text-slate-300 hover:text-white hover:bg-slate-900/60'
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
                  ? 'bg-slate-900 text-emerald-400'
                  : 'text-slate-300 hover:text-white hover:bg-slate-900/60'
              }`}
            >
              <Building2 className="w-4 h-4" />
              Company
            </Link>
          )}
        </nav>

        {/* Desktop Actions */}
        <div className="hidden md:flex items-center gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle color theme"
            title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            className="p-2 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 hover:text-white hover:border-slate-700 transition cursor-pointer"
          >
            {theme === 'dark' ? (
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-4 h-4">
                <circle cx="12" cy="12" r="4" />
                <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-4 h-4">
                <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
              </svg>
            )}
          </button>

          {role !== 'candidate' && (
            <Link
              href="/post-job"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs transition"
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
                    isBillingActive
                      ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                      : 'bg-slate-900 border-slate-800 hover:border-slate-700 text-slate-200'
                  }`}
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-3.5 h-3.5">
                    <rect x="2" y="5" width="20" height="14" rx="2" />
                    <path d="M2 10h20" />
                  </svg>
                  Billing &amp; Cards
                </Link>
              )}

              <Link
                href={dashboardHref}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border transition ${
                  isDashboardActive
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                    : 'bg-slate-900 border-slate-800 hover:border-slate-700 text-white'
                }`}
              >
                <User className="w-3.5 h-3.5" />
                {role === 'employer' ? 'Employer Portal' : 'Candidate Portal'}
              </Link>

              <button
                type="button"
                onClick={handleSignOut}
                title="Sign Out"
                className="p-2 rounded-lg bg-slate-900 border border-slate-800 text-slate-400 hover:text-white hover:border-slate-700 transition cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </>
          ) : (
            <Link
              href="/login"
              className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-semibold text-xs transition"
            >
              Sign In
            </Link>
          )}
        </div>

        {/* Mobile Controls */}
        <div className="flex md:hidden items-center gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle color theme"
            className="p-2 rounded-lg bg-slate-900 border border-slate-800 text-slate-300"
          >
            {theme === 'dark' ? (
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-4 h-4">
                <circle cx="12" cy="12" r="4" />
                <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-4 h-4">
                <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
              </svg>
            )}
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label="Toggle navigation menu"
            className="p-2 rounded-lg bg-slate-900 border border-slate-800 text-slate-200"
          >
            {mobileOpen ? (
              <X className="w-5 h-5" />
            ) : (
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-5 h-5">
                <path d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            )}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="md:hidden border-t border-slate-800 bg-slate-950 px-6 py-4 space-y-2">
          <Link
            href="/#jobs"
            onClick={() => setMobileOpen(false)}
            className="flex items-center gap-2 py-2 text-sm text-slate-200"
          >
            <Briefcase className="w-4 h-4 text-emerald-400" />
            Browse Jobs
          </Link>
          <Link
            href="/resume-builder"
            onClick={() => setMobileOpen(false)}
            className="flex items-center gap-2 py-2 text-sm text-slate-200"
          >
            <FileText className="w-4 h-4 text-emerald-400" />
            AI Resume Writer
          </Link>
          <Link
            href="/pricing"
            onClick={() => setMobileOpen(false)}
            className="flex items-center gap-2 py-2 text-sm text-slate-200"
          >
            <DollarSign className="w-4 h-4 text-emerald-400" />
            Employer Pricing
          </Link>
          {isSignedIn && role !== 'candidate' && (
            <Link
              href="/settings/billing"
              onClick={() => setMobileOpen(false)}
              className="flex items-center gap-2 py-2 text-sm text-slate-200"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-4 h-4 text-emerald-400">
                <rect x="2" y="5" width="20" height="14" rx="2" />
                <path d="M2 10h20" />
              </svg>
              Billing &amp; Saved Cards
            </Link>
          )}
          {isSignedIn && role === 'employer' && companySlug && (
            <Link
              href={`/companies/${companySlug}`}
              onClick={() => setMobileOpen(false)}
              className="flex items-center gap-2 py-2 text-sm text-slate-200"
            >
              <Building2 className="w-4 h-4 text-emerald-400" />
              Company Page
            </Link>
          )}
          <div className="pt-2 border-t border-slate-800 flex flex-col gap-2">
            {role !== 'candidate' && (
              <Link
                href="/post-job"
                onClick={() => setMobileOpen(false)}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-semibold text-xs"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Post a Job
              </Link>
            )}
            {isSignedIn ? (
              <>
                <Link
                  href={dashboardHref}
                  onClick={() => setMobileOpen(false)}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-slate-900 border border-slate-800 text-white font-semibold text-xs"
                >
                  <User className="w-3.5 h-3.5" />
                  {role === 'employer' ? 'Employer Portal' : 'Candidate Portal'}
                </Link>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-xl text-slate-400 text-xs"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sign Out
                </button>
              </>
            ) : (
              <Link
                href="/login"
                onClick={() => setMobileOpen(false)}
                className="w-full inline-flex items-center justify-center py-2.5 rounded-xl bg-slate-800 text-white font-semibold text-xs"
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
