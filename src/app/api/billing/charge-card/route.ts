import { NextResponse } from 'next/server';
import { getCloudflareContext } from '@opennextjs/cloudflare';
import { createClient as createAdminClient } from '@supabase/supabase-js';
import { createClient as createServerSupabase } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

type PlanKey = 'single_post' | 'five_pack' | 'unlimited_monthly';

const PLANS: Record<PlanKey, { name: string; amountCents: number; credits: number }> = {
  single_post: {
    name: 'TalentStack — Single Featured Job Post (30 Days)',
    amountCents: 4900,
    credits: 1,
  },
  five_pack: {
    name: 'TalentStack — 5 Featured Job Posts Bundle',
    amountCents: 19900,
    credits: 5,
  },
  unlimited_monthly: {
    name: 'TalentStack — 30-Day Unlimited Hiring Pass + Verified Badge',
    amountCents: 29900,
    credits: 0,
  },
};

function readEnv(envObj: Record<string, unknown>, key: string): string | undefined {
  const val = envObj[key] ?? process.env[key];
  return typeof val === 'string' && val.trim() ? val.trim() : undefined;
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      planKey?: string;
      cardId?: string;
    };

    const planKey = body.planKey as PlanKey | undefined;
    if (!planKey || !(planKey in PLANS)) {
      return NextResponse.json({ error: 'Invalid plan selected.' }, { status: 400 });
    }

    const supabaseUser = await createServerSupabase();
    const {
      data: { user },
    } = await supabaseUser.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Please sign in first.' }, { status: 401 });
    }

    let cfEnv: Record<string, unknown> = {};
    try {
      const ctx = await getCloudflareContext({ async: true });
      cfEnv = (ctx.env || {}) as unknown as Record<string, unknown>;
    } catch {
      cfEnv = {};
    }

    const squareToken = readEnv(cfEnv, 'SQUARE_ACCESS_TOKEN');
    const squareLocationId = readEnv(cfEnv, 'SQUARE_LOCATION_ID');
    const squareEnv = (readEnv(cfEnv, 'SQUARE_ENVIRONMENT') || 'sandbox').toLowerCase();
    const supabaseUrl =
      readEnv(cfEnv, 'NEXT_PUBLIC_SUPABASE_URL') || process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceRoleKey = readEnv(cfEnv, 'SUPABASE_SERVICE_ROLE_KEY');

    if (!squareToken || !squareLocationId || !supabaseUrl || !serviceRoleKey) {
      return NextResponse.json(
        { error: 'Missing Square or Supabase runtime credentials.' },
        { status: 500 }
      );
    }

    const squareBaseUrl =
      squareEnv === 'production'
        ? 'https://connect.squareup.com'
        : 'https://connect.squareupsandbox.com';

    const admin = createAdminClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false },
    });

    const { data: profile } = await admin
      .from('profiles')
      .select('square_customer_id, default_square_card_id, job_credits, unlimited_until')
      .eq('id', user.id)
      .maybeSingle();

    const customerId = profile?.square_customer_id;
    const targetCardId = (body.cardId || profile?.default_square_card_id || '').trim();

    if (!customerId || !targetCardId) {
      return NextResponse.json(
        { error: 'No saved card on file found. Add a card in Billing & Settings first.' },
        { status: 400 }
      );
    }

    // Verify card belongs to this employer's Square customer ID
    const listRes = await fetch(
      `${squareBaseUrl}/v2/cards?customer_id=${encodeURIComponent(customerId)}`,
      {
        headers: {
          'Square-Version': '2026-11-18',
          Authorization: `Bearer ${squareToken}`,
          Accept: 'application/json',
        },
      }
    );

    const listData = (await listRes.json()) as {
      cards?: Array<{ id?: string; enabled?: boolean }>;
    };

    const ownsCard = (listData.cards || []).some(
      (c) => c.id === targetCardId && c.enabled !== false
    );

    if (!ownsCard) {
      return NextResponse.json(
        { error: 'Selected card is invalid or no longer active.' },
        { status: 403 }
      );
    }

    const plan = PLANS[planKey];

    const payRes = await fetch(`${squareBaseUrl}/v2/payments`, {
      method: 'POST',
      headers: {
        'Square-Version': '2026-11-18',
        Authorization: `Bearer ${squareToken}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        idempotency_key: crypto.randomUUID(),
        source_id: targetCardId,
        customer_id: customerId,
        location_id: squareLocationId,
        autocomplete: true,
        amount_money: {
          amount: plan.amountCents,
          currency: 'USD',
        },
        note: plan.name,
      }),
    });

    const payData = (await payRes.json()) as {
      payment?: { id?: string; order_id?: string; status?: string };
      errors?: Array<{ detail?: string }>;
    };

    if (!payRes.ok || payData.payment?.status !== 'COMPLETED') {
      return NextResponse.json(
        { error: payData.errors?.[0]?.detail || 'Card charge was declined by issuer.' },
        { status: 502 }
      );
    }

    // Record completed order first so any subsequent payment.updated webhook skips it idempotently
    await admin.from('square_orders').insert({
      employer_id: user.id,
      plan_key: planKey,
      credits_granted: plan.credits,
      amount_cents: plan.amountCents,
      currency: 'USD',
      square_order_id: payData.payment.order_id || null,
      square_payment_id: payData.payment.id || null,
      status: 'completed',
      completed_at: new Date().toISOString(),
    });

    const currentCredits = typeof profile?.job_credits === 'number' ? profile.job_credits : 0;

    if (planKey === 'unlimited_monthly') {
      const baseDate =
        profile?.unlimited_until && new Date(profile.unlimited_until).getTime() > Date.now()
          ? new Date(profile.unlimited_until)
          : new Date();
      const nextExpiry = new Date(baseDate.getTime() + 30 * 86_400_000).toISOString();

      await admin
        .from('profiles')
        .update({ unlimited_until: nextExpiry, role: 'employer' })
        .eq('id', user.id);

      await admin.from('companies').update({ verified: true }).eq('owner_id', user.id);
    } else {
      await admin
        .from('profiles')
        .update({
          job_credits: currentCredits + plan.credits,
          role: 'employer',
        })
        .eq('id', user.id);
    }

    return NextResponse.json({
      ok: true,
      paymentId: payData.payment.id,
      planKey,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unable to charge saved card.' },
      { status: 500 }
    );
  }
}
