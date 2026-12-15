'use client';

import { useEffect, useState } from 'react';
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

interface StoredCardOption {
  id: string;
  cardBrand: string;
  last4: string;
  isDefault: boolean;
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
  jobCredits: initialCredits,
  unlimitedUntil: initialUnlimited,
  checkoutSuccess,
  siteOrigin,
}: PricingProps) {
  const [loadingPlan, setLoadingPlan] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [instantSuccess, setInstantSuccess] = useState('');
  const [credits, setCredits] = useState(initialCredits);
  const [unlimitedUntil, setUnlimitedUntil] = useState(initialUnlimited);
  const [cards, setCards] = useState<StoredCardOption[]>([]);
  const [selectedCardId, setSelectedCardId] = useState<string>('hosted');

  useEffect(() => {
    if (!isSignedIn) return;
    fetch('/api/billing/cards', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (
          data: {
            cards?: StoredCardOption[];
            account?: { jobCredits: number; unlimitedUntil: string | null };
          } | null
        ) => {
          if (!data) return;
          const fetchedCards = data.cards || [];
          setCards(fetchedCards);
          const def = fetchedCards.find((c) => c.isDefault) || fetchedCards[0];
          if (def) setSelectedCardId(def.id);
          if (data.account) {
            setCredits(data.account.jobCredits);
            setUnlimitedUntil(data.account.unlimitedUntil);
          }
        }
      )
      .catch(() => {});
  }, [isSignedIn]);

  const hasActiveUnlimited =
    Boolean(unlimitedUntil) && new Date(unlimitedUntil!).getTime() > Date.now();

  async function handleCheckout(planKey: 'single_post' | 'five_pack' | 'unlimited_monthly') {
    if (!isSignedIn) {
      window.location.href = '/login';
      return;
    }

    setError('');
    setInstantSuccess('');
    setLoadingPlan(planKey);

    try {
      // 1-Click Charge using Stored Card on File
      if (selectedCardId !== 'hosted') {
        const res = await fetch('/api/billing/charge-card', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ planKey, cardId: selectedCardId }),
        });
        const data = (await res.json()) as { ok?: boolean; error?: string };
        if (!res.ok || !data.ok) {
          throw new Error(data.error || 'Saved card payment declined.');
        }

        const refreshed = await fetch('/api/billing/cards', { cache: 'no-store' });
        if (refreshed.ok) {
          const refreshedData = (await refreshed.json()) as {
            account?: { jobCredits: number; unlimitedUntil: string | null };
          };
          if (refreshedData.account) {
            setCredits(refreshedData.account.jobCredits);
            setUnlimitedUntil(refreshedData.account.unlimitedUntil);
          }
        }

        setInstantSuccess(
          'Card on file charged! Your hiring credits are active immediately — click Post a Job Now to publish.'
        );
        setLoadingPlan(null);
        return;
      }

      // Hosted Square Checkout (New Card / Apple Pay / Google Pay / Cash App)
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
      <main className="max-w-6xl mx-auto px-6 py-14 space-y-12">
        {/* Hero */}
        <div className="text-center max-w-3xl mx-auto space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-semibold">
            <DollarSign className="w-3.5 h-3.5" />
            Flat-Rate Hiring • AI Applicant Ranking • Multi-Board Syndication
          </div>
          <h1 className="text-4xl md:text-5xl font-extrabold tracking-tight text-white">
            Stop paying per click. Hire pre-ranked talent.
          </h1>
          <p className="text-base text-slate-400">
            Legacy job boards charge $300–$500+ per role in unpredictable click fees and dump
            unfiltered PDFs in your inbox. Every TalentStack listing writes your job post with AI,
            scores every applicant 0–100, and syndicates to major job networks automatically.
          </p>
        </div>

        {/* Employer Balance + Card-on-File Selector Bar */}
        {isSignedIn && (
          <div className="p-5 rounded-2xl bg-slate-900/70 border border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="text-xs uppercase tracking-wider text-slate-400 font-semibold">
                Your Employer Hiring Balance
              </div>
              <div className="text-lg font-bold text-white">
                {hasActiveUnlimited ? (
                  <span className="text-emerald-400">
                    Unlimited Pro Active (through{' '}
                    {new Date(unlimitedUntil!).toLocaleDateString('en-US', {
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric',
                    })}
                    )
                  </span>
                ) : (
                  <span>
                    <strong className="text-emerald-400">{credits}</strong> Paid Job{' '}
                    {credits === 1 ? 'Credit' : 'Credits'} Available
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <select
                value={selectedCardId}
                onChange={(e) => setSelectedCardId(e.target.value)}
                aria-label="Select payment method"
                className="px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
              >
                {cards.map((c) => (
                  <option key={c.id} value={c.id}>
                    1-Click Pay: {c.cardBrand} •••• {c.last4}
                    {c.isDefault ? ' (Default)' : ''}
                  </option>
                ))}
                <option value="hosted">Square Hosted Checkout (New Card / Apple Pay)</option>
              </select>

              <Link
                href="/settings/billing"
                className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-semibold text-xs transition"
              >
                {cards.length > 0 ? 'Manage Saved Cards' : '+ Store Card on File'}
              </Link>

              <Link
                href="/post-job"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs transition"
              >
                <Sparkles className="w-4 h-4" />
                Post a Job Now
              </Link>
            </div>
          </div>
        )}

        {(checkoutSuccess || instantSuccess) && (
          <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-sm flex items-center gap-3">
            <CheckCircle2 className="w-5 h-5 shrink-0" />
            <span>
              {instantSuccess ||
                'Square payment completed! Your hiring credits unlock automatically within seconds.'}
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
          {/* Tier 1 */}
          <div className="p-7 rounded-2xl bg-slate-900/60 border border-slate-800 flex flex-col justify-between space-y-6">
            <div className="space-y-4">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300">
                <Briefcase className="w-4 h-4 text-emerald-400" />
                Single Featured Role
              </div>
              <div>
                <span className="text-4xl font-extrabold text-white">$49</span>
                <span className="text-xs text-slate-400 ml-1">/ 30-day listing</span>
              </div>
              <ul className="space-y-2.5 text-xs text-slate-300 pt-2">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />1 Full 30-Day
                  Direct Job Post
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  AI Job Writer + 0–100 Applicant Match Scoring
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  Google for Jobs + Multi-Board XML Push
                </li>
              </ul>
            </div>

            <button
              type="button"
              disabled={loadingPlan !== null}
              onClick={() => void handleCheckout('single_post')}
              className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-white font-semibold text-sm transition cursor-pointer"
            >
              {loadingPlan === 'single_post' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <ArrowRight className="w-4 h-4" />
              )}
              {selectedCardId !== 'hosted' ? '1-Click Buy ($49)' : 'Buy 1 Job Credit'}
            </button>
          </div>

          {/* Tier 2 */}
          <div className="p-7 rounded-2xl bg-slate-900/80 border-2 border-emerald-500/60 flex flex-col justify-between space-y-6">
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
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />5 Job Credits
                  ($39.80 per hire)
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  Branded Company Storefront (/companies/you)
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  3-Bullet AI Executive Brief on Every Applicant
                </li>
              </ul>
            </div>

            <button
              type="button"
              disabled={loadingPlan !== null}
              onClick={() => void handleCheckout('five_pack')}
              className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-semibold text-sm transition cursor-pointer"
            >
              {loadingPlan === 'five_pack' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <ArrowRight className="w-4 h-4" />
              )}
              {selectedCardId !== 'hosted' ? '1-Click Buy ($199)' : 'Buy 5-Job Bundle'}
            </button>
          </div>

          {/* Tier 3 */}
          <div className="p-7 rounded-2xl bg-slate-900/60 border border-slate-800 flex flex-col justify-between space-y-6">
            <div className="space-y-4">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300">
                <Award className="w-4 h-4 text-emerald-400" />
                Unlimited Pro Pass
              </div>
              <div>
                <span className="text-4xl font-extrabold text-white">$299</span>
                <span className="text-xs text-slate-400 ml-1">/ 30 days</span>
              </div>
              <ul className="space-y-2.5 text-xs text-slate-300 pt-2">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  Unlimited Direct Hiring (up to 25 active roles at once)
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  Pinned Featured Placement Above Standard Jobs
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  Instant Verified Employer Trust Badge
                </li>
              </ul>
            </div>

            <button
              type="button"
              disabled={loadingPlan !== null}
              onClick={() => void handleCheckout('unlimited_monthly')}
              className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-white font-semibold text-sm transition cursor-pointer"
            >
              {loadingPlan === 'unlimited_monthly' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <ArrowRight className="w-4 h-4" />
              )}
              {selectedCardId !== 'hosted' ? '1-Click Activate ($299)' : 'Activate 30-Day Pass'}
            </button>
          </div>
        </div>

        {/* Outbound Syndication Feed Directory */}
        <section className="p-7 rounded-2xl bg-slate-900/50 border border-slate-800 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-white flex items-center gap-2">
                <Globe className="w-5 h-5 text-emerald-400" />
                Included Outbound Job Board Syndication Feeds
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                Every paid TalentStack listing publishes automatically to our partner XML feeds and
                Google for Jobs sitemap.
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
