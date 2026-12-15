'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Award,
  Briefcase,
  CheckCircle2,
  DollarSign,
  ExternalLink,
  Globe,
  Loader2,
  Sparkles,
} from 'lucide-react';

interface PricingProps {
  isSignedIn: boolean;
  jobCredits: number;
  unlimitedUntil: string | null;
  checkoutSuccess: boolean;
  siteOrigin: string;
}

const SYNDICATION_PARTNERS = [
  { name: 'Indeed XML Feed', param: 'indeed' },
  { name: 'ZipRecruiter Feed', param: 'ziprecruiter' },
  { name: 'Jooble Partner Feed', param: 'jooble' },
  { name: 'Talent.com Feed', param: 'talent' },
  { name: 'Careerjet / PostJobFree XML', param: 'careerjet' },
];

export default function PricingCheckoutClient({
  isSignedIn,
  jobCredits,
  unlimitedUntil,
  checkoutSuccess,
  siteOrigin,
}: PricingProps) {
  const [loadingPlan, setLoadingPlan] = useState<string | null>(null);
  const [error, setError] = useState('');

  const hasActiveUnlimited =
    Boolean(unlimitedUntil) && new Date(unlimitedUntil!).getTime() > Date.now();

  async function handleCheckout(planKey: 'single_post' | 'five_pack' | 'unlimited_monthly') {
    if (!isSignedIn) {
      window.location.href = '/login';
      return;
    }

    setError('');
    setLoadingPlan(planKey);

    try {
      const res = await fetch('/api/billing/square-checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ planKey }),
      });

      const data = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !data.url) {
        throw new Error(data.error || 'Could not create Square Checkout session.');
      }

      window.location.href = data.url;
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Square Checkout failed.');
      setLoadingPlan(null);
    }
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <main className="max-w-6xl mx-auto px-6 py-14 space-y-14">
        {/* Hero */}
        <div className="text-center max-w-3xl mx-auto space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-semibold">
            <DollarSign className="w-3.5 h-3.5" />
            Flat-Rate Hiring Powered by Square Checkout
          </div>
          <h1 className="text-4xl md:text-5xl font-extrabold tracking-tight text-white">
            Post once. Syndicate everywhere.
          </h1>
          <p className="text-base text-slate-400">
            Zero pay-per-click traps. Every direct TalentStack listing includes AI applicant
            ranking, Google for Jobs schema, and automatic XML syndication across major job
            networks.
          </p>
        </div>

        {/* Account Credit Status Banner */}
        {isSignedIn && (
          <div className="p-5 rounded-2xl bg-slate-900/70 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="text-xs uppercase tracking-wider text-slate-400 font-semibold">
                Your Employer Hiring Balance
              </div>
              <div className="text-lg font-bold text-white">
                {hasActiveUnlimited ? (
                  <span className="text-emerald-400">
                    Unlimited Hiring Pass Active (through{' '}
                    {new Date(unlimitedUntil!).toLocaleDateString('en-US', {
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric',
                    })}
                    )
                  </span>
                ) : (
                  <span>
                    <strong className="text-emerald-400">{jobCredits}</strong>{' '}
                    {jobCredits === 1 ? 'Job Post Credit' : 'Job Post Credits'} Available
                  </span>
                )}
              </div>
            </div>

            <Link
              href="/post-job"
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs transition"
            >
              <Sparkles className="w-4 h-4" />
              Post a Job Now
            </Link>
          </div>
        )}

        {checkoutSuccess && (
          <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-sm flex items-center gap-3">
            <CheckCircle2 className="w-5 h-5 shrink-0" />
            <span>
              Square payment completed! Your hiring credits unlock automatically as soon as
              Square&apos;s webhook confirms the transaction (typically 2–5 seconds — refresh if
              your balance hasn&apos;t updated yet).
            </span>
          </div>
        )}

        {error && (
          <div className="p-4 rounded-2xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs">
            {error}
          </div>
        )}

        {/* 3 Pricing Tiers */}
        <div className="grid md:grid-cols-3 gap-6 items-stretch">
          {/* Tier 1: Single Post */}
          <div className="p-7 rounded-2xl bg-slate-900/60 border border-slate-800 flex flex-col justify-between space-y-6">
            <div className="space-y-4">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300">
                <Briefcase className="w-4 h-4 text-emerald-400" />
                Single Role
              </div>
              <div>
                <span className="text-4xl font-extrabold text-white">$49</span>
                <span className="text-xs text-slate-400 ml-1">/ 30-day listing</span>
              </div>
              <ul className="space-y-2.5 text-xs text-slate-300 pt-2">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />1 Active Job Credit
                  (30 days)
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  AI Job Writer &amp; 0–100 Applicant Scoring
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  Google for Jobs + Outbound XML Syndication
                </li>
              </ul>
            </div>

            <button
              type="button"
              disabled={loadingPlan !== null}
              onClick={() => handleCheckout('single_post')}
              className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-white font-semibold text-sm transition cursor-pointer"
            >
              {loadingPlan === 'single_post' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <ArrowRight className="w-4 h-4" />
              )}
              Buy 1 Job Credit
            </button>
          </div>

          {/* Tier 2: 5-Pack */}
          <div className="p-7 rounded-2xl bg-slate-900/80 border-2 border-emerald-500/60 flex flex-col justify-between space-y-6 relative">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
                  <Sparkles className="w-4 h-4 text-emerald-400" />
                  Growth 5-Pack
                </span>
                <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-500 text-slate-950">
                  Save $46
                </span>
              </div>
              <div>
                <span className="text-4xl font-extrabold text-white">$199</span>
                <span className="text-xs text-slate-400 ml-1">/ 5 credits (never expire)</span>
              </div>
              <ul className="space-y-2.5 text-xs text-slate-300 pt-2">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />5 Job Post Credits
                  ($39.80 per role)
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  Branded Employer Storefront (/companies/you)
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  Full Resume Vault Downloads &amp; AI Briefs
                </li>
              </ul>
            </div>

            <button
              type="button"
              disabled={loadingPlan !== null}
              onClick={() => handleCheckout('five_pack')}
              className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-semibold text-sm transition cursor-pointer"
            >
              {loadingPlan === 'five_pack' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <ArrowRight className="w-4 h-4" />
              )}
              Buy 5-Job Bundle
            </button>
          </div>

          {/* Tier 3: Unlimited 30-Day Pass */}
          <div className="p-7 rounded-2xl bg-slate-900/60 border border-slate-800 flex flex-col justify-between space-y-6">
            <div className="space-y-4">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300">
                <Award className="w-4 h-4 text-emerald-400" />
                Unlimited Pro Pass
              </div>
              <div>
                <span className="text-4xl font-extrabold text-white">$299</span>
                <span className="text-xs text-slate-400 ml-1">/ 30 days unlimited</span>
              </div>
              <ul className="space-y-2.5 text-xs text-slate-300 pt-2">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  Unlimited Open Job Listings for 30 Days
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  Pinned Featured Placement at Top of Search
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  Automatic Verified Employer Badge
                </li>
              </ul>
            </div>

            <button
              type="button"
              disabled={loadingPlan !== null}
              onClick={() => handleCheckout('unlimited_monthly')}
              className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-white font-semibold text-sm transition cursor-pointer"
            >
              {loadingPlan === 'unlimited_monthly' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <ArrowRight className="w-4 h-4" />
              )}
              Activate 30-Day Unlimited
            </button>
          </div>
        </div>

        {/* Outbound Syndication Feed Directory */}
        <section className="p-7 rounded-2xl bg-slate-900/50 border border-slate-800 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-white flex items-center gap-2">
                <Globe className="w-5 h-5 text-emerald-400" />
                Live Outbound Job Board Syndication Feeds
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                Submit these partner-tagged XML URLs once to each job network so every direct
                TalentStack post syndicates automatically.
              </p>
            </div>
            <a
              href="/sitemap.xml"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs text-emerald-400 hover:underline"
            >
              Google Sitemap (/sitemap.xml)
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {SYNDICATION_PARTNERS.map((partner) => {
              const feedHref = `${siteOrigin}/api/feeds/jobs.xml?partner=${partner.param}`;
              return (
                <a
                  key={partner.param}
                  href={`/api/feeds/jobs.xml?partner=${partner.param}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 hover:border-emerald-500/40 transition block space-y-1"
                >
                  <div className="flex items-center justify-between text-xs font-semibold text-white">
                    <span>{partner.name}</span>
                    <ExternalLink className="w-3.5 h-3.5 text-emerald-400" />
                  </div>
                  <p className="text-[11px] text-slate-400 truncate">{feedHref}</p>
                </a>
              );
            })}
          </div>
        </section>
      </main>
    </div>
  );
}
