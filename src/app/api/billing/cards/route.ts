import { NextResponse } from 'next/server';
import { createClient as createAdminClient } from '@supabase/supabase-js';
import { createClient as createServerSupabase } from '@/lib/supabase/server';
import { getRuntimeEnv } from '@/lib/env';

export const dynamic = 'force-dynamic';

export interface StoredCardSummary {
  id: string;
  cardBrand: string;
  last4: string;
  expMonth: number;
  expYear: number;
  cardholderName: string;
  isDefault: boolean;
}

interface SquareCardApiObject {
  id?: string;
  card_brand?: string;
  last_4?: string;
  exp_month?: number;
  exp_year?: number;
  cardholder_name?: string;
  enabled?: boolean;
}

async function fetchCustomerCards(
  squareBaseUrl: string,
  squareToken: string,
  customerId: string,
  defaultCardId: string | null
): Promise<StoredCardSummary[]> {
  const res = await fetch(
    `${squareBaseUrl}/v2/cards?customer_id=${encodeURIComponent(customerId)}`,
    {
      headers: {
        'Square-Version': '2026-11-18',
        Authorization: `Bearer ${squareToken}`,
        Accept: 'application/json',
      },
    }
  );
  if (!res.ok) return [];
  const data = (await res.json()) as { cards?: SquareCardApiObject[] };
  const active = (data.cards || []).filter((c) => c.id && c.enabled !== false);
  return active.map((c, idx) => ({
    id: c.id!,
    cardBrand: c.card_brand || 'CARD',
    last4: c.last_4 || '0000',
    expMonth: c.exp_month || 1,
    expYear: c.exp_year || 2030,
    cardholderName: c.cardholder_name || '',
    isDefault: defaultCardId ? c.id === defaultCardId : idx === 0,
  }));
}

export async function GET(req: Request) {
  try {
    const supabaseUser = await createServerSupabase();
    const {
      data: { user },
    } = await supabaseUser.auth.getUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const env = await getRuntimeEnv(new URL(req.url).origin);
    const admin = createAdminClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
      auth: { persistSession: false },
    });

    const [{ data: profile }, { data: orders }, { count: openJobsCount }] = await Promise.all([
      admin
        .from('profiles')
        .select(
          'job_credits, subscription_tier, subscription_status, active_job_slots, current_period_end, grace_period_until, monthly_hunt_quota, hunts_used_this_period, square_customer_id, default_square_card_id, billing_company, billing_email, billing_postal_code, auto_renew, scheduling_url'
        )
        .eq('id', user.id)
        .maybeSingle(),
      admin
        .from('square_orders')
        .select('id, plan_key, slots_granted, amount_cents, is_renewal, status, created_at')
        .eq('employer_id', user.id)
        .order('created_at', { ascending: false })
        .limit(20),
      admin
        .from('jobs')
        .select('id', { count: 'exact', head: true })
        .eq('employer_id', user.id)
        .eq('is_external', false)
        .eq('status', 'open'),
    ]);

    let cards: StoredCardSummary[] = [];
    if (profile?.square_customer_id && env.squareAccessToken) {
      cards = await fetchCustomerCards(
        env.squareBaseUrl,
        env.squareAccessToken,
        profile.square_customer_id,
        profile.default_square_card_id ?? null
      );
    }

    return NextResponse.json({
      sdk: {
        applicationId: env.squareApplicationId,
        locationId: env.squareLocationId,
        environment: env.squareEnv,
      },
      account: {
        email: user.email || '',
        jobCredits: profile?.job_credits ?? 0,
        subscriptionTier: profile?.subscription_tier || 'none',
        subscriptionStatus: profile?.subscription_status || 'inactive',
        activeJobSlots: profile?.active_job_slots ?? 0,
        openJobsUsed: openJobsCount ?? 0,
        currentPeriodEnd: profile?.current_period_end ?? null,
        gracePeriodUntil: profile?.grace_period_until ?? null,
        monthlyHuntQuota: profile?.monthly_hunt_quota ?? 0,
        huntsUsedThisPeriod: profile?.hunts_used_this_period ?? 0,
        billingCompany: profile?.billing_company || '',
        billingEmail: profile?.billing_email || user.email || '',
        billingPostalCode: profile?.billing_postal_code || '',
        autoRenew: profile?.auto_renew ?? true,
        schedulingUrl: profile?.scheduling_url || '',
      },
      cards,
      orders: orders || [],
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load billing profile.' },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const supabaseUser = await createServerSupabase();
    const {
      data: { user },
    } = await supabaseUser.auth.getUser();
    if (!user) return NextResponse.json({ error: 'Please sign in first.' }, { status: 401 });

    const body = (await req.json()) as {
      action?: 'store_card' | 'update_settings' | 'set_default';
      sourceId?: string;
      cardholderName?: string;
      postalCode?: string;
      consentAccepted?: boolean;
      cardId?: string;
      billingCompany?: string;
      billingEmail?: string;
      billingPostalCode?: string;
      autoRenew?: boolean;
      schedulingUrl?: string;
    };

    const env = await getRuntimeEnv(new URL(req.url).origin);
    const admin = createAdminClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
      auth: { persistSession: false },
    });

    if (body.action === 'update_settings') {
      const { error } = await admin
        .from('profiles')
        .update({
          billing_company: (body.billingCompany || '').trim() || null,
          billing_email: (body.billingEmail || '').trim() || null,
          billing_postal_code: (body.billingPostalCode || '').trim() || null,
          auto_renew: Boolean(body.autoRenew),
          scheduling_url: (body.schedulingUrl || '').trim() || null,
        })
        .eq('id', user.id);
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      return NextResponse.json({ ok: true });
    }

    if (body.action === 'set_default' && body.cardId) {
      const { error } = await admin
        .from('profiles')
        .update({ default_square_card_id: body.cardId })
        .eq('id', user.id);
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      return NextResponse.json({ ok: true });
    }

    if (!body.consentAccepted) {
      return NextResponse.json(
        { error: 'Please authorize storing your card on file for 30-day recurring billing.' },
        { status: 400 }
      );
    }
    if (!body.sourceId) {
      return NextResponse.json({ error: 'Missing Square card token.' }, { status: 400 });
    }

    const { data: profile } = await admin
      .from('profiles')
      .select('square_customer_id, billing_company, billing_email')
      .eq('id', user.id)
      .maybeSingle();

    let customerId = profile?.square_customer_id || null;
    if (!customerId) {
      const custRes = await fetch(`${env.squareBaseUrl}/v2/customers`, {
        method: 'POST',
        headers: {
          'Square-Version': '2026-11-18',
          Authorization: `Bearer ${env.squareAccessToken}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          idempotency_key: crypto.randomUUID(),
          email_address: profile?.billing_email || user.email || undefined,
          company_name: profile?.billing_company || undefined,
          reference_id: user.id,
        }),
      });
      const custData = (await custRes.json()) as {
        customer?: { id?: string };
        errors?: Array<{ detail?: string }>;
      };
      if (!custRes.ok || !custData.customer?.id) {
        return NextResponse.json(
          { error: custData.errors?.[0]?.detail || 'Failed to create Square customer.' },
          { status: 502 }
        );
      }
      customerId = custData.customer.id;
      await admin
        .from('profiles')
        .update({ square_customer_id: customerId })
        .eq('id', user.id);
    }

    const postal = (body.postalCode || '').trim();
    const cardRes = await fetch(`${env.squareBaseUrl}/v2/cards`, {
      method: 'POST',
      headers: {
        'Square-Version': '2026-11-18',
        Authorization: `Bearer ${env.squareAccessToken}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        idempotency_key: crypto.randomUUID(),
        source_id: body.sourceId,
        card: {
          customer_id: customerId,
          cardholder_name: (body.cardholderName || '').trim() || undefined,
          billing_address: postal ? { postal_code: postal, country: 'US' } : undefined,
        },
      }),
    });

    const cardData = (await cardRes.json()) as {
      card?: SquareCardApiObject;
      errors?: Array<{ detail?: string }>;
    };
    if (!cardRes.ok || !cardData.card?.id) {
      return NextResponse.json(
        { error: cardData.errors?.[0]?.detail || 'Square declined saving this card.' },
        { status: 502 }
      );
    }

    await admin
      .from('profiles')
      .update({
        default_square_card_id: cardData.card.id,
        billing_postal_code: postal || undefined,
      })
      .eq('id', user.id);

    return NextResponse.json({ ok: true, cardId: cardData.card.id });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to store card.' },
      { status: 500 }
    );
  }
}

export async function DELETE(req: Request) {
  try {
    const supabaseUser = await createServerSupabase();
    const {
      data: { user },
    } = await supabaseUser.auth.getUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const cardId = (new URL(req.url).searchParams.get('cardId') || '').trim();
    if (!cardId) return NextResponse.json({ error: 'Missing cardId' }, { status: 400 });

    const env = await getRuntimeEnv(new URL(req.url).origin);
    const admin = createAdminClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
      auth: { persistSession: false },
    });

    const { data: profile } = await admin
      .from('profiles')
      .select('square_customer_id, default_square_card_id')
      .eq('id', user.id)
      .maybeSingle();

    if (!profile?.square_customer_id) {
      return NextResponse.json({ error: 'No customer found' }, { status: 404 });
    }

    const cards = await fetchCustomerCards(
      env.squareBaseUrl,
      env.squareAccessToken,
      profile.square_customer_id,
      profile.default_square_card_id ?? null
    );
    if (!cards.some((c) => c.id === cardId)) {
      return NextResponse.json({ error: 'Card ownership mismatch' }, { status: 403 });
    }

    await fetch(`${env.squareBaseUrl}/v2/cards/${encodeURIComponent(cardId)}/disable`, {
      method: 'POST',
      headers: {
        'Square-Version': '2026-11-18',
        Authorization: `Bearer ${env.squareAccessToken}`,
        Accept: 'application/json',
      },
    });

    if (profile.default_square_card_id === cardId) {
      const remaining = cards.filter((c) => c.id !== cardId);
      await admin
        .from('profiles')
        .update({ default_square_card_id: remaining[0]?.id || null })
        .eq('id', user.id);
    }

    return NextResponse.json({ ok: true });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unable to remove card.' },
      { status: 500 }
    );
  }
}
