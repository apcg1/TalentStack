'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  DollarSign,
  Loader2,
  Sparkles,
} from 'lucide-react';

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
  credits_granted: number;
  amount_cents: number;
  status: string;
  created_at: string;
}

interface BillingResponse {
  sdk: {
    applicationId: string;
    locationId: string;
    environment: string;
  };
  account: {
    email: string;
    jobCredits: number;
    unlimitedUntil: string | null;
    billingCompany: string;
    billingEmail: string;
    billingPostalCode: string;
    autoRenewUnlimited: boolean;
  };
  cards: StoredCard[];
  orders: OrderRecord[];
  error?: string;
}

interface SquareTokenResult {
  status: string;
  token?: string;
  errors?: Array<{ message?: string }>;
}

interface SquareCardInstance {
  attach: (selectorOrEl: HTMLElement | string) => Promise<void>;
  tokenize: (verificationDetails?: Record<string, unknown>) => Promise<SquareTokenResult>;
  destroy: () => Promise<void>;
}

interface SquarePaymentsInstance {
  card: () => Promise<SquareCardInstance>;
}

interface SquareGlobal {
  payments: (appId: string, locationId: string) => SquarePaymentsInstance;
}

const PLAN_LABELS: Record<string, string> = {
  single_post: 'Single Featured Job Credit',
  five_pack: '5-Job Growth Bundle',
  unlimited_monthly: '30-Day Unlimited Pro Pass',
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
  const [jobCredits, setJobCredits] = useState(0);
  const [unlimitedUntil, setUnlimitedUntil] = useState<string | null>(null);

  // Billing profile state
  const [billingCompany, setBillingCompany] = useState('');
  const [billingEmail, setBillingEmail] = useState('');
  const [billingPostalCode, setBillingPostalCode] = useState('');
  const [autoRenewUnlimited, setAutoRenewUnlimited] = useState(false);

  // New card form state
  const [cardholderName, setCardholderName] = useState('');
  const [cardPostalCode, setCardPostalCode] = useState('');
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [sdkReady, setSdkReady] = useState(false);
  const [savingCard, setSavingCard] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [busyCardId, setBusyCardId] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const cardContainerRef = useRef<HTMLDivElement | null>(null);
  const cardInstanceRef = useRef<SquareCardInstance | null>(null);

  const loadBillingData = useCallback(async () => {
    setError('');
    try {
      const res = await fetch('/api/billing/cards', { cache: 'no-store' });
      if (res.status === 401) {
        window.location.href = '/login';
        return;
      }
      const data = (await res.json()) as BillingResponse;
      if (!res.ok) {
        throw new Error(data.error || 'Failed to load billing settings.');
      }

      setSdkConfig(data.sdk);
      setCards(data.cards || []);
      setOrders(data.orders || []);
      setJobCredits(data.account.jobCredits);
      setUnlimitedUntil(data.account.unlimitedUntil);
      setBillingCompany(data.account.billingCompany);
      setBillingEmail(data.account.billingEmail);
      setBillingPostalCode(data.account.billingPostalCode);
      setCardPostalCode((prev) => prev || data.account.billingPostalCode);
      setAutoRenewUnlimited(data.account.autoRenewUnlimited);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load billing account.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadBillingData();
  }, [loadBillingData]);

  // Load Square Web Payments SDK and mount Card iframe
  useEffect(() => {
    if (!sdkConfig?.applicationId || !sdkConfig?.locationId) return;

    let cancelled = false;
    const scriptSrc =
      sdkConfig.environment === 'production'
        ? 'https://web.squarecdn.com/v1/square.js'
        : 'https://sandbox.web.squarecdn.com/v1/square.js';

    async function mountSquareCard() {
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
          setError(
            e instanceof Error
              ? `Square card form error: ${e.message}`
              : 'Could not initialize Square card form.'
          );
        }
      }
    }

    const existingScript = document.querySelector(`script[src="${scriptSrc}"]`);
    if (existingScript) {
      if ((window as unknown as { Square?: SquareGlobal }).Square) {
        void mountSquareCard();
      } else {
        existingScript.addEventListener('load', () => void mountSquareCard(), { once: true });
      }
    } else {
      const script = document.createElement('script');
      script.src = scriptSrc;
      script.async = true;
      script.onload = () => void mountSquareCard();
      script.onerror = () => {
        if (!cancelled) setError('Failed to load Square Web Payments SDK.');
      };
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
      setError('Please check the authorization box to store your card on file.');
      return;
    }

    if (!cardInstanceRef.current) {
      setError('Card form is still loading. Check SQUARE_APPLICATION_ID if it does not appear.');
      return;
    }

    setSavingCard(true);
    try {
      const nameParts = cardholderName.trim().split(/\s+/);
      const givenName = nameParts[0] || 'Employer';
      const familyName = nameParts.slice(1).join(' ') || 'Account';

      const tokenResult = await cardInstanceRef.current.tokenize({
        intent: 'STORE',
        customerInitiated: true,
        sellerKeyedIn: false,
        billingContact: {
          givenName,
          familyName,
          email: billingEmail || undefined,
          postalCode: cardPostalCode.trim() || undefined,
          countryCode: 'US',
        },
      });

      if (tokenResult.status !== 'OK' || !tokenResult.token) {
        throw new Error(
          tokenResult.errors?.[0]?.message || 'Please check your card number, expiry, CVV, and ZIP.'
        );
      }

      const res = await fetch('/api/billing/cards', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'store_card',
          sourceId: tokenResult.token,
          cardholderName: cardholderName.trim(),
          postalCode: cardPostalCode.trim(),
          consentAccepted: true,
        }),
      });

      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Could not save card on file.');
      }

      setCardholderName('');
      setConsentAccepted(false);
      setMessage('Card securely vaulted on file with Square and set as your default payment method.');
      await loadBillingData();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to store card.');
    } finally {
      setSavingCard(false);
    }
  }

  async function handleSetDefault(cardId: string) {
    setBusyCardId(cardId);
    setError('');
    setMessage('');
    try {
      const res = await fetch('/api/billing/cards', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'set_default', cardId }),
      });
      if (!res.ok) throw new Error('Could not update default card.');
      setMessage('Default card updated.');
      await loadBillingData();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Update failed.');
    } finally {
      setBusyCardId(null);
    }
  }

  async function handleRemoveCard(cardId: string) {
    setBusyCardId(cardId);
    setError('');
    setMessage('');
    try {
      const res = await fetch(`/api/billing/cards?cardId=${encodeURIComponent(cardId)}`, {
        method: 'DELETE',
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || 'Could not remove card.');
      setMessage('Card removed from your account.');
      await loadBillingData();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Remove failed.');
    } finally {
      setBusyCardId(null);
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
          autoRenewUnlimited,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || 'Failed to save billing settings.');
      setMessage('Billing settings saved.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save settings.');
    } finally {
      setSavingSettings(false);
    }
  }

  const hasUnlimited =
    Boolean(unlimitedUntil) && new Date(unlimitedUntil!).getTime() > Date.now();

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center">
        <Loader2 className="w-7 h-7 animate-spin text-emerald-400" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <main className="max-w-5xl mx-auto px-6 py-12 space-y-10">
        {/* Header & Balance */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-6">
          <div>
            <h1 className="text-3xl font-extrabold text-white">Billing &amp; Saved Cards</h1>
            <p className="text-sm text-slate-400 mt-1">
              Manage your vaulted Square payment methods, company billing profile, and order receipts.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <Link
              href="/pricing"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs transition"
            >
              <DollarSign className="w-4 h-4" />
              Buy Credits / Upgrade
            </Link>
            <Link
              href="/post-job"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-800 hover:border-slate-700 text-white font-semibold text-xs transition"
            >
              <Sparkles className="w-4 h-4 text-emerald-400" />
              Post a Job
            </Link>
          </div>
        </div>

        {/* Plan Status */}
        <div className="p-5 rounded-2xl bg-slate-900/70 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="text-xs uppercase tracking-wider text-slate-400 font-semibold">
              Active Hiring Entitlements
            </div>
            <div className="text-lg font-bold text-white mt-1">
              {hasUnlimited ? (
                <span className="text-emerald-400">
                  Unlimited Pro Pass Active (through{' '}
                  {new Date(unlimitedUntil!).toLocaleDateString('en-US', {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                  })}
                  {' '}• up to 25 concurrent open roles)
                </span>
              ) : (
                <span>
                  <strong className="text-emerald-400">{jobCredits}</strong> Paid Job{' '}
                  {jobCredits === 1 ? 'Credit' : 'Credits'} Available
                </span>
              )}
            </div>
          </div>
          <span className="text-xs text-slate-400">
            100% PCI-DSS encrypted vaulting via Square
          </span>
        </div>

        {message && (
          <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{message}</span>
          </div>
        )}

        {error && (
          <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs">
            {error}
          </div>
        )}

        <div className="grid lg:grid-cols-2 gap-8">
          {/* Left Column: Stored Cards + Add New Card */}
          <section className="space-y-6">
            <div className="p-6 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-4">
              <h2 className="text-lg font-bold text-white">Saved Cards on File</h2>

              {cards.length === 0 ? (
                <p className="text-xs text-slate-400">
                  No cards saved on file yet. Add a card below for 1-click job credit purchases.
                </p>
              ) : (
                <div className="space-y-3">
                  {cards.map((card) => (
                    <div
                      key={card.id}
                      className="p-4 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-center gap-2 text-sm font-bold text-white">
                          <span>
                            {card.cardBrand} •••• {card.last4}
                          </span>
                          {card.isDefault && (
                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 font-semibold">
                              Default
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-400 mt-0.5">
                          Expires {String(card.expMonth).padStart(2, '0')}/{card.expYear}
                          {card.cardholderName ? ` • ${card.cardholderName}` : ''}
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        {!card.isDefault && (
                          <button
                            type="button"
                            disabled={busyCardId === card.id}
                            onClick={() => void handleSetDefault(card.id)}
                            className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 hover:border-slate-700 text-xs text-slate-200 cursor-pointer"
                          >
                            Set Default
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busyCardId === card.id}
                          onClick={() => void handleRemoveCard(card.id)}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 hover:border-red-500/50 text-xs text-red-300 cursor-pointer"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Add Card on File Form */}
            <form
              onSubmit={handleSaveCard}
              className="p-6 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-4"
            >
              <h2 className="text-lg font-bold text-white">Add a Card on File</h2>

              {!sdkConfig?.applicationId ? (
                <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-xs">
                  Add <strong>SQUARE_APPLICATION_ID</strong> to Cloudflare Variables and Secrets to
                  enable the embedded Card-on-File vault input.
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
                        className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white"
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
                        className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs text-slate-300 mb-1.5">
                      Card Details (Secured by Square)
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
                      I authorize TalentStack to securely store this card on file with Square for
                      future 1-click credit purchases and authorized renewals.
                    </span>
                  </label>

                  <button
                    type="submit"
                    disabled={!sdkReady || savingCard}
                    className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-semibold text-xs transition cursor-pointer"
                  >
                    {savingCard && <Loader2 className="w-4 h-4 animate-spin" />}
                    Save Card on File
                  </button>
                </>
              )}
            </form>
          </section>

          {/* Right Column: Company Billing Settings + Order Receipts */}
          <section className="space-y-6">
            <form
              onSubmit={handleSaveSettings}
              className="p-6 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-4"
            >
              <h2 className="text-lg font-bold text-white">Company Billing Profile</h2>

              <div>
                <label className="block text-xs text-slate-300 mb-1">
                  Company Legal / Receipt Name
                </label>
                <input
                  type="text"
                  value={billingCompany}
                  onChange={(e) => setBillingCompany(e.target.value)}
                  placeholder="Acme Logistics LLC"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white"
                />
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Billing Receipt Email</label>
                  <input
                    type="email"
                    value={billingEmail}
                    onChange={(e) => setBillingEmail(e.target.value)}
                    placeholder="ap@company.com"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Billing ZIP / Postal</label>
                  <input
                    type="text"
                    value={billingPostalCode}
                    onChange={(e) => setBillingPostalCode(e.target.value)}
                    placeholder="07066"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white"
                  />
                </div>
              </div>

              <label className="flex items-start gap-2.5 text-xs text-slate-300 pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoRenewUnlimited}
                  onChange={(e) => setAutoRenewUnlimited(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  Enable auto-renewal preference on my default Card on File when an Unlimited Pro
                  Pass expires.
                </span>
              </label>

              <button
                type="submit"
                disabled={savingSettings}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-semibold text-xs transition cursor-pointer"
              >
                {savingSettings && <Loader2 className="w-4 h-4 animate-spin" />}
                Save Billing Settings
              </button>
            </form>

            {/* Order History */}
            <div className="p-6 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-4">
              <h2 className="text-lg font-bold text-white">Order &amp; Payment History</h2>
              {orders.length === 0 ? (
                <p className="text-xs text-slate-400">No orders recorded yet.</p>
              ) : (
                <div className="space-y-2.5">
                  {orders.map((ord) => (
                    <div
                      key={ord.id}
                      className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <div className="font-semibold text-white">
                          {PLAN_LABELS[ord.plan_key] || ord.plan_key}
                        </div>
                        <div className="text-slate-400">
                          {new Date(ord.created_at).toLocaleDateString('en-US', {
                            month: 'short',
                            day: 'numeric',
                            year: 'numeric',
                          })}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-bold text-white">
                          ${(ord.amount_cents / 100).toFixed(2)}
                        </div>
                        <div
                          className={
                            ord.status === 'completed' ? 'text-emerald-400' : 'text-amber-300'
                          }
                        >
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
