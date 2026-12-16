import type { Metadata } from 'next';
import Link from 'next/link';
import { AlertTriangle, CheckCircle2, Scale, ShieldAlert } from 'lucide-react';
import {
  LEGAL_CONTACT_EMAIL,
  LEGAL_EFFECTIVE_DATE,
  LEGAL_OPERATOR_NAME,
} from '@/lib/legal/constants';

export const metadata: Metadata = {
  title: 'Hiring, Automated Pre-Screen & FCRA Disclaimer — TalentStack',
  description:
    'Important legal disclosures regarding TalentStack intermediary status, non-FCRA scoring, Equal Opportunity & ADA accommodations, and candidate safety.',
};

export default function LegalDisclaimerPage() {
  return (
    <div className="min-h-screen power-room-bg text-slate-100">
      <main className="max-w-4xl mx-auto px-6 py-12 space-y-8">
        <header className="cobalt-card-featured p-8 rounded-3xl space-y-3">
          <div className="cobalt-pill inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold">
            <ShieldAlert className="w-3.5 h-3.5 text-sky-300" />
            Platform Legal Disclosures • Effective {LEGAL_EFFECTIVE_DATE}
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-white">
            Hiring, Automated Pre-Screen &amp; FCRA Disclaimer
          </h1>
          <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
            Summary of key operational and statutory disclosures for Candidates and Employers using{' '}
            {LEGAL_OPERATOR_NAME}.
          </p>
        </header>

        <div className="grid gap-5">
          <section className="cobalt-card p-6 rounded-2xl space-y-2">
            <h2 className="text-base font-extrabold text-white flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-sky-300 shrink-0" />
              1. Independent Technology Platform — Not the Hiring Employer
            </h2>
            <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
              {LEGAL_OPERATOR_NAME} provides software tools for posting jobs, formatting resumes,
              and organizing pre-screen responses. We do not employ, supervise, or hire applicants
              for listed roles, do not guarantee interviews or job offers, and do not independently
              audit the physical premises or financial standing of third-party Employers. All hiring
              decisions rest solely with each respective Employer.
            </p>
          </section>

          <section className="cobalt-card p-6 rounded-2xl space-y-2">
            <h2 className="text-base font-extrabold text-white flex items-center gap-2">
              <Scale className="w-5 h-5 text-sky-300 shrink-0" />
              2. Non-FCRA Notice — Not a Background Check or Consumer Report
            </h2>
            <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
              {LEGAL_OPERATOR_NAME} is <strong>not</strong> a Consumer Reporting Agency under the
              Fair Credit Reporting Act (15 U.S.C. &sect; 1681 et seq.). Alignment percentages,
              readiness checks, and application summaries reflect only job-related materials
              submitted for a specific opening—never credit history, criminal background checks, or
              consumer reports.
            </p>
          </section>

          <section className="cobalt-card p-6 rounded-2xl space-y-2">
            <h2 className="text-base font-extrabold text-white flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-sky-300 shrink-0" />
              3. Automated Pre-Screen Disclosure, Human Review &amp; ADA Accommodations
            </h2>
            <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
              Employers may utilize automated resume alignment summaries and customizable role
              pre-screens on {LEGAL_OPERATOR_NAME} to help evaluate job-related qualifications.
              Automated outputs are assistive decision-support indicators designed to be reviewed by
              human hiring managers. If you have a disability or medical condition and require an
              alternative testing format or reasonable accommodation under the ADA or state law,
              indicate your request in any written response field or contact the Employer (or{' '}
              <a href={`mailto:${LEGAL_CONTACT_EMAIL}`} className="text-sky-300 hover:underline">
                {LEGAL_CONTACT_EMAIL}
              </a>
              ) so human accommodation review can be arranged.
            </p>
          </section>

          <section className="cobalt-card p-6 rounded-2xl space-y-2">
            <h2 className="text-base font-extrabold text-white flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-sky-300 shrink-0" />
              4. No Legal Advice on Wage, Pay-Transparency, or Employment Compliance
            </h2>
            <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
              Software prompts regarding salary ranges, benefit summaries, or structured interview
              questions are provided strictly for convenience and do not constitute legal advice or
              create an attorney-client relationship. Employers should consult qualified employment
              counsel regarding compliance with federal, state, and local labor and automated-hiring
              statutes.
            </p>
          </section>

          <section className="cobalt-card p-6 rounded-2xl space-y-2 border-amber-400/35">
            <h2 className="text-base font-extrabold text-white flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-amber-300 shrink-0" />
              5. Candidate Anti-Scam &amp; External Link Advisory
            </h2>
            <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
              Legitimate employers never charge application fees, ask you to cash checks, buy gift
              cards, purchase starter equipment upfront, or provide Social Security numbers or bank
              passwords during an initial online application. External partner listings link to
              third-party career sites governed by their own terms and privacy policies. Report any
              suspicious job listing immediately to{' '}
              <a href={`mailto:${LEGAL_CONTACT_EMAIL}`} className="text-sky-300 hover:underline">
                {LEGAL_CONTACT_EMAIL}
              </a>
              .
            </p>
          </section>
        </div>

        <div className="flex flex-wrap gap-4 text-xs font-bold">
          <Link href="/terms" className="cobalt-btn px-4 py-2.5 rounded-xl">
            Read Full Terms of Service
          </Link>
          <Link
            href="/privacy"
            className="px-4 py-2.5 rounded-xl bg-[#0c142c] border border-blue-400/35 text-white"
          >
            Read Privacy Policy
          </Link>
        </div>
      </main>
    </div>
  );
}
