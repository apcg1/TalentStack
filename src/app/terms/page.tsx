import type { Metadata } from 'next';
import Link from 'next/link';
import { FileCheck2, Scale, ShieldAlert } from 'lucide-react';
import {
  LEGAL_CONTACT_EMAIL,
  LEGAL_EFFECTIVE_DATE,
  LEGAL_JURISDICTION_STATE,
  LEGAL_MAILING_LINE,
  LEGAL_OPERATOR_NAME,
  LEGAL_VENUE_COUNTY,
  TERMS_VERSION,
} from '@/lib/legal/constants';

export const metadata: Metadata = {
  title: 'Terms of Service & Platform Agreement — TalentStack',
  description:
    'Terms of Service, Employer & Candidate Agreement, FCRA & Automated Screening Disclaimers, Auto-Renewal Billing Terms, and Binding Arbitration Agreement.',
};

export default function TermsOfServicePage() {
  return (
    <div className="min-h-screen power-room-bg text-slate-100">
      <main className="max-w-4xl mx-auto px-6 py-12 space-y-8">
        <header className="cobalt-card-featured p-8 rounded-3xl space-y-3">
          <div className="cobalt-pill inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold">
            <Scale className="w-3.5 h-3.5 text-sky-300" />
            Version {TERMS_VERSION} • Effective {LEGAL_EFFECTIVE_DATE}
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-white">
            Terms of Service &amp; Platform Agreement
          </h1>
          <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
            PLEASE READ THESE TERMS CAREFULLY. SECTION 14 CONTAINS A BINDING INDIVIDUAL ARBITRATION
            CLAUSE AND CLASS-ACTION WAIVER THAT AFFECT HOW DISPUTES BETWEEN YOU AND{' '}
            {LEGAL_OPERATOR_NAME.toUpperCase()} ARE RESOLVED.
          </p>
        </header>

        <div className="cobalt-card p-7 sm:p-9 rounded-3xl space-y-8 text-xs sm:text-sm text-slate-200 leading-relaxed">
          <section className="space-y-2.5">
            <h2 className="text-lg font-extrabold text-white">
              1. Acceptance of Terms &amp; Eligibility (18+)
            </h2>
            <p>
              These Terms of Service (&ldquo;Terms&rdquo;) constitute a binding legal contract
              between you (whether acting as an individual job seeker/candidate or on behalf of an
              employer, recruiter, or business entity) and {LEGAL_OPERATOR_NAME} (&ldquo;Company,&rdquo;
              &ldquo;we,&rdquo; &ldquo;us,&rdquo; or &ldquo;our&rdquo;) governing your access to and
              use of the {LEGAL_OPERATOR_NAME} website, workspaces, pre-screening tools, resume
              formatting utilities, communications, and related services (collectively, the
              &ldquo;Platform&rdquo;).
            </p>
            <p>
              By creating an account, clicking an &ldquo;I Agree&rdquo; or submission checkbox,
              purchasing a subscription, posting a job, or submitting an application, you represent
              and warrant that: (a) you are at least eighteen (18) years of age and legally capable
              of entering into binding contracts; (b) if acting on behalf of a company or employer,
              you have full legal authority to bind that entity to these Terms; and (c) you agree to
              these Terms, our{' '}
              <Link href="/privacy" className="text-sky-300 font-bold hover:underline">
                Privacy Policy
              </Link>
              , and our{' '}
              <Link href="/disclaimer" className="text-sky-300 font-bold hover:underline">
                Hiring, Automated Pre-Screen &amp; FCRA Disclaimer
              </Link>
              .
            </p>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-lg font-extrabold text-white">
              2. Neutral Software Venue — Not an Employer, Staffing Agency, or Fiduciary
            </h2>
            <p>
              {LEGAL_OPERATOR_NAME} operates strictly as an independent Software-as-a-Service (SaaS)
              technology platform and online job venue.{' '}
              <strong>
                {LEGAL_OPERATOR_NAME} is NOT an employer, co-employer, joint employer, employment
                agency, staffing firm, labor contractor, or legal representative of any Employer or
                Candidate.
              </strong>
            </p>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>
                <strong>No Guarantee of Outcomes:</strong> We make zero representations, promises,
                or guarantees regarding job placement, interview volume, candidate suitability,
                credentials, licensure, background, retention, or employer workplace conditions.
              </li>
              <li>
                <strong>Sole Employer Responsibility:</strong> Employers are 100% solely responsible
                for interviewing, verifying identity and work authorization (Form I-9), verifying
                licenses and references, classifying workers (W-2 employee vs. 1099 contractor),
                setting compensation, ensuring workplace safety, and making all hiring or rejection
                decisions.
              </li>
              <li>
                <strong>No Employment Relationship With {LEGAL_OPERATOR_NAME}:</strong> Submitting
                a profile, resume, or pre-screen on the Platform never creates an employment,
                contractor, agency, or fiduciary relationship with {LEGAL_OPERATOR_NAME}.
              </li>
            </ul>
          </section>

          <section id="fcra" className="space-y-2.5 scroll-mt-20">
            <h2 className="text-lg font-extrabold text-white">
              3. Fair Credit Reporting Act (FCRA) Disclaimer — Not a Consumer Reporting Agency
            </h2>
            <p>
              <strong>
                {LEGAL_OPERATOR_NAME} IS NOT A &ldquo;CONSUMER REPORTING AGENCY&rdquo; AS DEFINED BY
                THE FAIR CREDIT REPORTING ACT, 15 U.S.C. &sect; 1681 ET SEQ. (&ldquo;FCRA&rdquo;),
                AND DOES NOT ASSEMBLE, EVALUATE, OR FURNISH &ldquo;CONSUMER REPORTS&rdquo; OR
                BACKGROUND CHECKS.
              </strong>
            </p>
            <p>
              Role-fit indicators, pre-screen readiness scores, executive summaries, and employer
              rating vault notes on the Platform are generated solely from candidate-submitted
              application materials, direct role-check responses, or employer-entered interview
              notes—not from credit bureaus, criminal court records, motor vehicle registries, or
              personal character investigations. Employers expressly covenant that they will not use
              any Platform output as a substitute for an FCRA-compliant background check, nor treat
              Platform indicators as an FCRA consumer report regarding creditworthiness, character,
              general reputation, personal characteristics, or mode of living.
            </p>
          </section>

          <section id="ai-screening" className="space-y-2.5 scroll-mt-20">
            <h2 className="text-lg font-extrabold text-white">
              4. Assistive Software Tools, Automated Pre-Screens (AEDT), EEOC &amp; ADA Compliance
            </h2>
            <p>
              The Platform provides automated drafting, formatting, alignment scoring, and
              employer-customizable role pre-screen tools (&ldquo;Assistive Tools&rdquo;). Because
              machine-learning and automated text analysis are probabilistic, Assistive Tools may
              occasionally produce incomplete, inaccurate, or unexpected outputs.
            </p>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>
                <strong>Mandatory Meaningful Human Review:</strong> Assistive Tools are provided
                strictly to organize workflows and support human reviewers. Employers agree never to
                rely on automated indicators as the sole or unreviewed determinant for any hiring,
                promotion, or adverse employment decision.
              </li>
              <li>
                <strong>Employer Legal &amp; AEDT Compliance:</strong> Employers represent and
                warrant that all job descriptions, pre-screen questions, passing thresholds, and
                interview rubrics they configure are job-related, consistent with business
                necessity, and compliant with Title VII of the Civil Rights Act, the Americans with
                Disabilities Act (ADA), the Age Discrimination in Employment Act (ADEA), the New
                Jersey Law Against Discrimination (NJLAD), and all state or municipal Automated
                Employment Decision Tool (AEDT) regulations (including, where applicable to the
                Employer&apos;s jurisdiction, NYC Local Law 144, Illinois, Colorado, Maryland, and
                California automated-decision notice or bias-audit rules).
              </li>
              <li>
                <strong>ADA &amp; Testing Accommodations:</strong> Employers agree to promptly
                provide reasonable alternative screening accommodations to any applicant who
                requests a disability or testing accommodation.
              </li>
              <li>
                <strong>Candidate Duty to Verify Resume Drafts:</strong> Candidates using the
                Workspace Resume Writer acknowledge that generated summaries and bullet points are
                automated formatting drafts. Candidates must review, edit, and verify 100% factual
                truthfulness of every date, title, employer, skill, license, and metric prior to
                submitting any resume.
              </li>
            </ul>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-lg font-extrabold text-white">
              5. Employer Obligations, Pay Transparency &amp; Prohibited Job Postings
            </h2>
            <p>
              Any posting guidance or pay-range reminders displayed inside the Platform are general
              informational prompts—<strong>not legal advice</strong>. Employers are solely
              responsible for complying with applicable wage-range and benefit disclosure statutes
              (including N.J.S.A. 34:6B-23, N.Y. Lab. Law &sect; 194-b, and analogous state laws).
            </p>
            <p>Employers may not post or transmit any listing that:</p>
            <ul className="list-disc pl-5 space-y-1">
              <li>
                Advertises a non-existent (&ldquo;ghost&rdquo;) job, multi-level marketing (MLM),
                pyramid scheme, pay-to-apply fee, upfront training/equipment purchase, or unlawful
                unpaid work;
              </li>
              <li>
                Discriminates based on race, color, religion, sex, pregnancy, sexual orientation,
                gender identity, national origin, age, disability, veteran status, genetic
                information, or any other protected classification;
              </li>
              <li>
                Requests Social Security numbers, bank account numbers, credit card numbers,
                driver&apos;s license images, or passport scans within an initial job application;
                or
              </li>
              <li>
                Infringes third-party trademarks or impersonates another business entity.
              </li>
            </ul>
            <p>
              We reserve the right—without obligation—to unpublish, pause, or remove any listing or
              account at our sole discretion to protect platform integrity or legal compliance.
            </p>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-lg font-extrabold text-white">
              6. Candidate Conduct &amp; Job-Seeker Safety Rules
            </h2>
            <p>
              Candidates agree to submit only truthful, accurate personal experience and to complete
              role pre-screens independently without fraudulent misrepresentation. Candidates should
              exercise standard diligence when interacting with prospective employers and{' '}
              <strong>
                must never send money, gift cards, cryptocurrency, bank login credentials, or Social
                Security numbers during an online application
              </strong>
              . Report any suspicious listing immediately to{' '}
              <a href={`mailto:${LEGAL_CONTACT_EMAIL}`} className="text-sky-300 hover:underline">
                {LEGAL_CONTACT_EMAIL}
              </a>
              .
            </p>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-lg font-extrabold text-white">
              7. Syndicated &amp; Third-Party External Job Listings
            </h2>
            <p>
              Certain listings displayed on the Platform are aggregated or syndicated from external
              employer portals and third-party job feeds (&ldquo;External Listings&rdquo;). Clicking
              an External Listing redirects you to a third-party website outside our control.{' '}
              {LEGAL_OPERATOR_NAME} does not endorse, screen, or assume any responsibility or
              liability for the content, availability, hiring practices, or privacy policies of
              third-party websites.
            </p>
          </section>

          <section id="billing" className="space-y-2.5 scroll-mt-20">
            <h2 className="text-lg font-extrabold text-white">
              8. 30-Day Recurring Subscriptions, Auto-Renewal, Card-on-File &amp; Refund Policy
            </h2>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>
                <strong>Recurring 30-Day Billing Authorization:</strong> Paid Employer plans
                (including Starter, Growth, Scale, and Custom Enterprise tiers) are billed in
                advance on a recurring thirty (30) day cycle via our PCI-DSS Level 1 payment
                processor, Square, Inc. By subscribing or saving a payment card on file, you
                expressly authorize {LEGAL_OPERATOR_NAME} (via Square) to store your tokenized
                payment method and automatically charge the applicable recurring 30-day plan fee
                (plus any applicable taxes) every 30 days until you cancel.
              </li>
              <li>
                <strong>How to Cancel Auto-Renewal Anytime:</strong> You may turn off automatic
                renewal at any time prior to your next renewal date inside{' '}
                <strong>Billing, Saved Cards &amp; Preferences (/settings/billing)</strong> by
                unchecking automatic renewal or removing your saved card, or by emailing{' '}
                <a href={`mailto:${LEGAL_CONTACT_EMAIL}`} className="text-sky-300 hover:underline">
                  {LEGAL_CONTACT_EMAIL}
                </a>{' '}
                at least 24 hours before renewal. Cancellation stops future renewals while allowing
                you to use your active job slots through the end of your current paid 30-day period.
              </li>
              <li>
                <strong>Past-Due Grace Window &amp; Automatic Role Pausing:</strong> If a scheduled
                30-day renewal charge is declined, your account enters a three (3) day grace window.
                If payment is not completed before the grace window expires, open direct job slots
                are automatically paused/closed until an active plan is restored.
              </li>
              <li>
                <strong>No Refunds on Activated Billing Cycles:</strong> Because active job slots,
                platform reach, and matching capacity are provisioned immediately upon payment, all
                subscription charges are non-refundable and non-prorated once a 30-day cycle begins,
                except where strictly mandated by applicable statutory law.
              </li>
            </ul>
          </section>

          <section id="sms" className="space-y-2.5 scroll-mt-20">
            <h2 className="text-lg font-extrabold text-white">
              9. Optional SMS Text Messaging (TCPA) &amp; Transactional Email Terms
            </h2>
            <p>
              If—and only if—you affirmatively check an optional SMS consent box on the Platform,
              you provide prior express consent to receive automated and transactional text messages
              from {LEGAL_OPERATOR_NAME} regarding application status updates and direct role
              invitations at the mobile number you provide.
            </p>
            <ul className="list-disc pl-5 space-y-1">
              <li>
                <strong>Consent Is Strictly Optional:</strong> Opting into SMS is never required as
                a condition of applying for any job, creating an account, or purchasing any service.
              </li>
              <li>
                <strong>Opt-Out &amp; Help:</strong> Message frequency varies. Message and data
                rates may apply. Reply <strong>STOP</strong>, <strong>END</strong>,{' '}
                <strong>CANCEL</strong>, <strong>UNSUBSCRIBE</strong>, or <strong>QUIT</strong> at
                any time to immediately cancel SMS messages. Reply <strong>HELP</strong> or email{' '}
                <a href={`mailto:${LEGAL_CONTACT_EMAIL}`} className="text-sky-300 hover:underline">
                  {LEGAL_CONTACT_EMAIL}
                </a>{' '}
                for support.
              </li>
              <li>
                <strong>Carrier Disclaimer &amp; Non-Sharing Guarantee:</strong> Wireless carriers
                are not liable for delayed or undelivered messages. No mobile information will be
                shared with third parties or affiliates for marketing or promotional purposes.
              </li>
            </ul>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-lg font-extrabold text-white">
              10. Intellectual Property, User Content License &amp; Confidentiality
            </h2>
            <p>
              All Platform software, algorithms, scoring workflows, interface designs, trademarks,
              and compilation structures are the exclusive proprietary property of{' '}
              {LEGAL_OPERATOR_NAME}. You may not scrape, reverse-engineer, frame, spider, or resell
              any portion of the Platform or harvest candidate/employer contact data for external
              commercial solicitation. You retain ownership of resumes, job descriptions, logos, and
              materials you upload, and grant {LEGAL_OPERATOR_NAME} a worldwide, non-exclusive,
              royalty-free license to host, process, analyze, display, and transmit such materials
              solely to operate and improve the Platform.
            </p>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-lg font-extrabold text-white">
              11. Disclaimer of Warranties (&ldquo;AS IS&rdquo; &amp; &ldquo;AS AVAILABLE&rdquo;)
            </h2>
            <p className="uppercase text-xs text-slate-200 leading-relaxed">
              TO THE MAXIMUM EXTENT PERMITTED BY APPLICABLE LAW, THE PLATFORM, ALL JOB LISTINGS,
              CANDIDATE PROFILES, PRE-SCREEN TOOLS, AND AUTOMATED OUTPUTS ARE PROVIDED STRICTLY
              &ldquo;AS IS&rdquo; AND &ldquo;AS AVAILABLE,&rdquo; WITHOUT WARRANTIES OF ANY KIND,
              WHETHER EXPRESS, IMPLIED, OR STATUTORY, INCLUDING WITHOUT LIMITATION ANY IMPLIED
              WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE, TITLE,
              NON-INFRINGEMENT, ACCURACY, LEGAL COMPLIANCE, OR UNINTERRUPTED AVAILABILITY.
            </p>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-lg font-extrabold text-white">
              12. Limitation of Liability &amp; Cap on Damages
            </h2>
            <p className="uppercase text-xs text-slate-200 leading-relaxed">
              TO THE MAXIMUM EXTENT PERMITTED BY APPLICABLE LAW, IN NO EVENT SHALL{' '}
              {LEGAL_OPERATOR_NAME}, ITS OWNERS, MEMBERS, OFFICERS, EMPLOYEES, CONTRACTORS, OR
              LICENSORS BE LIABLE FOR ANY INDIRECT, INCIDENTAL, CONSEQUENTIAL, SPECIAL, EXEMPLARY,
              OR PUNITIVE DAMAGES, OR FOR ANY LOST PROFITS, LOST REVENUE, LOSS OF DATA, FAILED HIRE,
              WRONGFUL REJECTION, EMPLOYMENT DISPUTE, WORKPLACE INCIDENT, OR THIRD-PARTY CONDUCT
              ARISING OUT OF OR RELATED TO THE PLATFORM OR THESE TERMS, EVEN IF ADVISED OF THE
              POSSIBILITY OF SUCH DAMAGES.
            </p>
            <p className="uppercase text-xs text-slate-200 leading-relaxed">
              OUR TOTAL CUMULATIVE LIABILITY FOR ALL CLAIMS ARISING OUT OF OR RELATING TO THE
              PLATFORM OR THESE TERMS SHALL NOT EXCEED THE GREATER OF: (A) ONE HUNDRED U.S. DOLLARS
              ($100.00); OR (B) THE TOTAL SUBSCRIPTION FEES ACTUALLY PAID BY YOU TO{' '}
              {LEGAL_OPERATOR_NAME} DURING THE THREE (3) MONTHS IMMEDIATELY PRECEDING THE EVENT
              GIVING RISE TO THE CLAIM.
            </p>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-lg font-extrabold text-white">
              13. Indemnification &amp; Defense
            </h2>
            <p>
              You agree to defend, indemnify, and hold harmless {LEGAL_OPERATOR_NAME} and its
              owners, officers, affiliates, and agents from and against any and all claims,
              liabilities, regulatory investigations, fines, damages, judgments, settlements, and
              reasonable attorneys&apos; fees arising out of or relating to: (a) your job postings,
              pre-screen questions, hiring or rejection decisions, or employment practices; (b) any
              alleged violation by you of employment, anti-discrimination (Title VII, ADA, ADEA,
              NJLAD), automated-decision (AEDT), wage/pay-transparency, FCRA, privacy, or messaging
              laws; (c) content, resumes, or trademarks you submit; or (d) your breach of these
              Terms.
            </p>
          </section>

          <section id="arbitration" className="space-y-2.5 scroll-mt-20">
            <h2 className="text-lg font-extrabold text-white">
              14. Binding Individual Arbitration, Class-Action Waiver &amp; Governing Law
            </h2>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>
                <strong>Governing Law:</strong> These Terms are governed by the Federal Arbitration
                Act (&ldquo;FAA&rdquo;) and the internal laws of the {LEGAL_JURISDICTION_STATE},
                without regard to conflict-of-laws principles.
              </li>
              <li>
                <strong>Informal Resolution First:</strong> Before initiating arbitration, the
                aggrieved party agrees to send a written notice of dispute to{' '}
                <a href={`mailto:${LEGAL_CONTACT_EMAIL}`} className="text-sky-300 hover:underline">
                  {LEGAL_CONTACT_EMAIL}
                </a>{' '}
                allowing thirty (30) days for good-faith informal resolution.
              </li>
              <li>
                <strong>Binding Individual Arbitration:</strong> Except for individual claims
                eligible for small-claims court or actions seeking injunctive relief to protect
                intellectual property or prevent unauthorized platform access, any dispute, claim,
                or controversy arising out of or relating to these Terms or the Platform shall be
                resolved exclusively by final and binding individual arbitration administered by the
                American Arbitration Association (AAA) under its Consumer or Commercial Arbitration
                Rules, seated in {LEGAL_VENUE_COUNTY} (or conducted remotely by video/written
                submission).
              </li>
              <li>
                <strong>CLASS-ACTION &amp; JURY TRIAL WAIVER:</strong> YOU AND{' '}
                {LEGAL_OPERATOR_NAME} AGREE THAT EACH MAY BRING CLAIMS AGAINST THE OTHER ONLY IN AN
                INDIVIDUAL CAPACITY, AND NOT AS A PLAINTIFF OR CLASS MEMBER IN ANY PURPORTED CLASS,
                COLLECTIVE, CONSOLIDATED, OR REPRESENTATIVE PROCEEDING. BOTH PARTIES WAIVE ANY RIGHT
                TO A TRIAL BY JURY.
              </li>
              <li>
                <strong>30-Day Right to Opt Out of Arbitration:</strong> You may opt out of this
                arbitration agreement within thirty (30) days of first accepting these Terms by
                sending an email titled &ldquo;Arbitration Opt-Out&rdquo; with your full name and
                registered account email to{' '}
                <a href={`mailto:${LEGAL_CONTACT_EMAIL}`} className="text-sky-300 hover:underline">
                  {LEGAL_CONTACT_EMAIL}
                </a>
                . For any non-arbitrable dispute, exclusive jurisdiction and venue shall lie in the
                state or federal courts serving {LEGAL_VENUE_COUNTY}.
              </li>
            </ul>
          </section>

          <section className="space-y-2 pt-4 border-t border-blue-400/20">
            <h2 className="text-base font-extrabold text-white">15. Contact &amp; Legal Notices</h2>
            <p className="text-xs text-slate-300">
              {LEGAL_MAILING_LINE} • Legal &amp; Support Contact:{' '}
              <a href={`mailto:${LEGAL_CONTACT_EMAIL}`} className="text-sky-300 hover:underline">
                {LEGAL_CONTACT_EMAIL}
              </a>
            </p>
            <div className="flex flex-wrap gap-4 pt-2 text-xs font-bold">
              <Link href="/privacy" className="text-sky-300 hover:underline inline-flex items-center gap-1">
                <FileCheck2 className="w-3.5 h-3.5" />
                View Privacy Policy
              </Link>
              <Link href="/disclaimer" className="text-sky-300 hover:underline inline-flex items-center gap-1">
                <ShieldAlert className="w-3.5 h-3.5" />
                View Hiring, AI &amp; FCRA Disclaimer
              </Link>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
