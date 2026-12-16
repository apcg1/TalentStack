import Link from 'next/link';
import { Shield, Zap } from 'lucide-react';
import { LEGAL_MAILING_LINE } from '@/lib/legal/constants';

export default function Footer() {
  const year = new Date().getFullYear();

  return (
    <footer className="no-print border-t border-blue-400/20 bg-[#050914] text-slate-200 mt-16">
      <div className="max-w-6xl mx-auto px-6 py-10 space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-xl">
            <div className="flex items-center gap-2 font-extrabold text-base text-white">
              <span className="cobalt-btn px-2 py-0.5 rounded-md font-black text-[11px] inline-flex items-center gap-1">
                <Zap className="w-3 h-3 text-sky-200" />
                TS
              </span>
              <span>TalentStack</span>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              TalentStack is an independent software platform connecting employers and job seekers.
              TalentStack is not an employer, staffing agency, or consumer reporting agency under
              the Fair Credit Reporting Act (FCRA), and makes no guarantee of employment, candidate
              selection, or hiring outcomes.
            </p>
          </div>

          <nav
            aria-label="Legal and account navigation"
            className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-semibold"
          >
            <Link href="/terms" className="text-sky-300 hover:text-white hover:underline">
              Terms of Service
            </Link>
            <Link href="/privacy" className="text-sky-300 hover:text-white hover:underline">
              Privacy Policy
            </Link>
            <Link href="/disclaimer" className="text-sky-300 hover:text-white hover:underline">
              Hiring, AI &amp; FCRA Disclaimer
            </Link>
            <Link href="/pricing" className="text-slate-200 hover:text-white hover:underline">
              Pricing &amp; Billing Terms
            </Link>
            <Link
              href="/login?mode=forgot"
              className="text-slate-200 hover:text-white hover:underline"
            >
              Reset Password
            </Link>
          </nav>
        </div>

        <div className="pt-5 border-t border-blue-400/15 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-[11px] text-slate-300">
          <div className="flex items-center gap-1.5">
            <Shield className="w-3.5 h-3.5 text-sky-300 shrink-0" />
            <span>
              Equal Opportunity Platform • Never pay a fee or share sensitive banking/SSN details to
              apply for any job.
            </span>
          </div>
          <div>
            &copy; {year} {LEGAL_MAILING_LINE}. All rights reserved.
          </div>
        </div>
      </div>
    </footer>
  );
}
