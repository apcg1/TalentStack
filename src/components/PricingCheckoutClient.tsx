'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  Briefcase,
  Building2,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  Globe,
  Loader2,
  Send,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import {
  SHARED_PLAN_FEATURES,
  SUBSCRIPTION_PLANS,
  type SubscriptionPlanKey,
} from '@/lib/billing/plans';

interface PricingProps {
  isSignedIn: boolean;
  activeSlots: number;
  openJobsUsed: number;
  subscriptionTier: string;
  subscriptionStatus: string;
  currentPeriodEnd: string | null;
  checkoutSuccess: boolean;
  redirectReason: string | null;
  siteOrigin: string;
}

interface StoredCardOption {
  id: string;
  cardBrand: string;
  last4: string;
  isDefault: boolean;
}

const SYNDICATION_PARTNERS = [
  { name: 'Indeed 2026 XML Feed', param: 'indeed' },
  { name: 'ZipRecruiter Partner Feed', param: 'ziprecruiter' },
  { name: 'Jooble Dedicated XML', param: 'jooble' },
  { name: 'Talent.com Feed', param: 'talent' },
  { name: 'Careerjet / PostJobFree XML', param: 'careerjet' },
];

export default function PricingCheckoutClient({
  isSignedIn,
  activeSlots: initialSlots,
  openJobsUsed: initialUsed,
  subscriptionTier: initialTier,
  subscriptionStatus: initialStatus,
  currentPeriodEnd: initialPeriodEnd,
  checkoutSuccess,
  redirectReason,
  siteOrigin,
}: PricingProps) {
  const [loadingPlan, setLoadingPlan] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [instantSuccess, setInstantSuccess] = useState('');

  const [slots, setSlots] = useState(initialSlots);
  const [usedSlots, setUsedSlots] = useState(initialUsed);
  const [tier, setTier] = useState(initialTier);
  const [status, setStatus] = useState(initialStatus);
  const [periodEnd, setPeriodEnd] = useState(initialPeriodEnd);

  const [cards, setCards] = useState<StoredCardOption[]>([]);
  const [selectedCardId, setSelectedCardId] = useState<string>('hosted');

  // Enterprise Custom Quote Modal
  const [enterpriseOpen, setEnterpriseOpen] = useState(false);
  const [entCompany, setEntCompany] = useState('');
  const [entName, setEntName] = useState('');
  const [entEmail, setEntEmail] = useState('');
  const [entPhone, setEntPhone] = useState('');
  const [entSlots, setEntSlots] = useState('16–30 Active Job Slots');
  const [entNotes, setEntNotes] = useState('');
  const [entSending, setEntSending] = useState(false);
  const [entSent, setEntSent] = useState(false);

  useEffect(() => {
    if (!isSignedIn) return;
    fetch('/api/billing/cards', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data) return;
        const fetched = (data.cards || []) as StoredCardOption[];
        setCards(fetched);
        const def = fetched.find((c) => c.isDefault) || fetched[0];
        if (def) setSelectedCardId(def.id);
        if (data.account) {
          setSlots(data.account.activeJobSlots);
          setUsedSlots(data.account.openJobsUsed);
          setTier(data.account.subscriptionTier);
          setStatus(data.account.subscriptionStatus);
          setPeriodEnd(data.account.currentPeriodEnd);
        }
      })
      .catch(() => {});
  }, [isSignedIn]);

  async function handleSubscribe(planKey: SubscriptionPlanKey) {
    if (!isSignedIn) {
      window.location.href = '/login?next=/pricing';
      return;
    }

    setError('');
    setInstantSuccess('');
    setLoadingPlan(planKey);

    try {
      if (selectedCardId !== 'hosted') {
        const res = await fetch('/api/billing/subscribe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ planKey, cardId: selectedCardId }),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          activeSlots?: number;
          currentPeriodEnd?: string;
          error?: string;
        };
        if (!res.ok || !data.ok) {
          throw new Error(data.error || 'Card charge declined.');
        }

        setSlots(data.activeSlots || SUBSCRIPTION_PLANS[planKey].activeSlots);
        setTier(planKey);
        setStatus('active');
        setPeriodEnd(data.currentPeriodEnd || null);
        setInstantSuccess(
          `${SUBSCRIPTION_PLANS[planKey].shortName} activated on your saved card! You now have ${SUBSCRIPTION_PLANS[planKey].activeSlots} active job slot(s) and Autonomous AI Hunt unlocked.`
        );
        setLoadingPlan(null);
        return;
      }

      const res = await fetch('/api/billing/square-checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ planKey }),
      });
      const data = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !data.url) {
        throw new Error(data.error || 'Could not start Square Checkout.');
      }
      window.location.href = data.url;
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Subscription checkout failed.');
      setLoadingPlan(null);
    }
  }

  async function handleEnterpriseSubmit(e: React.FormEvent) {
    e.preventDefault();
    setEntSending(true);
    setError('');
    try {
      const res = await fetch('/api/billing/enterprise-inquiry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyName: entCompany,
          contactName: entName,
          workEmail: entEmail,
          phone: entPhone,
          targetSlots: entSlots,
          notes: entNotes,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Could not submit inquiry.');
      }
      setEntSent(true);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Enterprise request failed.');
    } finally {
      setEntSending(false);
    }
  }

  const planOrder: SubscriptionPlanKey[] = ['single_post', 'growth_5', 'scale_15'];

  return (
    <div className="min-h-screen power-room-bg text-slate-100">
      <main className="max-w-6xl mx-auto px-6 py-14 space-y-12">
        {/* Paywall Redirect Banner */}
        {redirectReason && (
          <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-400/40 text-amber-200 text-sm flex items-center gap-3 shadow-[0_0_24px_rgba(245,158,11,0.2)]">
            <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0" />
            <span>
              {redirectReason === 'no_slots'
                ? `All ${slots} active open job slot(s) on your current 30-day plan are in use. Upgrade your tier below for instant extra slots, or close a filled role in your Employer Command Center.`
                : 'An active 30-day recurring TalentStack plan is required before publishing a direct job listing. Choose a slot tier below to unlock posting, AI Logic Assessments, and Autonomous Candidate Hunting immediately.'}
            </span>
          </div>
        )}

        {/* Hero */}
        <div className="text-center max-w-3xl mx-auto space-y-4">
          <div className="cobalt-pill inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-semibold">
            <Zap className="w-3.5 h-3.5 text-sky-300" />
            30-Day Recurring Hiring Engine • Autonomous AI Headhunter Included on Every Plan
          </div>
          <h1 className="text-4xl md:text-5xl font-extrabold tracking-tight text-white">
            Don&apos;t wait for applicants. Let AI hunt &amp; screen them.
          </h1>
          <p className="text-base text-slate-300">
            Every tier unlocks the complete TalentStack Power Room: Autonomous LinkedIn &amp; web
            open-to-work hunting, Role Knowledge + Applied Logic testing, 0–100 candidate grading,
            editable AI Interview Toolkits, and 10x Company Hubs. Scale strictly by active job slots.
          </p>
        </div>

        {/* Employer Active Slot & Card-on-File Bar */}
        {isSignedIn && (
          <div className="cobalt-card p-5 rounded-2xl flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="text-xs uppercase tracking-wider text-sky-300 font-semibold">
                Your 30-Day Subscription &amp; Active Job Slots
              </div>
              <div className="text-lg font-bold text-white">
                {status === 'active' && slots > 0 ? (
                  <span>
                    <strong className="text-sky-400">
                      {usedSlots} / {slots}
                    </strong>{' '}
                    Active Open Slots Used ({tier.replace('_', ' ').toUpperCase()})
                    {periodEnd && (
                      <span className="text-xs text-slate-400 font-normal ml-2">
                        • Renews{' '}
                        {new Date(periodEnd).toLocaleDateString('en-US', {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                        })}
                      </span>
                    )}
                  </span>
                ) : (
                  <span className="text-slate-300">
                    No active 30-day slot plan • Activate below to publish &amp; launch Autonomous Hunt
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <select
                value={selectedCardId}
                onChange={(e) => setSelectedCardId(e.target.value)}
                aria-label="Payment method"
                className="px-3.5 py-2.5 rounded-xl bg-[#050811] border border-blue-500/35 text-xs text-white"
              >
                {cards.map((c) => (
                  <option key={c.id} value={c.id}>
                    Saved Card: {c.cardBrand} •••• {c.last4}
                    {c.isDefault ? ' (Default)' : ''}
                  </option>
                ))}
                <option value="hosted">Square Checkout (New Card / Apple Pay)</option>
              </select>

              <Link
                href="/settings/billing"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-900 border border-blue-500/30 hover:border-sky-400/50 text-white font-semibold text-xs transition"
              >
                <CreditCard className="w-3.5 h-3.5 text-sky-400" />
                {cards.length > 0 ? 'Manage Cards' : '+ Save Card on File'}
              </Link>

              {slots > usedSlots && (
                <Link
                  href="/post-job"
                  className="cobalt-btn inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl font-semibold text-xs"
                >
                  <Sparkles className="w-4 h-4" />
                  Post a Job Now
                </Link>
              )}
            </div>
          </div>
        )}

        {(checkoutSuccess || instantSuccess) && (
          <div className="p-4 rounded-2xl bg-blue-600/15 border border-sky-400/40 text-sky-200 text-sm flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="w-5 h-5 text-sky-400 shrink-0" />
              <span>
                {instantSuccess ||
                  'Square subscription payment confirmed! Your active job slots and AI Hunt Engine are live.'}
              </span>
            </div>
            <Link
              href="/post-job"
              className="cobalt-btn px-4 py-2 rounded-xl text-xs font-bold shrink-0"
            >
              Launch Job Studio &rarr;
            </Link>
          </div>
        )}

        {error && (
          <div className="p-4 rounded-2xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs">
            {error}
          </div>
        )}

        {/* 4 Tiers Grid: $99 / $349 / $799 / Custom Enterprise */}
        <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-5 items-stretch">
          {planOrder.map((key) => {
            const plan = SUBSCRIPTION_PLANS[key];
            const isPopular = key === 'growth_5';
            return (
              <div
                key={key}
                className={`${
                  isPopular ? 'cobalt-card-featured' : 'cobalt-card'
                } p-6 rounded-2xl flex flex-col justify-between space-y-6`}
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-300">
                      {key === 'single_post' && <Briefcase className="w-4 h-4" />}
                      {key === 'growth_5' && <Sparkles className="w-4 h-4" />}
                      {key === 'scale_15' && <Award className="w-4 h-4" />}
                      {plan.shortName}
                    </span>
                    {plan.savingsBadge && (
                      <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-sky-400 text-slate-950">
                        {plan.savingsBadge}
                      </span>
                    )}
                  </div>

                  <div>
                    <div className="flex items-baseline gap-1">
                      <span className="text-4xl font-extrabold text-white">
                        {plan.priceDisplay}
                      </span>
                      <span className="text-xs text-slate-400">/ 30 days</span>
                    </div>
                    <div className="text-xs text-sky-300 font-semibold mt-1">
                      {plan.perSlotDisplay} • Auto-renews monthly
                    </div>
                  </div>

                  <div className="p-3 rounded-xl bg-[#050811]/80 border border-blue-500/25 space-y-1.5 text-xs">
                    <div className="font-bold text-white">
                      • {plan.activeSlots} Concurrent Active Open{' '}
                      {plan.activeSlots === 1 ? 'Job' : 'Jobs'}
                    </div>
                    <div className="text-sky-300 font-semibold">
                      • {plan.monthlyHuntQuota} Autonomous AI External Hunts / mo
                    </div>
                    <div className="text-slate-400 text-[11px]">
                      Rotate new roles into open slots anytime a position fills.
                    </div>
                  </div>

                  <ul className="space-y-2 text-xs text-slate-200">
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
                      <span>100% Full AI Assessment, Applied Logic &amp; Interview Toolkit</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
                      <span>10x Company Hub + Candidate Rating Vault + Instant Email Alerts</span>
                    </li>
                    {plan.includesVerifiedBadge && (
                      <li className="flex items-start gap-2">
                        <CheckCircle2 className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
                        <span>Automatic Verified Employer Trust Badge</span>
                      </li>
                    )}
                    {plan.includesFeaturedGlow && (
                      <li className="flex items-start gap-2">
                        <CheckCircle2 className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
                        <span>Pinned Electric Cobalt Featured Placement in Search</span>
                      </li>
                    )}
                  </ul>
                </div>

                <button
                  type="button"
                  disabled={loadingPlan !== null}
                  onClick={() => void handleSubscribe(key)}
                  className={`w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl font-bold text-xs transition cursor-pointer ${
                    isPopular
                      ? 'cobalt-btn'
                      : 'bg-blue-950/70 hover:bg-blue-900/80 border border-blue-400/35 text-white'
                  }`}
                >
                  {loadingPlan === key ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <ArrowRight className="w-4 h-4" />
                  )}
                  {selectedCardId !== 'hosted'
                    ? `1-Click Activate (${plan.priceDisplay}/mo)`
                    : `Start ${plan.shortName}`}
                </button>
              </div>
            );
          })}

          {/* Tier 4: Custom Enterprise */}
          <div className="cobalt-card p-6 rounded-2xl flex flex-col justify-between space-y-6 border-sky-400/40">
            <div className="space-y-4">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-300">
                <Building2 className="w-4 h-4" />
                Custom Enterprise
              </div>
              <div>
                <div className="text-3xl font-extrabold text-white">Custom</div>
                <div className="text-xs text-sky-300 font-semibold mt-1">
                  16+ Active Slots • Multi-Location &amp; High-Volume
                </div>
              </div>

              <div className="p-3 rounded-xl bg-[#050811]/80 border border-blue-500/25 space-y-1.5 text-xs">
                <div className="font-bold text-white">• 16 to 250+ Concurrent Open Roles</div>
                <div className="text-sky-300 font-semibold">
                  • Custom High-Volume Autonomous AI Hunt Quota
                </div>
                <div className="text-slate-400 text-[11px]">
                  Tailored for multi-site employers, hospital networks, fleets &amp; RPO teams.
                </div>
              </div>

              <ul className="space-y-2 text-xs text-slate-200">
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
                  <span>Every AI Power Room tool + Dedicated SMS Hunt Number option</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
                  <span>Multi-brand Company Storefronts &amp; Custom SLA Onboarding</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
                  <span>Volume per-slot discounts &amp; consolidated monthly invoicing</span>
                </li>
              </ul>
            </div>

            <button
              type="button"
              onClick={() => {
                setEntSent(false);
                setEnterpriseOpen(true);
              }}
              className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 border border-sky-400/50 text-sky-300 font-bold text-xs transition cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              Request Custom Quote
            </button>
          </div>
        </div>

        {/* 100% Feature Parity Guarantee */}
        <section className="cobalt-card p-7 rounded-2xl space-y-5">
          <div>
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <Zap className="w-5 h-5 text-sky-400" />
              Included on Every Plan Starting at $99/mo (Zero Gated AI Tools)
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Full hiring automation from minute one—upgrade tiers only as you add more simultaneous
              open positions.
            </p>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {SHARED_PLAN_FEATURES.map((feat) => (
              <div
                key={feat}
                className="p-3.5 rounded-xl bg-[#050811]/85 border border-blue-500/20 flex items-start gap-2.5 text-xs text-slate-200"
              >
                <CheckCircle2 className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
                <span>{feat}</span>
              </div>
            ))}
          </div>
        </section>

        {/* Outbound XML Syndication Directory */}
        <section className="cobalt-card p-7 rounded-2xl space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-white flex items-center gap-2">
                <Globe className="w-5 h-5 text-sky-400" />
                Automatic Multi-Board Outbound Syndication Feeds
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                Every active job slot syndicates automatically to Google for Jobs and partner XML
                crawlers.
              </p>
            </div>
            <a
              href="/sitemap.xml"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs text-sky-300 hover:underline"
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
                  className="p-3.5 rounded-xl bg-[#050811]/90 border border-blue-500/20 hover:border-sky-400/50 transition block space-y-1"
                >
                  <div className="flex items-center justify-between text-xs font-semibold text-white">
                    <span>{partner.name}</span>
                    <ExternalLink className="w-3.5 h-3.5 text-sky-400" />
                  </div>
                  <p className="text-[11px] text-slate-400 truncate">{feedHref}</p>
                </a>
              );
            })}
          </div>
        </section>
      </main>

      {/* Custom Enterprise Quote Modal */}
      {enterpriseOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="cobalt-card-featured max-w-lg w-full rounded-2xl p-6 space-y-5 relative">
            <button
              type="button"
              onClick={() => setEnterpriseOpen(false)}
              className="absolute top-4 right-4 p-1.5 rounded-lg bg-slate-900 text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div>
              <span className="cobalt-pill text-[11px] font-bold px-2.5 py-1 rounded-full">
                Direct Executive Desk
              </span>
              <h3 className="text-xl font-extrabold text-white mt-2">
                Custom Enterprise Hiring Plan
              </h3>
              <p className="text-xs text-slate-300 mt-1">
                Need 16+ concurrent job slots, higher Autonomous AI Hunt volume, or multi-location
                company hubs? Tell us your target volume and our team is alerted immediately.
              </p>
            </div>

            {entSent ? (
              <div className="p-5 rounded-xl bg-blue-600/20 border border-sky-400/40 text-sky-200 text-sm space-y-3">
                <div className="flex items-center gap-2 font-bold text-white">
                  <CheckCircle2 className="w-5 h-5 text-sky-400" />
                  Enterprise Quote Request Received!
                </div>
                <p className="text-xs text-slate-200">
                  Our leadership team has been notified immediately and will reach out to{' '}
                  <strong>{entEmail}</strong> shortly with custom slot pricing.
                </p>
                <button
                  type="button"
                  onClick={() => setEnterpriseOpen(false)}
                  className="cobalt-btn px-4 py-2 rounded-xl text-xs font-bold cursor-pointer"
                >
                  Done
                </button>
              </div>
            ) : (
              <form onSubmit={handleEnterpriseSubmit} className="space-y-3.5">
                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-slate-300 mb-1">Company Name *</label>
                    <input
                      type="text"
                      required
                      value={entCompany}
                      onChange={(e) => setEntCompany(e.target.value)}
                      placeholder="Tri-State Fleet Group"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#050811] border border-blue-500/30 text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-300 mb-1">Your Name *</label>
                    <input
                      type="text"
                      required
                      value={entName}
                      onChange={(e) => setEntName(e.target.value)}
                      placeholder="Alex Rivera"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#050811] border border-blue-500/30 text-sm text-white"
                    />
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-slate-300 mb-1">Work Email *</label>
                    <input
                      type="email"
                      required
                      value={entEmail}
                      onChange={(e) => setEntEmail(e.target.value)}
                      placeholder="alex@company.com"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#050811] border border-blue-500/30 text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-300 mb-1">Direct Phone</label>
                    <input
                      type="tel"
                      value={entPhone}
                      onChange={(e) => setEntPhone(e.target.value)}
                      placeholder="(732) 555-0199"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#050811] border border-blue-500/30 text-sm text-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs text-slate-300 mb-1">
                    Target Monthly Active Job Slots
                  </label>
                  <select
                    value={entSlots}
                    onChange={(e) => setEntSlots(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#050811] border border-blue-500/30 text-sm text-white"
                  >
                    <option value="16–30 Active Job Slots">16–30 Concurrent Open Roles</option>
                    <option value="31–75 Active Job Slots">31–75 Concurrent Open Roles</option>
                    <option value="75–200+ Active Job Slots">75–200+ Concurrent Open Roles</option>
                    <option value="Multi-Client RPO / Staffing">
                      Multi-Location / Dedicated RPO Partnership
                    </option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs text-slate-300 mb-1">
                    Hiring Volume &amp; Autonomous Hunt Goals
                  </label>
                  <textarea
                    rows={3}
                    value={entNotes}
                    onChange={(e) => setEntNotes(e.target.value)}
                    placeholder="Key roles, locations, or custom integrations needed..."
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#050811] border border-blue-500/30 text-sm text-white"
                  />
                </div>

                <button
                  type="submit"
                  disabled={entSending}
                  className="cobalt-btn w-full py-3 rounded-xl font-bold text-xs inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  {entSending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  Send Custom Enterprise Request
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
