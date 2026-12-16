'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  DollarSign,
  Loader2,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import type { SubscriptionPlanKey } from '@/lib/billing/plans';

interface StoredCard {
  id: string;
  cardBrand: string;
  last4: string;
  expMonth: number;
  expYear: number;
  cardholderName: string;
  isDefault: boolean;
}

interface OrderRecord {
  id: string;
  plan_key: string;
  slots_granted: number;
  amount_cents: number;
  is_renewal: boolean;
  status: string;
  created_at: string;
}

interface SquareCardInstance {
  attach: (el: HTMLElement | string) => Promise<void>;
  tokenize: (
    details?: Record<string, unknown>
  ) => Promise<{ status: string; token?: string; errors?: Array<{ message?: string }> }>;
  destroy: () => Promise<void>;
}

interface SquareGlobal {
  payments: (appId: string, locationId: string) => { card: () => Promise<SquareCardInstance> };
}

const PLAN_NAMES: Record<string, string> = {
  single_post: 'Single Job Slot ($99 / 30 days)',
  growth_5: 'Growth 5-Slot Pack ($349 / 30 days)',
  scale_15: 'Scale 15-Slot Pack ($799 / 30 days)',
};

export default function BillingSettingsPage() {
  const [loading, setLoading] = useState(true);
  const [sdkConfig, setSdkConfig] = useState<{
    applicationId: string;
    locationId: string;
    environment: string;
  } | null>(null);

  const [cards, setCards] = useState<StoredCard[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [tier, setTier] = useState('none');
  const [subStatus, setSubStatus] = useState('inactive');
  const [activeSlots, setActiveSlots] = useState(0);
  const [openJobsUsed, setOpenJobsUsed] = useState(0);
  const [periodEnd, setPeriodEnd] = useState<string | null>(null);
  const [graceUntil, setGraceUntil] = useState<string | null>(null);
  const [huntQuota, setHuntQuota] = useState(0);
  const [huntsUsed, setHuntsUsed] = useState(0);

  const [billingCompany, setBillingCompany] = useState('');
  const [billingEmail, setBillingEmail] = useState('');
  const [billingPostalCode, setBillingPostalCode] = useState('');
  const [schedulingUrl, setSchedulingUrl] = useState('');
  const [autoRenew, setAutoRenew] = useState(true);

  const [cardholderName, setCardholderName] = useState('');
  const [cardPostalCode, setCardPostalCode] = useState('');
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [sdkReady, setSdkReady] = useState(false);
  const [savingCard, setSavingCard] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [retryingRenewal, setRetryingRenewal] = useState(false);
  const [busyCardId, setBusyCardId] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const cardContainerRef = useRef<HTMLDivElement | null>(null);
  const cardInstanceRef = useRef<SquareCardInstance | null>(null);

  const loadBilling = useCallback(async () => {
    setError('');
    try {
      const res = await fetch('/api/billing/cards', { cache: 'no-store' });
      if (res.status === 401) {
        window.location.href = '/login?next=/settings/billing';
        return;
      }
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load billing account.');

      setSdkConfig(data.sdk);
      setCards(data.cards || []);
      setOrders(data.orders || []);
      setTier(data.account.subscriptionTier);
      setSubStatus(data.account.subscriptionStatus);
      setActiveSlots(data.account.activeJobSlots);
      setOpenJobsUsed(data.account.openJobsUsed);
      setPeriodEnd(data.account.currentPeriodEnd);
      setGraceUntil(data.account.gracePeriodUntil);
      setHuntQuota(data.account.monthlyHuntQuota);
      setHuntsUsed(data.account.huntsUsedThisPeriod);
      setBillingCompany(data.account.billingCompany);
      setBillingEmail(data.account.billingEmail);
      setBillingPostalCode(data.account.billingPostalCode);
      setCardPostalCode((prev) => prev || data.account.billingPostalCode);
      setSchedulingUrl(data.account.schedulingUrl || '');
      setAutoRenew(Boolean(data.account.autoRenew));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load billing.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadBilling();
  }, [loadBilling]);

  useEffect(() => {
    if (!sdkConfig?.applicationId || !sdkConfig?.locationId) return;
    let cancelled = false;
    const scriptSrc =
      sdkConfig.environment === 'production'
        ? 'https://web.squarecdn.com/v1/square.js'
        : 'https://sandbox.web.squarecdn.com/v1/square.js';

    async function mountCard() {
      const sq = (window as unknown as { Square?: SquareGlobal }).Square;
      if (!sq || !cardContainerRef.current || cancelled) return;
      try {
        if (cardInstanceRef.current) {
          await cardInstanceRef.current.destroy();
          cardInstanceRef.current = null;
        }
        cardContainerRef.current.innerHTML = '';
        const payments = sq.payments(sdkConfig!.applicationId, sdkConfig!.locationId);
        const card = await payments.card();
        if (cancelled || !cardContainerRef.current) {
          await card.destroy();
          return;
        }
        await card.attach(cardContainerRef.current);
        cardInstanceRef.current = card;
        setSdkReady(true);
      } catch (e: unknown) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : 'Square card form failed to initialize.');
        }
      }
    }

    const existing = document.querySelector(`script[src="${scriptSrc}"]`);
    if (existing) {
      if ((window as unknown as { Square?: SquareGlobal }).Square) void mountCard();
      else existing.addEventListener('load', () => void mountCard(), { once: true });
    } else {
      const script = document.createElement('script');
      script.src = scriptSrc;
      script.async = true;
      script.onload = () => void mountCard();
      document.head.appendChild(script);
    }

    return () => {
      cancelled = true;
      if (cardInstanceRef.current) {
        void cardInstanceRef.current.destroy();
        cardInstanceRef.current = null;
      }
    };
  }, [sdkConfig]);

  async function handleSaveCard(e: React.FormEvent) {
    e.preventDefault();
    setMessage('');
    setError('');
    if (!consentAccepted) {
      setError('Check the authorization box to save your card on file.');
      return;
    }
    if (!cardInstanceRef.current) {
      setError('Card form not ready yet.');
      return;
    }

    setSavingCard(true);
    try {
      const parts = cardholderName.trim().split(/\s+/);
      const tokenRes = await cardInstanceRef.current.tokenize({
        intent: 'STORE',
        customerInitiated: true,
        sellerKeyedIn: false,
        billingContact: {
          givenName: parts[0] || 'Employer',
          familyName: parts.slice(1).join(' ') || 'Account',
          email: billingEmail || undefined,
          postalCode: cardPostalCode.trim() || undefined,
          countryCode: 'US',
        },
      });

      if (tokenRes.status !== 'OK' || !tokenRes.token) {
        throw new Error(tokenRes.errors?.[0]?.message || 'Check card details and ZIP.');
      }

      const res = await fetch('/api/billing/cards', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'store_card',
          sourceId: tokenRes.token,
          cardholderName: cardholderName.trim(),
          postalCode: cardPostalCode.trim(),
          consentAccepted: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to vault card.');

      setCardholderName('');
      setConsentAccepted(false);
      setMessage('Card securely stored on file with Square and set as default for 30-day billing.');
      await loadBilling();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Card save failed.');
    } finally {
      setSavingCard(false);
    }
  }

  async function handleRetryPastDue() {
    if (!(tier in PLAN_NAMES)) return;
    setRetryingRenewal(true);
    setError('');
    setMessage('');
    try {
      const res = await fetch('/api/billing/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ planKey: tier as SubscriptionPlanKey }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Renewal retry declined.');
      setMessage('Subscription renewed! Your 30-day cycle and open job slots are fully active.');
      await loadBilling();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Retry failed.');
    } finally {
      setRetryingRenewal(false);
    }
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSavingSettings(true);
    setError('');
    setMessage('');
    try {
      const res = await fetch('/api/billing/cards', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'update_settings',
          billingCompany,
          billingEmail,
          billingPostalCode,
          autoRenew,
          schedulingUrl,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Unable to save settings.');
      setMessage('Billing & interview scheduling preferences saved.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSavingSettings(false);
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen power-room-bg flex items-center justify-center">
        <Loader2 className="w-7 h-7 animate-spin text-sky-400" />
      </div>
    );
  }

  return (
    <div className="min-h-screen power-room-bg text-slate-100">
      <main className="max-w-5xl mx-auto px-6 py-12 space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-blue-500/25 pb-6">
          <div>
            <h1 className="text-3xl font-extrabold text-white flex items-center gap-2.5">
              <CreditCard className="w-7 h-7 text-sky-400" />
              30-Day Subscription, Cards &amp; Hiring Settings
            </h1>
            <p className="text-sm text-slate-300 mt-1">
              Manage your vaulted Square Card on File, active job slot usage, interview booking link,
              and receipts.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <Link
              href="/pricing"
              className="cobalt-btn inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl font-semibold text-xs"
            >
              <DollarSign className="w-4 h-4" />
              Change / Upgrade Plan
            </Link>
            <Link
              href="/post-job"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-900 border border-blue-500/30 text-white font-semibold text-xs"
            >
              <Sparkles className="w-4 h-4 text-sky-400" />
              Post a Job
            </Link>
          </div>
        </div>

        {/* Past Due 3-Day Grace Alert */}
        {subStatus === 'past_due' && (
          <div className="p-5 rounded-2xl bg-amber-500/15 border border-amber-400/50 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
              <div className="text-xs text-amber-100 space-y-1">
                <div className="font-bold text-sm text-white">
                  Renewal Payment Declined — 3-Day Grace Period Active
                </div>
                <p>
                  Your open jobs remain live until{' '}
                  {graceUntil ? new Date(graceUntil).toLocaleDateString() : 'grace deadline'}. Save
                  an updated default card below and click Retry Renewal Now.
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={retryingRenewal}
              onClick={() => void handleRetryPastDue()}
              className="cobalt-btn px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              {retryingRenewal ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <RefreshCw className="w-4 h-4" />
              )}
              Retry Renewal Now
            </button>
          </div>
        )}

        {/* Active Subscription Telemetry */}
        <div className="cobalt-card p-6 rounded-2xl grid sm:grid-cols-3 gap-6">
          <div>
            <div className="text-xs uppercase tracking-wider text-sky-300 font-semibold">
              Current 30-Day Plan
            </div>
            <div className="text-lg font-extrabold text-white mt-1">
              {PLAN_NAMES[tier] || 'No Active Plan'}
            </div>
            <div className="text-xs text-slate-400 mt-0.5">
              Status:{' '}
              <span className={subStatus === 'active' ? 'text-sky-300 font-semibold' : 'text-amber-300'}>
                {subStatus.toUpperCase()}
              </span>
              {periodEnd && ` • Next bill ${new Date(periodEnd).toLocaleDateString()}`}
            </div>
          </div>

          <div>
            <div className="text-xs uppercase tracking-wider text-sky-300 font-semibold">
              Concurrent Active Job Slots
            </div>
            <div className="text-2xl font-extrabold text-white mt-1">
              {openJobsUsed} <span className="text-slate-400 text-base">/ {activeSlots} used</span>
            </div>
            <div className="text-xs text-slate-400 mt-0.5">
              Close filled roles anytime to rotate in new postings.
            </div>
          </div>

          <div>
            <div className="text-xs uppercase tracking-wider text-sky-300 font-semibold">
              Autonomous AI External Hunts
            </div>
            <div className="text-2xl font-extrabold text-white mt-1">
              {huntsUsed} <span className="text-slate-400 text-base">/ {huntQuota} this cycle</span>
            </div>
            <div className="text-xs text-slate-400 mt-0.5">
              Internal Talent Pool matches are unlimited.
            </div>
          </div>
        </div>

        {message && (
          <div className="p-4 rounded-xl bg-blue-600/20 border border-sky-400/40 text-sky-200 text-xs flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-sky-400 shrink-0" />
            <span>{message}</span>
          </div>
        )}
        {error && (
          <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs">
            {error}
          </div>
        )}

        <div className="grid lg:grid-cols-2 gap-8">
          {/* Left: Stored Cards + Vault Form */}
          <section className="space-y-6">
            <div className="cobalt-card p-6 rounded-2xl space-y-4">
              <h2 className="text-lg font-bold text-white">Saved Cards on File</h2>
              {cards.length === 0 ? (
                <p className="text-xs text-slate-400">
                  No cards saved on file yet. Vault a card below for 1-click subscriptions and
                  seamless 30-day recurring renewals.
                </p>
              ) : (
                <div className="space-y-3">
                  {cards.map((card) => (
                    <div
                      key={card.id}
                      className="p-4 rounded-xl bg-[#050811] border border-blue-500/25 flex items-center justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-center gap-2 text-sm font-bold text-white">
                          <span>
                            {card.cardBrand} •••• {card.last4}
                          </span>
                          {card.isDefault && (
                            <span className="cobalt-pill text-[10px] px-2 py-0.5 rounded-full font-semibold">
                              Default Auto-Pay
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-400 mt-0.5">
                          Expires {String(card.expMonth).padStart(2, '0')}/{card.expYear}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        {!card.isDefault && (
                          <button
                            type="button"
                            disabled={busyCardId === card.id}
                            onClick={async () => {
                              setBusyCardId(card.id);
                              await fetch('/api/billing/cards', {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ action: 'set_default', cardId: card.id }),
                              });
                              await loadBilling();
                              setBusyCardId(null);
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-blue-500/30 text-xs text-sky-300 cursor-pointer"
                          >
                            Set Default
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busyCardId === card.id}
                          onClick={async () => {
                            setBusyCardId(card.id);
                            await fetch(`/api/billing/cards?cardId=${encodeURIComponent(card.id)}`, {
                              method: 'DELETE',
                            });
                            await loadBilling();
                            setBusyCardId(null);
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-red-500/30 text-xs text-red-300 cursor-pointer"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <form onSubmit={handleSaveCard} className="cobalt-card p-6 rounded-2xl space-y-4">
              <h2 className="text-lg font-bold text-white">Vault a New Card on File</h2>
              {!sdkConfig?.applicationId ? (
                <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-xs">
                  Add <strong>SQUARE_APPLICATION_ID</strong> in Cloudflare Variables and Secrets to
                  display the embedded Square Card-on-File vault form.
                </div>
              ) : (
                <>
                  <div className="grid sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs text-slate-300 mb-1">Cardholder Name</label>
                      <input
                        type="text"
                        required
                        value={cardholderName}
                        onChange={(e) => setCardholderName(e.target.value)}
                        placeholder="Jane Smith"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#050811] border border-blue-500/30 text-sm text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-300 mb-1">Billing ZIP Code</label>
                      <input
                        type="text"
                        required
                        value={cardPostalCode}
                        onChange={(e) => setCardPostalCode(e.target.value)}
                        placeholder="07066"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#050811] border border-blue-500/30 text-sm text-white"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs text-slate-300 mb-1.5">
                      Encrypted Card Input (Square PCI Vault)
                    </label>
                    <div
                      ref={cardContainerRef}
                      className="p-3 rounded-xl bg-white text-slate-900 min-h-[52px]"
                    />
                  </div>

                  <label className="flex items-start gap-2.5 text-xs text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={consentAccepted}
                      onChange={(e) => setConsentAccepted(e.target.checked)}
                      className="mt-0.5"
                    />
                    <span>
                      I authorize TalentStack to store this card on file with Square and charge my
                      selected 30-day recurring subscription until canceled.
                    </span>
                  </label>

                  <button
                    type="submit"
                    disabled={!sdkReady || savingCard}
                    className="cobalt-btn w-full py-3 rounded-xl font-bold text-xs inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {savingCard && <Loader2 className="w-4 h-4 animate-spin" />}
                    Save Card on File
                  </button>
                </>
              )}
            </form>
          </section>

          {/* Right: Billing & Scheduling Settings + Receipts */}
          <section className="space-y-6">
            <form onSubmit={handleSaveSettings} className="cobalt-card p-6 rounded-2xl space-y-4">
              <h2 className="text-lg font-bold text-white">
                Billing Profile &amp; Interview Booking Link
              </h2>
              <div>
                <label className="block text-xs text-slate-300 mb-1">
                  Company Legal / Receipt Name
                </label>
                <input
                  type="text"
                  value={billingCompany}
                  onChange={(e) => setBillingCompany(e.target.value)}
                  placeholder="Acme Logistics LLC"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#050811] border border-blue-500/30 text-sm text-white"
                />
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">
                    Applicant Alert &amp; Receipt Email
                  </label>
                  <input
                    type="email"
                    value={billingEmail}
                    onChange={(e) => setBillingEmail(e.target.value)}
                    placeholder="hiring@company.com"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#050811] border border-blue-500/30 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Billing ZIP</label>
                  <input
                    type="text"
                    value={billingPostalCode}
                    onChange={(e) => setBillingPostalCode(e.target.value)}
                    placeholder="07066"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#050811] border border-blue-500/30 text-sm text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-slate-300 mb-1">
                  1-Click Interview Booking URL (Calendly, Cal.com, Google Schedule)
                </label>
                <input
                  type="url"
                  value={schedulingUrl}
                  onChange={(e) => setSchedulingUrl(e.target.value)}
                  placeholder="https://calendly.com/your-team/15min-screen"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#050811] border border-blue-500/30 text-sm text-white"
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  Automatically inserted when you send a 1-click Interview Invite from the Candidate
                  Vault.
                </p>
              </div>

              <label className="flex items-start gap-2.5 text-xs text-slate-300 pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoRenew}
                  onChange={(e) => setAutoRenew(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  Keep my 30-day subscription active with automatic monthly renewal on my default
                  Card on File (uncheck anytime to stop at period end).
                </span>
              </label>

              <button
                type="submit"
                disabled={savingSettings}
                className="px-5 py-2.5 rounded-xl bg-blue-950/80 hover:bg-blue-900 border border-blue-400/35 text-white font-semibold text-xs inline-flex items-center gap-2 cursor-pointer"
              >
                {savingSettings && <Loader2 className="w-4 h-4 animate-spin" />}
                Save Preferences
              </button>
            </form>

            <div className="cobalt-card p-6 rounded-2xl space-y-4">
              <h2 className="text-lg font-bold text-white">Subscription &amp; Order History</h2>
              {orders.length === 0 ? (
                <p className="text-xs text-slate-400">No subscription charges yet.</p>
              ) : (
                <div className="space-y-2.5">
                  {orders.map((ord) => (
                    <div
                      key={ord.id}
                      className="p-3.5 rounded-xl bg-[#050811] border border-blue-500/20 flex items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <div className="font-semibold text-white">
                          {PLAN_NAMES[ord.plan_key] || ord.plan_key}
                          {ord.is_renewal ? ' (Auto-Renewal)' : ''}
                        </div>
                        <div className="text-slate-400">
                          {new Date(ord.created_at).toLocaleDateString()}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-bold text-white">
                          ${(ord.amount_cents / 100).toFixed(2)}
                        </div>
                        <div className={ord.status === 'completed' ? 'text-sky-400' : 'text-amber-300'}>
                          {ord.status}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
