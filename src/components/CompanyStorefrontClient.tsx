'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  Award,
  Briefcase,
  Building2,
  CheckCircle2,
  DollarSign,
  Globe,
  Loader2,
  MapPin,
  Printer,
  QrCode,
  Search,
  Send,
  Users,
} from 'lucide-react';

interface JobItem {
  id: string;
  title: string;
  location: string;
  work_mode: string | null;
  salary_range: string | null;
  employment_type: string | null;
  logic_enabled: boolean | null;
  created_at: string;
}

interface CompanyData {
  id: string;
  owner_id: string;
  name: string;
  slug: string;
  verified: boolean;
  logo_url: string | null;
  banner_url: string | null;
  tagline: string | null;
  industry: string | null;
  company_size: string | null;
  hq_location: string | null;
  work_policy: string | null;
  website_url: string | null;
  why_work_here: string | null;
  benefits: string[];
  hiring_steps: string[];
}

export default function CompanyStorefrontClient({
  company,
  jobs,
  pageUrl,
}: {
  company: CompanyData;
  jobs: JobItem[];
  pageUrl: string;
}) {
  const [search, setSearch] = useState('');
  const [showFlyerModal, setShowFlyerModal] = useState(false);

  const [poolName, setPoolName] = useState('');
  const [poolEmail, setPoolEmail] = useState('');
  const [poolPhone, setPoolPhone] = useState('');
  const [poolRole, setPoolRole] = useState('');
  const [poolSummary, setPoolSummary] = useState('');
  const [poolSms, setPoolSms] = useState(false);
  const [poolTerms, setPoolTerms] = useState(false);
  const [poolSending, setPoolSending] = useState(false);
  const [poolDone, setPoolDone] = useState(false);

  const filteredJobs = jobs.filter((j) =>
    `${j.title} ${j.location}`.toLowerCase().includes(search.toLowerCase())
  );

  const qrImgUrl = `https://api.qrserver.com/v1/create-qr-code/?size=240x240&data=${encodeURIComponent(
    pageUrl
  )}`;

  async function handleJoinTalentPool(e: React.FormEvent) {
    e.preventDefault();
    setPoolSending(true);
    try {
      const res = await fetch('/api/companies/talent-pool', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyId: company.id,
          employerId: company.owner_id,
          fullName: poolName,
          email: poolEmail,
          phone: poolPhone,
          smsConsent: poolSms,
          targetRole: poolRole,
          resumeSummary: poolSummary,
        }),
      });
      if (res.ok) setPoolDone(true);
    } finally {
      setPoolSending(false);
    }
  }

  return (
    <div className="min-h-screen power-room-bg text-slate-100">
      <main className="no-print max-w-6xl mx-auto px-6 py-10 space-y-8">
        <section className="cobalt-card-featured rounded-3xl overflow-hidden">
          <div
            className="h-52 sm:h-64 bg-gradient-to-r from-blue-950 via-blue-800/60 to-sky-900/60 relative"
            style={
              company.banner_url
                ? {
                    backgroundImage: `url(${company.banner_url})`,
                    backgroundSize: 'cover',
                    backgroundPosition: 'center',
                  }
                : undefined
            }
          >
            <div className="absolute inset-0 bg-gradient-to-t from-[#060b19] via-[#060b19]/35 to-transparent" />
          </div>

          <div className="px-7 pb-7 -mt-12 relative z-10 flex flex-col md:flex-row md:items-end justify-between gap-5">
            <div className="flex flex-col sm:flex-row sm:items-end gap-5">
              {company.logo_url ? (
                <div
                  role="img"
                  aria-label={company.name}
                  style={{ backgroundImage: `url(${company.logo_url})` }}
                  className="w-24 h-24 rounded-2xl bg-cover bg-center border-4 border-[#060b19] bg-slate-950 shadow-xl shrink-0"
                />
              ) : (
                <div className="w-24 h-24 rounded-2xl bg-blue-950 border-4 border-[#060b19] flex items-center justify-center font-black text-sky-200 text-3xl shadow-xl shrink-0">
                  {company.name.slice(0, 2).toUpperCase()}
                </div>
              )}

              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h1 className="text-3xl font-extrabold text-white">{company.name}</h1>
                  {company.verified && (
                    <span className="cobalt-pill text-xs font-bold px-3 py-1 rounded-full inline-flex items-center gap-1">
                      <Award className="w-3.5 h-3.5 text-sky-300" />
                      Verified Employer
                    </span>
                  )}
                </div>
                <p className="text-sm text-slate-200">
                  {company.tagline || `Explore career opportunities with ${company.name}.`}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => setShowFlyerModal(true)}
                className="px-4 py-2.5 rounded-xl bg-[#0c142c] border border-sky-300/45 text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer hover:bg-[#132046]"
              >
                <QrCode className="w-4 h-4 text-sky-300" />
                QR Hiring Flyer
              </button>
              {company.website_url && (
                <a
                  href={company.website_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="cobalt-btn px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <Globe className="w-4 h-4" />
                  Website
                </a>
              )}
            </div>
          </div>

          <div className="px-7 py-4 border-t border-blue-400/20 bg-[#060b19]/70 flex flex-wrap gap-6 text-xs text-slate-200">
            {company.hq_location && (
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-sky-300" />
                <strong>HQ:</strong> {company.hq_location}
              </span>
            )}
            {company.industry && (
              <span className="inline-flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5 text-sky-300" />
                <strong>Industry:</strong> {company.industry}
              </span>
            )}
            {company.company_size && (
              <span className="inline-flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-sky-300" />
                <strong>Size:</strong> {company.company_size}
              </span>
            )}
            {company.work_policy && (
              <span className="inline-flex items-center gap-1.5">
                <Briefcase className="w-3.5 h-3.5 text-sky-300" />
                <strong>Work Model:</strong> {company.work_policy}
              </span>
            )}
          </div>
        </section>

        <div className="grid lg:grid-cols-3 gap-8 items-start">
          <div className="lg:col-span-2 space-y-6">
            {company.why_work_here && (
              <section className="cobalt-card p-7 rounded-2xl space-y-3">
                <h2 className="text-lg font-extrabold text-white">About {company.name}</h2>
                <p className="text-sm text-slate-100 whitespace-pre-line leading-relaxed">
                  {company.why_work_here}
                </p>
              </section>
            )}

            {company.benefits && company.benefits.length > 0 && (
              <section className="cobalt-card p-7 rounded-2xl space-y-4">
                <h2 className="text-lg font-extrabold text-white">Benefits &amp; Perks</h2>
                <div className="grid sm:grid-cols-2 gap-3">
                  {company.benefits.map((b, i) => (
                    <div
                      key={i}
                      className="p-3.5 rounded-xl bg-[#060b19] border border-blue-400/25 flex items-center gap-2.5 text-xs text-slate-100"
                    >
                      <CheckCircle2 className="w-4 h-4 text-sky-300 shrink-0" />
                      <span>{b}</span>
                    </div>
                  ))}
                </div>
              </section>
            )}

            <section className="cobalt-card p-7 rounded-2xl space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <h2 className="text-lg font-extrabold text-white">
                  Open Positions ({filteredJobs.length})
                </h2>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-sky-300 absolute left-3 top-3" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Filter roles..."
                    className="pl-8 pr-3 py-2 rounded-xl bg-[#060b19] border border-blue-400/35 text-xs text-white"
                  />
                </div>
              </div>

              {filteredJobs.length === 0 ? (
                <p className="text-xs text-slate-200">
                  No open roles match this filter today—join {company.name}&apos;s Talent Network on
                  the right to be considered first for upcoming openings.
                </p>
              ) : (
                <div className="space-y-3">
                  {filteredJobs.map((job) => (
                    <Link
                      key={job.id}
                      href={`/jobs/${job.id}`}
                      className="p-4 rounded-xl bg-[#060b19] border border-blue-400/25 hover:border-sky-300/60 transition flex flex-col sm:flex-row sm:items-center justify-between gap-3 block"
                    >
                      <div className="space-y-1">
                        <span className="font-bold text-sm text-white block">{job.title}</span>
                        <div className="flex flex-wrap gap-3 text-xs text-slate-200">
                          <span>{job.location}</span>
                          {job.salary_range && (
                            <span className="text-sky-200 font-bold inline-flex items-center gap-0.5">
                              <DollarSign className="w-3 h-3" />
                              {job.salary_range}
                            </span>
                          )}
                        </div>
                      </div>
                      <span className="cobalt-btn px-3.5 py-2 rounded-xl text-xs font-bold shrink-0 text-center">
                        Apply Now &rarr;
                      </span>
                    </Link>
                  ))}
                </div>
              )}
            </section>
          </div>

          <div className="space-y-6">
            {company.hiring_steps && company.hiring_steps.length > 0 && (
              <section className="cobalt-card p-6 rounded-2xl space-y-4">
                <h3 className="text-base font-extrabold text-white">Hiring Process</h3>
                <ol className="space-y-3">
                  {company.hiring_steps.map((step, idx) => (
                    <li key={idx} className="flex items-start gap-3 text-xs text-slate-100">
                      <span className="w-6 h-6 rounded-full bg-blue-600/30 border border-sky-300/50 text-sky-200 font-bold flex items-center justify-center shrink-0">
                        {idx + 1}
                      </span>
                      <span className="pt-0.5">{step}</span>
                    </li>
                  ))}
                </ol>
              </section>
            )}

            <section className="cobalt-card p-6 rounded-2xl space-y-4">
              <div>
                <span className="cobalt-pill text-[10px] font-bold px-2.5 py-0.5 rounded-full">
                  Direct Talent Network
                </span>
                <h3 className="text-base font-extrabold text-white mt-2">
                  Connect With {company.name}
                </h3>
                <p className="text-xs text-slate-200 mt-1">
                  Share your profile for upcoming opportunities with our team.
                </p>
              </div>

              {poolDone ? (
                <div className="p-4 rounded-xl bg-blue-600/25 border border-sky-400/45 text-xs text-white flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-sky-300 shrink-0" />
                  <span>Your profile has been shared with {company.name}!</span>
                </div>
              ) : (
                <form onSubmit={handleJoinTalentPool} className="space-y-2.5">
                  <input
                    type="text"
                    required
                    value={poolName}
                    onChange={(e) => setPoolName(e.target.value)}
                    placeholder="Full Name *"
                    className="w-full px-3 py-2 rounded-xl bg-[#060b19] border border-blue-400/35 text-xs text-white"
                  />
                  <input
                    type="email"
                    required
                    value={poolEmail}
                    onChange={(e) => setPoolEmail(e.target.value)}
                    placeholder="Email Address *"
                    className="w-full px-3 py-2 rounded-xl bg-[#060b19] border border-blue-400/35 text-xs text-white"
                  />
                  <input
                    type="tel"
                    value={poolPhone}
                    onChange={(e) => setPoolPhone(e.target.value)}
                    placeholder="Mobile Phone"
                    className="w-full px-3 py-2 rounded-xl bg-[#060b19] border border-blue-400/35 text-xs text-white"
                  />
                  <input
                    type="text"
                    value={poolRole}
                    onChange={(e) => setPoolRole(e.target.value)}
                    placeholder="Target Role / Specialty"
                    className="w-full px-3 py-2 rounded-xl bg-[#060b19] border border-blue-400/35 text-xs text-white"
                  />
                  <textarea
                    rows={3}
                    value={poolSummary}
                    onChange={(e) => setPoolSummary(e.target.value)}
                    placeholder="Brief background or credentials..."
                    className="w-full px-3 py-2 rounded-xl bg-[#060b19] border border-blue-400/35 text-xs text-white"
                  />
                  <label className="flex items-start gap-2 text-[11px] text-slate-200 cursor-pointer leading-relaxed">
                    <input
                      type="checkbox"
                      required
                      checked={poolTerms}
                      onChange={(e) => setPoolTerms(e.target.checked)}
                      className="mt-0.5"
                    />
                    <span>
                      I agree to share my profile with {company.name} under the{' '}
                      <Link href="/terms" target="_blank" className="text-sky-300 underline">
                        Terms
                      </Link>{' '}
                      and{' '}
                      <Link href="/privacy" target="_blank" className="text-sky-300 underline">
                        Privacy Policy
                      </Link>
                      . *
                    </span>
                  </label>
                  <label className="flex items-start gap-2 text-[11px] text-slate-300 cursor-pointer leading-relaxed">
                    <input
                      type="checkbox"
                      checked={poolSms}
                      onChange={(e) => setPoolSms(e.target.checked)}
                      className="mt-0.5"
                    />
                    <span>
                      Optional: Text me when matching roles open at {company.name} (consent not
                      required; msg/data rates may apply; reply STOP anytime).
                    </span>
                  </label>
                  <button
                    type="submit"
                    disabled={poolSending}
                    className="cobalt-btn w-full py-2.5 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {poolSending ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Send className="w-3.5 h-3.5" />
                    )}
                    Submit Profile
                  </button>
                </form>
              )}
            </section>
          </div>
        </div>
      </main>

      {showFlyerModal && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4 print:static print:bg-white print:p-0">
          <div className="print-surface bg-white text-slate-950 max-w-lg w-full rounded-2xl p-8 space-y-6 text-center">
            <div className="text-xs font-black uppercase tracking-widest text-blue-700">
              Now Hiring • Scan to Apply Online
            </div>
            <h2 className="text-3xl font-extrabold text-slate-950">{company.name}</h2>
            <p className="text-sm text-slate-700">
              {company.tagline || 'Scan with your phone camera to view open positions and apply directly.'}
            </p>
            <div className="flex justify-center py-2">
              <div
                role="img"
                aria-label={`QR Code for ${company.name}`}
                style={{ backgroundImage: `url(${qrImgUrl})` }}
                className="w-52 h-52 bg-contain bg-no-repeat bg-center border-4 border-slate-900 rounded-2xl p-2"
              />
            </div>
            <div className="text-xs font-mono text-slate-700 break-all">{pageUrl}</div>

            <div className="no-print flex items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="px-5 py-2.5 rounded-xl bg-blue-600 text-white font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                Print Flyer
              </button>
              <button
                type="button"
                onClick={() => setShowFlyerModal(false)}
                className="px-4 py-2.5 rounded-xl bg-slate-200 text-slate-900 font-bold text-xs cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
