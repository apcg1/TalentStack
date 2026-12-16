'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  Briefcase,
  Building2,
  CheckCircle2,
  CreditCard,
  Loader2,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import {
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

const TIER_SUMMARIES: Record<SubscriptionPlanKey, string[]> = {
  single_post: [
    '1 Active Open Role (rotate anytime)',
    'Automated Candidate Vetting & Shortlisting',
    'Full Decision & Review Workspace',
  ],
  growth_5: [
    '5 Active Open Roles (rotate anytime)',
    'Expanded Talent Reach & Priority Matching',
    'Verified Employer Profile Badge',
  ],
  scale_15: [
    '15 Active Open Roles (rotate anytime)',
    'Maximum Network Visibility & Featured Placement',
    'Verified Badge + Priority Shortlist Delivery',
  ],
};

export default function PricingCheckoutClient({
  isSignedIn,
  activeSlots: initialSlots,
  openJobsUsed: initialUsed,
  subscriptionTier: initialTier,
  subscriptionStatus: initialStatus,
  currentPeriodEnd: initialPeriodEnd,
  checkoutSuccess,
  redirectReason,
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
  const attemptMapRef = useRef<Record<string, string>>({});

  function getAttemptId(planKey: SubscriptionPlanKey): string {
    const composite = `${planKey}:${selectedCardId}`;
    if (!attemptMapRef.current[composite]) {
      attemptMapRef.current[composite] = crypto.randomUUID();
    }
    return attemptMapRef.current[composite];
  }

  function rotateAttemptId(planKey: SubscriptionPlanKey) {
    const composite = `${planKey}:${selectedCardId}`;
    attemptMapRef.current[composite] = crypto.randomUUID();
  }

  // Enterprise Custom Quote Modal
  const [enterpriseOpen, setEnterpriseOpen] = useState(false);
  const [entCompany, setEntCompany] = useState('');
  const [entName, setEntName] = useState('');
  const [entEmail, setEntEmail] = useState('');
  const [entPhone, setEntPhone] = useState('');
  const [entSlots, setEntSlots] = useState('16–30 Active Slots');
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
          body: JSON.stringify({ planKey, cardId: selectedCardId, attemptId: getAttemptId(planKey) }),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          activeSlots?: number;
          currentPeriodEnd?: string;
          error?: string;
          code?: string;
        };
        if (!res.ok || !data.ok) {
          if (data.code === 'PAYMENT_DECLINED' || res.status === 400 || res.status === 502) {
            rotateAttemptId(planKey);
          }
          throw new Error(data.error || 'Card charge declined.');
        }
        rotateAttemptId(planKey);

        setSlots(data.activeSlots || SUBSCRIPTION_PLANS[planKey].activeSlots);
        setTier(planKey);
        setStatus('active');
        setPeriodEnd(data.currentPeriodEnd || null);
        setInstantSuccess(
          `${SUBSCRIPTION_PLANS[planKey].shortName} plan activated. Your ${SUBSCRIPTION_PLANS[planKey].activeSlots} active slot(s) are ready.`
        );
        setLoadingPlan(null);
        return;
      }

      const res = await fetch('/api/billing/square-checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ planKey, attemptId: getAttemptId(planKey) }),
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
  const uniformButtonClass =
    'w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl font-bold text-xs bg-[#162754] hover:bg-[#1e3570] border border-blue-400/40 hover:border-sky-300/60 text-white transition cursor-pointer';

  return (
    <div className="min-h-screen power-room-bg text-slate-100">
      <main className="max-w-6xl mx-auto px-6 py-14 space-y-12">
        {/* Redirect Notice */}
        {redirectReason && (
          <div className="p-4 rounded-2xl bg-amber-500/15 border border-amber-400/45 text-amber-100 text-sm flex items-center gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-300 shrink-0" />
            <span>
              {redirectReason === 'no_slots'
                ? `All ${slots} active job slot(s) on your plan are currently in use. Select a higher tier below or close a filled role in your workspace.`
                : 'Select a 30-day hiring plan below to publish your role and start receiving vetted candidates.'}
            </span>
          </div>
        )}

        {/* Minimal, Results-Focused Hero */}
        <div className="text-center max-w-2xl mx-auto space-y-3">
          <div className="cobalt-pill inline-flex items-center gap-2 px-3.5 py-1 rounded-full text-xs font-bold">
            Simple 30-Day Plans • Full Platform Access on Every Tier
          </div>
          <h1 className="text-4xl md:text-5xl font-extrabold tracking-tight text-white">
            Built for hiring results.
          </h1>
          <p className="text-base text-slate-200">
            Every plan includes our complete hiring system. Choose how many active roles you want
            running at once.
          </p>
        </div>

        {/* Employer Active Slot & Card Bar */}
        {isSignedIn && (
          <div className="cobalt-card p-5 rounded-2xl flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="text-xs uppercase tracking-wider text-sky-300 font-bold">
                Current Plan &amp; Slot Capacity
              </div>
              <div className="text-base font-bold text-white">
                {status === 'active' && slots > 0 ? (
                  <span>
                    <strong className="text-sky-300">
                      {usedSlots} / {slots}
                    </strong>{' '}
                    Active Slots in Use ({tier.replace('_', ' ').toUpperCase()})
                    {periodEnd && (
                      <span className="text-xs text-slate-300 font-normal ml-2">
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
                  <span className="text-slate-200">No active 30-day plan selected yet</span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <select
                value={selectedCardId}
                onChange={(e) => setSelectedCardId(e.target.value)}
                aria-label="Payment method"
                className="px-3.5 py-2.5 rounded-xl bg-[#060b19] border border-blue-400/35 text-xs text-white"
              >
                {cards.map((c) => (
                  <option key={c.id} value={c.id}>
                    Card on File: {c.cardBrand} •••• {c.last4}
                    {c.isDefault ? ' (Default)' : ''}
                  </option>
                ))}
                <option value="hosted">Square Checkout (New Card)</option>
              </select>

              <Link
                href="/settings/billing"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#0c142c] border border-blue-400/35 hover:border-sky-300 text-white font-bold text-xs transition"
              >
                <CreditCard className="w-3.5 h-3.5 text-sky-300" />
                {cards.length > 0 ? 'Manage Cards' : 'Save Card'}
              </Link>

              {slots > usedSlots && (
                <Link
                  href="/post-job"
                  className="cobalt-btn inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl font-bold text-xs"
                >
                  <Sparkles className="w-4 h-4" />
                  Post a Job
                </Link>
              )}
            </div>
          </div>
        )}

        {(checkoutSuccess || instantSuccess) && (
          <div className="p-4 rounded-2xl bg-blue-600/20 border border-sky-400/45 text-white text-sm flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="w-5 h-5 text-sky-300 shrink-0" />
              <span>{instantSuccess || 'Payment confirmed! Your active slots are ready.'}</span>
            </div>
            <Link
              href="/post-job"
              className="cobalt-btn px-4 py-2 rounded-xl text-xs font-bold shrink-0"
            >
              Post a Role &rarr;
            </Link>
          </div>
        )}

        {error && (
          <div className="p-4 rounded-2xl bg-red-500/15 border border-red-400/40 text-red-100 text-xs">
            {error}
          </div>
        )}

        {/* 4 Uniform Plan Cards (All Buttons Identical Visual Weight — No Extra Glow on Growth) */}
        <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-5 items-stretch">
          {planOrder.map((key) => {
            const plan = SUBSCRIPTION_PLANS[key];
            return (
              <div
                key={key}
                className="cobalt-card p-6 rounded-2xl flex flex-col justify-between space-y-6"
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
                      <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-blue-600/30 border border-sky-400/40 text-sky-200">
                        {plan.savingsBadge}
                      </span>
                    )}
                  </div>

                  <div>
                    <div className="flex items-baseline gap-1">
                      <span className="text-4xl font-extrabold text-white">
                        {plan.priceDisplay}
                      </span>
                      <span className="text-xs text-slate-300">/ 30 days</span>
                    </div>
                    <div className="text-xs text-sky-200 font-semibold mt-1">
                      {plan.perSlotDisplay} • Monthly recurring
                    </div>
                  </div>

                  <ul className="space-y-2.5 text-xs text-slate-100 pt-2 border-t border-blue-400/20">
                    {TIER_SUMMARIES[key].map((line) => (
                      <li key={line} className="flex items-start gap-2">
                        <CheckCircle2 className="w-4 h-4 text-sky-300 shrink-0 mt-0.5" />
                        <span>{line}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  disabled={loadingPlan !== null}
                  onClick={() => void handleSubscribe(key)}
                  className={uniformButtonClass}
                >
                  {loadingPlan === key ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <ArrowRight className="w-4 h-4 text-sky-300" />
                  )}
                  {selectedCardId !== 'hosted'
                    ? `Select ${plan.shortName} (${plan.priceDisplay})`
                    : `Select ${plan.shortName}`}
                </button>
              </div>
            );
          })}

          {/* Tier 4: Custom Enterprise */}
          <div className="cobalt-card p-6 rounded-2xl flex flex-col justify-between space-y-6">
            <div className="space-y-4">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-300">
                <Building2 className="w-4 h-4" />
                Enterprise
              </div>

              <div>
                <div className="text-4xl font-extrabold text-white">Custom</div>
                <div className="text-xs text-sky-200 font-semibold mt-1">
                  16+ Active Job Slots
                </div>
              </div>

              <ul className="space-y-2.5 text-xs text-slate-100 pt-2 border-t border-blue-400/20">
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-sky-300 shrink-0 mt-0.5" />
                  <span>Custom High-Volume Role Capacity</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-sky-300 shrink-0 mt-0.5" />
                  <span>Multi-Location Team &amp; Brand Support</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-sky-300 shrink-0 mt-0.5" />
                  <span>Dedicated Account Setup &amp; Billing</span>
                </li>
              </ul>
            </div>

            <button
              type="button"
              onClick={() => {
                setEntSent(false);
                setEnterpriseOpen(true);
              }}
              className={uniformButtonClass}
            >
              <Send className="w-3.5 h-3.5 text-sky-300" />
              Contact for Enterprise
            </button>
          </div>
        </div>
        {/* ROSCA Auto-Renewal, Cancellation & Intermediary Legal Disclosure */}
        <div className="cobalt-card p-5 rounded-2xl text-xs text-slate-300 leading-relaxed space-y-1.5">
          <div className="font-bold text-slate-100">
            30-Day Recurring Billing, Cancellation &amp; Platform Terms Disclosure
          </div>
          <p>
            By selecting a 30-day plan above, you authorize TalentStack (via Square, Inc.) to
            charge the displayed plan amount today and automatically every 30 days thereafter to
            your payment method until you cancel. Cancel auto-renewal anytime before your next
            billing date in{' '}
            <Link href="/settings/billing" className="text-sky-300 font-semibold hover:underline">
              Billing &amp; Preferences
            </Link>
            . Activated 30-day cycles are non-refundable once job slots are provisioned, and
            TalentStack operates strictly as a software platform without guaranteeing specific
            applicant volume or hires. Full details in our{' '}
            <Link href="/terms#billing" className="text-sky-300 font-semibold hover:underline">
              Terms of Service
            </Link>{' '}
            and{' '}
            <Link href="/privacy" className="text-sky-300 font-semibold hover:underline">
              Privacy Policy
            </Link>
            .
          </p>
        </div>
      </main>

      {/* Custom Enterprise Modal */}
      {enterpriseOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="cobalt-card-featured max-w-lg w-full rounded-2xl p-6 space-y-5 relative">
            <button
              type="button"
              onClick={() => setEnterpriseOpen(false)}
              className="absolute top-4 right-4 p-1.5 rounded-lg bg-[#060b19] text-slate-200 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div>
              <span className="cobalt-pill text-[11px] font-bold px-2.5 py-1 rounded-full">
                Enterprise Hiring
              </span>
              <h3 className="text-xl font-extrabold text-white mt-2">
                Request a Custom Plan
              </h3>
              <p className="text-xs text-slate-200 mt-1">
                Share your hiring volume and our team will follow up directly with custom pricing.
              </p>
            </div>

            {entSent ? (
              <div className="p-5 rounded-xl bg-blue-600/20 border border-sky-400/45 text-white text-sm space-y-3">
                <div className="flex items-center gap-2 font-bold">
                  <CheckCircle2 className="w-5 h-5 text-sky-300" />
                  Request Received
                </div>
                <p className="text-xs text-slate-200">
                  We have notified our team and will reach out to <strong>{entEmail}</strong>{' '}
                  shortly.
                </p>
                <button
                  type="button"
                  onClick={() => setEnterpriseOpen(false)}
                  className="cobalt-btn px-4 py-2 rounded-xl text-xs font-bold cursor-pointer"
                >
                  Close
                </button>
              </div>
            ) : (
              <form onSubmit={handleEnterpriseSubmit} className="space-y-3.5">
                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-200 mb-1">
                      Company Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={entCompany}
                      onChange={(e) => setEntCompany(e.target.value)}
                      placeholder="Tri-State Group"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#060b19] border border-blue-400/35 text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-200 mb-1">
                      Your Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={entName}
                      onChange={(e) => setEntName(e.target.value)}
                      placeholder="Alex Rivera"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#060b19] border border-blue-400/35 text-sm text-white"
                    />
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-200 mb-1">
                      Work Email *
                    </label>
                    <input
                      type="email"
                      required
                      value={entEmail}
                      onChange={(e) => setEntEmail(e.target.value)}
                      placeholder="alex@company.com"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#060b19] border border-blue-400/35 text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-200 mb-1">
                      Direct Phone
                    </label>
                    <input
                      type="tel"
                      value={entPhone}
                      onChange={(e) => setEntPhone(e.target.value)}
                      placeholder="(732) 555-0199"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#060b19] border border-blue-400/35 text-sm text-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-200 mb-1">
                    Active Open Roles Needed
                  </label>
                  <select
                    value={entSlots}
                    onChange={(e) => setEntSlots(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#060b19] border border-blue-400/35 text-sm text-white"
                  >
                    <option value="16–30 Active Slots">16–30 Open Roles</option>
                    <option value="31–75 Active Slots">31–75 Open Roles</option>
                    <option value="75+ Active Slots">75+ Open Roles</option>
                    <option value="Multi-Location Organization">Multi-Location Organization</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-200 mb-1">
                    Notes (Optional)
                  </label>
                  <textarea
                    rows={3}
                    value={entNotes}
                    onChange={(e) => setEntNotes(e.target.value)}
                    placeholder="Timeline or hiring goals..."
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#060b19] border border-blue-400/35 text-sm text-white"
                  />
                </div>

                <button
                  type="submit"
                  disabled={entSending}
                  className="cobalt-btn w-full py-3 rounded-xl font-bold text-xs inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  {entSending ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                  Submit Request
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
