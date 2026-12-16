import type { Metadata } from 'next';
import Link from 'next/link';
import { Lock, Scale, ShieldCheck } from 'lucide-react';
import {
  LEGAL_CONTACT_EMAIL,
  LEGAL_EFFECTIVE_DATE,
  LEGAL_MAILING_LINE,
  LEGAL_OPERATOR_NAME,
  TERMS_VERSION,
} from '@/lib/legal/constants';

export const metadata: Metadata = {
  title: 'Privacy Policy & Data Rights — TalentStack',
  description:
    'How TalentStack collects, protects, and processes candidate and employer data, SMS opt-in privacy guarantees, and NJDPA / CCPA state privacy rights.',
};

export default function PrivacyPolicyPage() {
  return (
    <div className="min-h-screen power-room-bg text-slate-100">
      <main className="max-w-4xl mx-auto px-6 py-12 space-y-8">
        <header className="cobalt-card-featured p-8 rounded-3xl space-y-3">
          <div className="cobalt-pill inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold">
            <Lock className="w-3.5 h-3.5 text-sky-300" />
            Version {TERMS_VERSION} • Effective {LEGAL_EFFECTIVE_DATE}
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-white">
            Privacy Policy &amp; Data Rights Notice
          </h1>
          <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
            This Privacy Policy explains how {LEGAL_OPERATOR_NAME} collects, uses, safeguards, and
            discloses information when Candidates, Employers, and Visitors use our Platform, as well
            as your privacy rights under applicable U.S. state laws including the New Jersey Data
            Privacy Act (NJDPA) and the California Consumer Privacy Act (CCPA/CPRA).
          </p>
        </header>

        <div className="cobalt-card p-7 sm:p-9 rounded-3xl space-y-8 text-xs sm:text-sm text-slate-200 leading-relaxed">
          <section className="space-y-2.5">
            <h2 className="text-lg font-extrabold text-white">
              1. Information We Collect
            </h2>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>
                <strong>Account &amp; Identity Data:</strong> Full name, email address, hashed
                authentication credentials, workspace role (Candidate or Employer), company name,
                and optional phone number.
              </li>
              <li>
                <strong>Candidate Application, Resume &amp; Pre-Screen Data:</strong> Work history,
                skills, credentials, resume drafts created in the Candidate Workspace, responses to
                employer role pre-screens, and basic session-integrity timing metrics (such as
                completion duration and paste indicators) shared with the hiring Employer to help
                prevent automated bot submissions.
              </li>
              <li>
                <strong>Employer Hiring &amp; Storefront Data:</strong> Job postings, pay ranges,
                company logos/banners, candidate stage updates, structured interview scorecards, and
                private candidate notes entered by the Employer.
              </li>
              <li>
                <strong>Publicly Available Professional Signals:</strong> Public career or portfolio
                information made openly accessible on the web to help match relevant open roles with
                prospective candidates, subject at all times to instant one-click opt-out
                suppression.
              </li>
              <li>
                <strong>Tokenized Billing Metadata (Zero Raw Card Storage):</strong> Employer
                subscriptions and saved cards are processed directly by Square, Inc.{' '}
                <strong>
                  {LEGAL_OPERATOR_NAME} never receives or stores full credit card numbers (PANs) or
                  CVV security codes
                </strong>
                ; we store only Square customer/card tokens, card brand, last 4 digits, expiration
                month/year, and billing ZIP code.
              </li>
              <li>
                <strong>Essential Session Cookies &amp; Security Logs:</strong> Strictly necessary
                authentication cookies, IP addresses, and request timestamps used to maintain
                logged-in sessions, prevent fraud, and secure API endpoints.
              </li>
            </ul>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-lg font-extrabold text-white">
              2. How We Use Information
            </h2>
            <p>We process personal information strictly to:</p>
            <ul className="list-disc pl-5 space-y-1">
              <li>
                Deliver applications, pre-screen results, and talent-network submissions directly to
                the specific Employer(s) to whom a Candidate applies or connects;
              </li>
              <li>
                Generate assistive resume drafts, role-alignment summaries, and structured interview
                guides requested by users;
              </li>
              <li>
                Process 30-day Employer subscriptions, receipts, and renewal notices via Square;
              </li>
              <li>
                Send password recovery links, application updates, shortlist alerts, and opt-in role
                invitations; and
              </li>
              <li>
                Enforce platform security, honor global opt-out suppressions, and comply with legal
                obligations.
              </li>
            </ul>
          </section>

          <section id="sms-privacy" className="space-y-2.5 scroll-mt-20">
            <h2 className="text-lg font-extrabold text-white">
              3. Mobile &amp; SMS Opt-In Privacy Guarantee (Zero Third-Party Marketing Sharing)
            </h2>
            <div className="p-4 rounded-2xl bg-[#060b19] border border-sky-300/40 text-slate-100 font-semibold">
              No mobile information will be shared with third parties or affiliates for marketing or
              promotional purposes. Text messaging originator opt-in data and consent will not be
              shared with any third parties, except for aggregators and providers of the Text
              Message services necessary to deliver messages you explicitly requested.
            </div>
            <p>
              You may revoke SMS consent at any time by replying <strong>STOP</strong> to any text
              message, which immediately records your phone number in our permanent suppression list.
            </p>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-lg font-extrabold text-white">
              4. How Information Is Shared &amp; Infrastructure Subprocessors
            </h2>
            <p>
              <strong>We do NOT sell your personal information to data brokers or third parties.</strong>{' '}
              We disclose personal information only in the following operational contexts:
            </p>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>
                <strong>Between Candidates and Employers:</strong> When you apply to an Employer&apos;s
                direct job listing or join an Employer&apos;s Talent Network on the Platform, your
                submitted profile, resume summary, contact details, and pre-screen results are made
                available to that Employer, whose own internal handling of applicant records is
                governed by that Employer&apos;s privacy practices and applicable employment laws.
              </li>
              <li>
                <strong>Core Cloud &amp; Payment Subprocessors:</strong> Supabase (encrypted
                PostgreSQL database, authentication, and media storage), Cloudflare (edge compute,
                WAF security, and Workers AI inference), Square (PCI-DSS Level 1 payment vaulting
                and checkout), Resend (transactional email delivery), and Twilio (opt-in SMS
                delivery, when enabled).
              </li>
              <li>
                <strong>Legal Compliance &amp; Safety:</strong> When required by valid subpoena,
                court order, or applicable law, or to protect the security, rights, and property of
                our users and Platform.
              </li>
            </ul>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-lg font-extrabold text-white">
              5. Your Privacy Rights (New Jersey Data Privacy Act, CCPA &amp; U.S. State Laws)
            </h2>
            <p>
              Depending on your state of residence (including New Jersey under the NJDPA, California
              under the CCPA/CPRA, Virginia, Colorado, Connecticut, Texas, and other states), you
              have the right to:
            </p>
            <ul className="list-disc pl-5 space-y-1">
              <li>
                <strong>Access &amp; Portability:</strong> Confirm whether we process your personal
                data and request a portable copy of the personal data you provided;
              </li>
              <li>
                <strong>Correction:</strong> Request correction of inaccurate personal information;
              </li>
              <li>
                <strong>Deletion &amp; Global Suppression:</strong> Request deletion of your account
                and personal data, or permanent opt-out suppression from role invitations; and
              </li>
              <li>
                <strong>Opt-Out of Sale / Targeted Advertising / Profiling:</strong>{' '}
                {LEGAL_OPERATOR_NAME} does not sell personal data or serve third-party behavioral
                ad-network retargeting. Candidates may also request human review of any automated
                pre-screen accommodation directly with the hiring Employer.
              </li>
            </ul>
            <p>
              To exercise any privacy right—or to appeal a privacy request decision—email{' '}
              <a href={`mailto:${LEGAL_CONTACT_EMAIL}`} className="text-sky-300 hover:underline">
                {LEGAL_CONTACT_EMAIL}
              </a>{' '}
              with the subject line <strong>&ldquo;Privacy Rights Request&rdquo;</strong> from your
              registered email address. We verify and respond to authenticated requests within the
              timeframes required by applicable law (typically within 45 days) without
              discriminating against you for exercising your rights.
            </p>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-lg font-extrabold text-white">
              6. Data Security, Retention &amp; Age Restriction
            </h2>
            <p>
              We protect data in transit via TLS/HTTPS encryption, enforce cryptographic HMAC tokens
              on pre-screen sessions and webhooks, and restrict administrative database access using
              role-based controls. Account and application records are retained while your account
              remains active or as reasonably necessary for legitimate hiring workflows, dispute
              resolution, and tax/accounting compliance, unless earlier deletion is requested. The
              Platform is intended strictly for individuals aged 18 and older; we do not knowingly
              collect personal information from anyone under 18.
            </p>
          </section>

          <section className="space-y-2 pt-4 border-t border-blue-400/20">
            <h2 className="text-base font-extrabold text-white">7. Contact Us</h2>
            <p className="text-xs text-slate-300">
              {LEGAL_MAILING_LINE} • Privacy &amp; Data Protection Contact:{' '}
              <a href={`mailto:${LEGAL_CONTACT_EMAIL}`} className="text-sky-300 hover:underline">
                {LEGAL_CONTACT_EMAIL}
              </a>
            </p>
            <div className="flex flex-wrap gap-4 pt-2 text-xs font-bold">
              <Link href="/terms" className="text-sky-300 hover:underline inline-flex items-center gap-1">
                <Scale className="w-3.5 h-3.5" />
                View Terms of Service
              </Link>
              <Link href="/disclaimer" className="text-sky-300 hover:underline inline-flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5" />
                View Hiring, AI &amp; FCRA Disclaimer
              </Link>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
