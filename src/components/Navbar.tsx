'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Briefcase,
  Building2,
  CreditCard,
  DollarSign,
  LogOut,
  ShieldCheck,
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
  const [isAdmin, setIsAdmin] = useState(false);
  const [role, setRole] = useState<'admin' | 'employer' | 'candidate' | null>(null);
  const [companySlug, setCompanySlug] = useState<string | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', 'dark');
    document.documentElement.setAttribute('data-brand', 'cobalt');
    try {
      window.localStorage.removeItem('ts-theme');
    } catch {
      // ignore storage restrictions
    }
  }, []);

  useEffect(() => {
    const supabase = createClient();
    let active = true;

    async function loadUserState(userId: string | null) {
      if (!active) return;
      if (!userId) {
        setIsSignedIn(false);
        setIsAdmin(false);
        setRole(null);
        setCompanySlug(null);
        return;
      }

      setIsSignedIn(true);

      let resolvedRole: 'admin' | 'employer' | 'candidate' = 'candidate';
      let adminFlag = false;

      try {
        const meRes = await fetch('/api/admin/me', { cache: 'no-store' });
        if (meRes.ok) {
          const meData = (await meRes.json()) as {
            authenticated?: boolean;
            isAdmin?: boolean;
            role?: 'admin' | 'employer' | 'candidate' | null;
          };
          if (meData.authenticated && meData.role) {
            resolvedRole = meData.role;
            adminFlag = Boolean(meData.isAdmin);
          }
        }
      } catch {
        const { data: profile } = await supabase
          .from('profiles')
          .select('role')
          .eq('id', userId)
          .maybeSingle();
        if (profile?.role === 'admin') {
          resolvedRole = 'admin';
          adminFlag = true;
        } else if (profile?.role === 'employer') {
          resolvedRole = 'employer';
        }
      }

      if (!active) return;
      setIsAdmin(adminFlag);
      setRole(resolvedRole);

      if (resolvedRole === 'employer' || adminFlag) {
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

  async function handleSignOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    setMobileOpen(false);
    router.refresh();
    router.push('/');
  }

  const workspaceHref =
    role === 'employer' || isAdmin ? '/dashboard/employer' : '/dashboard/candidate';

  return (
    <header
      id="ts-global-navbar"
      className="no-print border-b border-blue-400/25 bg-[#060b19]/95 backdrop-blur-xl sticky top-0 z-50"
    >
      <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-4">
        <Link
          href="/"
          onClick={() => setMobileOpen(false)}
          className="flex items-center gap-2.5 font-extrabold text-xl tracking-tight text-white"
        >
          <span className="cobalt-btn px-2.5 py-1 rounded-lg font-black text-xs flex items-center gap-1">
            <Zap className="w-3.5 h-3.5 text-sky-200" />
            TS
          </span>
          <span>TalentStack</span>
        </Link>

        {/* Desktop Links */}
        <nav className="hidden md:flex items-center gap-1.5 text-sm font-semibold">
          <Link
            href="/#jobs"
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg transition ${
              pathname === '/' || pathname.startsWith('/jobs')
                ? 'bg-blue-600/25 text-white border border-blue-400/40'
                : 'text-slate-200 hover:text-white hover:bg-blue-950/60'
            }`}
          >
            <Briefcase className="w-4 h-4 text-sky-300" />
            Jobs
          </Link>

          <Link
            href="/pricing"
            className={`inline-flex items-center gap-1 px-3.5 py-2 rounded-lg transition ${
              pathname.startsWith('/pricing')
                ? 'bg-blue-600/25 text-white border border-blue-400/40'
                : 'text-slate-200 hover:text-white hover:bg-blue-950/60'
            }`}
          >
            <DollarSign className="w-4 h-4 text-sky-300" />
            Pricing
          </Link>

          {isSignedIn && (role === 'employer' || isAdmin) && companySlug && (
            <Link
              href={`/companies/${companySlug}`}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg transition ${
                pathname.startsWith('/companies/')
                  ? 'bg-blue-600/25 text-white border border-blue-400/40'
                  : 'text-slate-200 hover:text-white hover:bg-blue-950/60'
              }`}
            >
              <Building2 className="w-4 h-4 text-sky-300" />
              Company Profile
            </Link>
          )}
        </nav>

        {/* Desktop Actions */}
        <div className="hidden md:flex items-center gap-2.5">
          {isSignedIn && isAdmin && (
            <Link
              href="/admin"
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-extrabold border transition ${
                pathname.startsWith('/admin')
                  ? 'bg-blue-600/35 border-sky-300 text-white'
                  : 'bg-[#111c3d] border-sky-300/50 hover:border-sky-300 text-sky-100'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5 text-sky-300" />
              Admin Console
            </Link>
          )}

          {role !== 'candidate' && (
            <Link
              href="/post-job"
              className="cobalt-btn inline-flex items-center gap-1.5 px-4 py-2 rounded-lg font-bold text-xs"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Post a Job
            </Link>
          )}

          {isSignedIn ? (
            <>
              {(role === 'employer' || isAdmin) && (
                <Link
                  href="/settings/billing"
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold border transition ${
                    pathname.startsWith('/settings/billing')
                      ? 'bg-blue-600/25 border-sky-400/60 text-white'
                      : 'bg-[#0c142c] border-blue-400/30 hover:border-sky-400/50 text-slate-100'
                  }`}
                >
                  <CreditCard className="w-3.5 h-3.5 text-sky-300" />
                  Billing &amp; Cards
                </Link>
              )}

              <Link
                href={workspaceHref}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold border transition ${
                  pathname.startsWith('/dashboard')
                    ? 'bg-blue-600/25 border-sky-400/60 text-white'
                    : 'bg-[#0c142c] border-blue-400/30 hover:border-sky-400/50 text-white'
                }`}
              >
                <User className="w-3.5 h-3.5 text-sky-300" />
                {role === 'employer' || isAdmin ? 'Employer Workspace' : 'Candidate Workspace'}
              </Link>

              <button
                type="button"
                onClick={handleSignOut}
                title="Sign Out"
                className="p-2 rounded-lg bg-[#0c142c] border border-blue-400/30 text-slate-200 hover:text-white transition cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </>
          ) : (
            <Link
              href="/login"
              className="px-4 py-2 rounded-lg bg-[#0c142c] border border-blue-400/35 hover:border-sky-300 text-white font-bold text-xs transition"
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
            className="p-2 rounded-lg bg-[#0c142c] border border-blue-400/35 text-white"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : '☰'}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="md:hidden border-t border-blue-400/25 bg-[#060b19] px-6 py-4 space-y-2.5">
          <Link
            href="/#jobs"
            onClick={() => setMobileOpen(false)}
            className="block py-2 text-sm font-semibold text-slate-100"
          >
            Browse Jobs
          </Link>
          <Link
            href="/pricing"
            onClick={() => setMobileOpen(false)}
            className="block py-2 text-sm font-semibold text-sky-300"
          >
            Pricing
          </Link>
          {isSignedIn && isAdmin && (
            <Link
              href="/admin"
              onClick={() => setMobileOpen(false)}
              className="block py-2 text-sm font-extrabold text-sky-200"
            >
              Admin Console
            </Link>
          )}
          {isSignedIn && (role === 'employer' || isAdmin) && (
            <Link
              href="/settings/billing"
              onClick={() => setMobileOpen(false)}
              className="block py-2 text-sm font-semibold text-slate-100"
            >
              Billing &amp; Saved Cards
            </Link>
          )}
          <div className="pt-2 border-t border-blue-400/20 flex flex-col gap-2">
            {role !== 'candidate' && (
              <Link
                href="/post-job"
                onClick={() => setMobileOpen(false)}
                className="cobalt-btn w-full py-2.5 rounded-xl text-center font-bold text-xs"
              >
                Post a Job
              </Link>
            )}
            {isSignedIn ? (
              <>
                <Link
                  href={workspaceHref}
                  onClick={() => setMobileOpen(false)}
                  className="w-full py-2.5 rounded-xl bg-[#0c142c] border border-blue-400/35 text-center text-white font-bold text-xs"
                >
                  {role === 'employer' || isAdmin ? 'Employer Workspace' : 'Candidate Workspace'}
                </Link>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="py-2 text-xs font-semibold text-slate-300"
                >
                  Sign Out
                </button>
              </>
            ) : (
              <Link
                href="/login"
                onClick={() => setMobileOpen(false)}
                className="w-full py-2.5 rounded-xl bg-[#0c142c] border border-blue-400/35 text-center text-white font-bold text-xs"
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
