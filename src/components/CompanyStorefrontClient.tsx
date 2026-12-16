'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  Award,
  Brain,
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

  // Talent Network Drop-Box
  const [poolName, setPoolName] = useState('');
  const [poolEmail, setPoolEmail] = useState('');
  const [poolPhone, setPoolPhone] = useState('');
  const [poolRole, setPoolRole] = useState('');
  const [poolSummary, setPoolSummary] = useState('');
  const [poolSms, setPoolSms] = useState(true);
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
      {/* Screen Storefront */}
      <main className="no-print max-w-6xl mx-auto px-6 py-10 space-y-8">
        {/* Hero Banner + Logo Header */}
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
            <div className="absolute inset-0 bg-gradient-to-t from-[#070d1f] via-[#070d1f]/30 to-transparent" />
          </div>

          <div className="px-7 pb-7 -mt-12 relative z-10 flex flex-col md:flex-row md:items-end justify-between gap-5">
            <div className="flex flex-col sm:flex-row sm:items-end gap-5">
              {company.logo_url ? (
                <img
                  src={company.logo_url}
                  alt={company.name}
                  className="w-24 h-24 rounded-2xl object-cover border-4 border-[#050811] bg-slate-950 shadow-[0_0_28px_rgba(56,189,248,0.45)]"
                />
              ) : (
                <div className="w-24 h-24 rounded-2xl bg-blue-950 border-4 border-[#050811] flex items-center justify-center font-black text-sky-300 text-3xl shadow-[0_0_28px_rgba(56,189,248,0.4)]">
                  {company.name.slice(0, 2).toUpperCase()}
                </div>
              )}

              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h1 className="text-3xl font-extrabold text-white">{company.name}</h1>
                  {company.verified && (
                    <span className="cobalt-pill text-xs font-bold px-3 py-1 rounded-full inline-flex items-center gap-1">
                      <Award className="w-3.5 h-3.5 text-sky-300" />
                      Verified Hiring Partner
                    </span>
                  )}
                </div>
                <p className="text-sm text-slate-300">
                  {company.tagline || `Explore direct career opportunities with ${company.name}.`}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => setShowFlyerModal(true)}
                className="px-4 py-2.5 rounded-xl bg-slate-900 border border-sky-400/40 text-xs font-bold text-sky-300 inline-flex items-center gap-1.5 cursor-pointer hover:bg-slate-800"
              >
                <QrCode className="w-4 h-4" />
                Printable QR Hiring Flyer
              </button>
              {company.website_url && (
                <a
                  href={company.website_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="cobalt-btn px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <Globe className="w-4 h-4" />
                  Company Website
                </a>
              )}
            </div>
          </div>

          {/* Quick-Facts Bar */}
          <div className="px-7 py-4 border-t border-blue-500/20 bg-[#050811]/60 flex flex-wrap gap-6 text-xs text-slate-300">
            {company.hq_location && (
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-sky-400" />
                <strong>HQ:</strong> {company.hq_location}
              </span>
            )}
            {company.industry && (
              <span className="inline-flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5 text-sky-400" />
                <strong>Industry:</strong> {company.industry}
              </span>
            )}
            {company.company_size && (
              <span className="inline-flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-sky-400" />
                <strong>Size:</strong> {company.company_size}
              </span>
            )}
            {company.work_policy && (
              <span className="inline-flex items-center gap-1.5">
                <Briefcase className="w-3.5 h-3.5 text-sky-400" />
                <strong>Work Model:</strong> {company.work_policy}
              </span>
            )}
          </div>
        </section>

        <div className="grid lg:grid-cols-3 gap-8 items-start">
          {/* Left 2 Cols: Culture, Benefits & Open Roles */}
          <div className="lg:col-span-2 space-y-6">
            {company.why_work_here && (
              <section className="cobalt-card p-7 rounded-2xl space-y-3">
                <h2 className="text-lg font-extrabold text-white">
                  Why Build Your Career at {company.name}
                </h2>
                <p className="text-sm text-slate-200 whitespace-pre-line leading-relaxed">
                  {company.why_work_here}
                </p>
              </section>
            )}

            {company.benefits && company.benefits.length > 0 && (
              <section className="cobalt-card p-7 rounded-2xl space-y-4">
                <h2 className="text-lg font-extrabold text-white">Benefits &amp; Team Perks</h2>
                <div className="grid sm:grid-cols-2 gap-3">
                  {company.benefits.map((b, i) => (
                    <div
                      key={i}
                      className="p-3.5 rounded-xl bg-[#050811] border border-blue-500/25 flex items-center gap-2.5 text-xs text-slate-200"
                    >
                      <CheckCircle2 className="w-4 h-4 text-sky-400 shrink-0" />
                      <span>{b}</span>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Open Roles */}
            <section className="cobalt-card p-7 rounded-2xl space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <h2 className="text-lg font-extrabold text-white">
                  Open Positions ({filteredJobs.length})
                </h2>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-3" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Filter roles..."
                    className="pl-8 pr-3 py-2 rounded-xl bg-[#050811] border border-blue-500/30 text-xs text-white"
                  />
                </div>
              </div>

              {filteredJobs.length === 0 ? (
                <p className="text-xs text-slate-400">
                  No matching roles open today—drop your profile into {company.name}&apos;s Talent
                  Network on the right to get notified first!
                </p>
              ) : (
                <div className="space-y-3">
                  {filteredJobs.map((job) => (
                    <Link
                      key={job.id}
                      href={`/jobs/${job.id}`}
                      className="p-4 rounded-xl bg-[#050811] border border-blue-500/25 hover:border-sky-400/60 transition flex flex-col sm:flex-row sm:items-center justify-between gap-3 block"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-sm text-white">{job.title}</span>
                          {job.logic_enabled && (
                            <span className="cobalt-pill text-[10px] font-bold px-2 py-0.5 rounded-full inline-flex items-center gap-1">
                              <Brain className="w-3 h-3" />
                              Fast-Track AI Screen
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap gap-3 text-xs text-slate-400">
                          <span>{job.location}</span>
                          {job.salary_range && (
                            <span className="text-sky-300 font-semibold inline-flex items-center gap-0.5">
                              <DollarSign className="w-3 h-3" />
                              {job.salary_range}
                            </span>
                          )}
                        </div>
                      </div>
                      <span className="cobalt-btn px-3.5 py-2 rounded-xl text-xs font-bold shrink-0 text-center">
                        Fast-Track Apply &rarr;
                      </span>
                    </Link>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Right Col: Transparent Hiring Process + General Talent Pool Drop-Box */}
          <div className="space-y-6">
            {company.hiring_steps && company.hiring_steps.length > 0 && (
              <section className="cobalt-card p-6 rounded-2xl space-y-4">
                <h3 className="text-base font-extrabold text-white">
                  Our Fast-Track Hiring Process
                </h3>
                <ol className="space-y-3">
                  {company.hiring_steps.map((step, idx) => (
                    <li key={idx} className="flex items-start gap-3 text-xs text-slate-200">
                      <span className="w-6 h-6 rounded-full bg-blue-600/30 border border-sky-400/50 text-sky-300 font-bold flex items-center justify-center shrink-0">
                        {idx + 1}
                      </span>
                      <span className="pt-0.5">{step}</span>
                    </li>
                  ))}
                </ol>
              </section>
            )}

            {/* General Talent Network Drop-Box */}
            <section className="cobalt-card-featured p-6 rounded-2xl space-y-4">
              <div>
                <span className="cobalt-pill text-[10px] font-bold px-2.5 py-0.5 rounded-full">
                  Autonomous Match Priority
                </span>
                <h3 className="text-base font-extrabold text-white mt-2">
                  Join {company.name}&apos;s Talent Network
                </h3>
                <p className="text-xs text-slate-300 mt-1">
                  Don&apos;t see your exact title yet? Drop your info and our AI notifies you first
                  when a matching role opens.
                </p>
              </div>

              {poolDone ? (
                <div className="p-4 rounded-xl bg-blue-600/20 border border-sky-400/40 text-xs text-sky-200 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-sky-400 shrink-0" />
                  <span>You&apos;re in {company.name}&apos;s priority Talent Vault!</span>
                </div>
              ) : (
                <form onSubmit={handleJoinTalentPool} className="space-y-2.5">
                  <input
                    type="text"
                    required
                    value={poolName}
                    onChange={(e) => setPoolName(e.target.value)}
                    placeholder="Full Name *"
                    className="w-full px-3 py-2 rounded-xl bg-[#050811] border border-blue-500/30 text-xs text-white"
                  />
                  <input
                    type="email"
                    required
                    value={poolEmail}
                    onChange={(e) => setPoolEmail(e.target.value)}
                    placeholder="Email Address *"
                    className="w-full px-3 py-2 rounded-xl bg-[#050811] border border-blue-500/30 text-xs text-white"
                  />
                  <input
                    type="tel"
                    value={poolPhone}
                    onChange={(e) => setPoolPhone(e.target.value)}
                    placeholder="Mobile Phone (for SMS alerts)"
                    className="w-full px-3 py-2 rounded-xl bg-[#050811] border border-blue-500/30 text-xs text-white"
                  />
                  <input
                    type="text"
                    value={poolRole}
                    onChange={(e) => setPoolRole(e.target.value)}
                    placeholder="Target Role / Specialty"
                    className="w-full px-3 py-2 rounded-xl bg-[#050811] border border-blue-500/30 text-xs text-white"
                  />
                  <textarea
                    rows={3}
                    value={poolSummary}
                    onChange={(e) => setPoolSummary(e.target.value)}
                    placeholder="Brief background, licenses, or key skills..."
                    className="w-full px-3 py-2 rounded-xl bg-[#050811] border border-blue-500/30 text-xs text-white"
                  />
                  <label className="flex items-start gap-2 text-[11px] text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={poolSms}
                      onChange={(e) => setPoolSms(e.target.checked)}
                      className="mt-0.5"
                    />
                    <span>Text me when a matching role opens (reply STOP anytime).</span>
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
                    Join Priority Talent Network
                  </button>
                </form>
              )}
            </section>
          </div>
        </div>
      </main>

      {/* Printable Storefront QR Hiring Flyer Modal + Print Sheet */}
      {showFlyerModal && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4 print:static print:bg-white print:p-0">
          <div className="bg-white text-slate-950 max-w-lg w-full rounded-2xl p-8 space-y-6 text-center print-surface">
            <div className="text-xs font-black uppercase tracking-widest text-blue-700">
              We Are Hiring Now • Fast-Track 3-Minute Apply
            </div>
            <h2 className="text-3xl font-extrabold text-slate-950">{company.name}</h2>
            <p className="text-sm text-slate-700">
              {company.tagline || 'Scan with your phone camera to view open roles & fast-track straight to our hiring team.'}
            </p>
            <div className="flex justify-center py-2">
              <img
                src={qrImgUrl}
                alt={`Scan to apply at ${company.name}`}
                className="w-52 h-52 border-4 border-slate-900 rounded-2xl p-2"
              />
            </div>
            <div className="text-xs font-mono text-slate-600 break-all">{pageUrl}</div>

            <div className="no-print flex items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="px-5 py-2.5 rounded-xl bg-blue-600 text-white font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                Print Window Flyer
              </button>
              <button
                type="button"
                onClick={() => setShowFlyerModal(false)}
                className="px-4 py-2.5 rounded-xl bg-slate-200 text-slate-800 font-semibold text-xs cursor-pointer"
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
