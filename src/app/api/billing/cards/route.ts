import { NextResponse } from 'next/server';
import { getCloudflareContext } from '@opennextjs/cloudflare';
import { createClient as createAdminClient } from '@supabase/supabase-js';
import { createClient as createServerSupabase } from '@/lib/supabase/server';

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

function readEnv(envObj: Record<string, unknown>, key: string): string | undefined {
  const val = envObj[key] ?? process.env[key];
  return typeof val === 'string' && val.trim() ? val.trim() : undefined;
}

async function loadConfig() {
  let cfEnv: Record<string, unknown> = {};
  try {
    const ctx = await getCloudflareContext({ async: true });
    cfEnv = (ctx.env || {}) as unknown as Record<string, unknown>;
  } catch {
    cfEnv = {};
  }

  const squareEnv = (readEnv(cfEnv, 'SQUARE_ENVIRONMENT') || 'sandbox').toLowerCase();
  return {
    squareToken: readEnv(cfEnv, 'SQUARE_ACCESS_TOKEN'),
    squareApplicationId: readEnv(cfEnv, 'SQUARE_APPLICATION_ID') || '',
    squareLocationId: readEnv(cfEnv, 'SQUARE_LOCATION_ID') || '',
    squareEnv,
    squareBaseUrl:
      squareEnv === 'production'
        ? 'https://connect.squareup.com'
        : 'https://connect.squareupsandbox.com',
    supabaseUrl:
      readEnv(cfEnv, 'NEXT_PUBLIC_SUPABASE_URL') || process.env.NEXT_PUBLIC_SUPABASE_URL,
    serviceRoleKey: readEnv(cfEnv, 'SUPABASE_SERVICE_ROLE_KEY'),
  };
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
  const activeCards = (data.cards || []).filter((c) => c.id && c.enabled !== false);

  return activeCards.map((c, idx) => ({
    id: c.id!,
    cardBrand: c.card_brand || 'CARD',
    last4: c.last_4 || '0000',
    expMonth: c.exp_month || 1,
    expYear: c.exp_year || 2030,
    cardholderName: c.cardholder_name || '',
    isDefault: defaultCardId ? c.id === defaultCardId : idx === 0,
  }));
}

export async function GET() {
  try {
    const supabaseUser = await createServerSupabase();
    const {
      data: { user },
    } = await supabaseUser.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const cfg = await loadConfig();
    if (!cfg.supabaseUrl || !cfg.serviceRoleKey) {
      return NextResponse.json({ error: 'Missing Supabase credentials.' }, { status: 500 });
    }

    const admin = createAdminClient(cfg.supabaseUrl, cfg.serviceRoleKey, {
      auth: { persistSession: false },
    });

    const [{ data: profile }, { data: orders }] = await Promise.all([
      admin
        .from('profiles')
        .select(
          'job_credits, unlimited_until, square_customer_id, default_square_card_id, billing_company, billing_email, billing_postal_code, auto_renew_unlimited'
        )
        .eq('id', user.id)
        .maybeSingle(),
      admin
        .from('square_orders')
        .select('id, plan_key, credits_granted, amount_cents, status, created_at, completed_at')
        .eq('employer_id', user.id)
        .order('created_at', { ascending: false })
        .limit(20),
    ]);

    let cards: StoredCardSummary[] = [];
    if (profile?.square_customer_id && cfg.squareToken) {
      cards = await fetchCustomerCards(
        cfg.squareBaseUrl,
        cfg.squareToken,
        profile.square_customer_id,
        profile.default_square_card_id ?? null
      );
    }

    return NextResponse.json({
      sdk: {
        applicationId: cfg.squareApplicationId,
        locationId: cfg.squareLocationId,
        environment: cfg.squareEnv,
      },
      account: {
        email: user.email || '',
        jobCredits: typeof profile?.job_credits === 'number' ? profile.job_credits : 0,
        unlimitedUntil: profile?.unlimited_until ?? null,
        billingCompany: profile?.billing_company || '',
        billingEmail: profile?.billing_email || user.email || '',
        billingPostalCode: profile?.billing_postal_code || '',
        autoRenewUnlimited: Boolean(profile?.auto_renew_unlimited),
      },
      cards,
      orders: orders || [],
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load billing settings.' },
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

    if (!user) {
      return NextResponse.json({ error: 'Please sign in first.' }, { status: 401 });
    }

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
      autoRenewUnlimited?: boolean;
    };

    const cfg = await loadConfig();
    if (!cfg.supabaseUrl || !cfg.serviceRoleKey) {
      return NextResponse.json({ error: 'Missing Supabase credentials.' }, { status: 500 });
    }

    const admin = createAdminClient(cfg.supabaseUrl, cfg.serviceRoleKey, {
      auth: { persistSession: false },
    });

    if (body.action === 'update_settings') {
      const { error } = await admin
        .from('profiles')
        .update({
          billing_company: (body.billingCompany || '').trim() || null,
          billing_email: (body.billingEmail || '').trim() || null,
          billing_postal_code: (body.billingPostalCode || '').trim() || null,
          auto_renew_unlimited: Boolean(body.autoRenewUnlimited),
        })
        .eq('id', user.id);

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
      return NextResponse.json({ ok: true });
    }

    if (body.action === 'set_default' && body.cardId) {
      const { error } = await admin
        .from('profiles')
        .update({ default_square_card_id: body.cardId })
        .eq('id', user.id);

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
      return NextResponse.json({ ok: true });
    }

    // Default action: store_card via Square Customers API + Cards API
    if (!body.consentAccepted) {
      return NextResponse.json(
        { error: 'Please check the box authorizing TalentStack to store your card on file.' },
        { status: 400 }
      );
    }

    if (!body.sourceId) {
      return NextResponse.json({ error: 'Missing tokenized card sourceId.' }, { status: 400 });
    }

    if (!cfg.squareToken) {
      return NextResponse.json(
        { error: 'Missing SQUARE_ACCESS_TOKEN in Cloudflare Variables and Secrets.' },
        { status: 500 }
      );
    }

    const { data: profile } = await admin
      .from('profiles')
      .select('square_customer_id, billing_company, billing_email')
      .eq('id', user.id)
      .maybeSingle();

    let customerId = profile?.square_customer_id || null;

    if (!customerId) {
      const custRes = await fetch(`${cfg.squareBaseUrl}/v2/customers`, {
        method: 'POST',
        headers: {
          'Square-Version': '2026-11-18',
          Authorization: `Bearer ${cfg.squareToken}`,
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
          { error: custData.errors?.[0]?.detail || 'Failed to create Square customer record.' },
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
    const holderName = (body.cardholderName || '').trim();

    const cardRes = await fetch(`${cfg.squareBaseUrl}/v2/cards`, {
      method: 'POST',
      headers: {
        'Square-Version': '2026-11-18',
        Authorization: `Bearer ${cfg.squareToken}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        idempotency_key: crypto.randomUUID(),
        source_id: body.sourceId,
        card: {
          customer_id: customerId,
          cardholder_name: holderName || undefined,
          billing_address: postal
            ? {
                postal_code: postal,
                country: 'US',
              }
            : undefined,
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

    return NextResponse.json({
      ok: true,
      cardId: cardData.card.id,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unable to store card on file.' },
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

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const cardId = (searchParams.get('cardId') || '').trim();
    if (!cardId) {
      return NextResponse.json({ error: 'Missing cardId.' }, { status: 400 });
    }

    const cfg = await loadConfig();
    if (!cfg.supabaseUrl || !cfg.serviceRoleKey || !cfg.squareToken) {
      return NextResponse.json({ error: 'Missing Square or Supabase credentials.' }, { status: 500 });
    }

    const admin = createAdminClient(cfg.supabaseUrl, cfg.serviceRoleKey, {
      auth: { persistSession: false },
    });

    const { data: profile } = await admin
      .from('profiles')
      .select('square_customer_id, default_square_card_id')
      .eq('id', user.id)
      .maybeSingle();

    if (!profile?.square_customer_id) {
      return NextResponse.json({ error: 'No customer record found.' }, { status: 404 });
    }

    // Verify ownership before disabling
    const cards = await fetchCustomerCards(
      cfg.squareBaseUrl,
      cfg.squareToken,
      profile.square_customer_id,
      profile.default_square_card_id ?? null
    );

    if (!cards.some((c) => c.id === cardId)) {
      return NextResponse.json({ error: 'Card does not belong to this account.' }, { status: 403 });
    }

    const disableRes = await fetch(
      `${cfg.squareBaseUrl}/v2/cards/${encodeURIComponent(cardId)}/disable`,
      {
        method: 'POST',
        headers: {
          'Square-Version': '2026-11-18',
          Authorization: `Bearer ${cfg.squareToken}`,
          Accept: 'application/json',
        },
      }
    );

    if (!disableRes.ok) {
      return NextResponse.json({ error: 'Failed to disable card in Square.' }, { status: 502 });
    }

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
