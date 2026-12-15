import { NextResponse } from 'next/server';
import { createClient as createAdminClient } from '@supabase/supabase-js';
import { createClient as createServerSupabase } from '@/lib/supabase/server';
import { getRuntimeEnv } from '@/lib/env';
import { SUBSCRIPTION_PLANS, type SubscriptionPlanKey } from '@/lib/billing/plans';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      planKey?: string;
      cardId?: string;
    };

    const planKey = body.planKey as SubscriptionPlanKey | undefined;
    if (!planKey || !(planKey in SUBSCRIPTION_PLANS)) {
      return NextResponse.json({ error: 'Invalid 30-day plan selected.' }, { status: 400 });
    }

    const supabaseUser = await createServerSupabase();
    const {
      data: { user },
    } = await supabaseUser.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: 'Please sign in first.' }, { status: 401 });
    }

    const env = await getRuntimeEnv(new URL(req.url).origin);
    const admin = createAdminClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
      auth: { persistSession: false },
    });

    const { data: profile } = await admin
      .from('profiles')
      .select('square_customer_id, default_square_card_id')
      .eq('id', user.id)
      .maybeSingle();

    const customerId = profile?.square_customer_id;
    const cardId = (body.cardId || profile?.default_square_card_id || '').trim();

    if (!customerId || !cardId) {
      return NextResponse.json(
        {
          error:
            'Add a Card on File first to activate a 30-day recurring plan (or use Square Hosted Checkout).',
        },
        { status: 400 }
      );
    }

    const plan = SUBSCRIPTION_PLANS[planKey];

    const payRes = await fetch(`${env.squareBaseUrl}/v2/payments`, {
      method: 'POST',
      headers: {
        'Square-Version': '2026-11-18',
        Authorization: `Bearer ${env.squareAccessToken}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        idempotency_key: crypto.randomUUID(),
        source_id: cardId,
        customer_id: customerId,
        location_id: env.squareLocationId,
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
        { error: payData.errors?.[0]?.detail || 'Card charge declined by issuer.' },
        { status: 502 }
      );
    }

    const nextPeriodEnd = new Date(Date.now() + plan.cycleDays * 86_400_000).toISOString();

    await admin.from('square_orders').insert({
      employer_id: user.id,
      plan_key: plan.key,
      credits_granted: 0,
      slots_granted: plan.activeSlots,
      amount_cents: plan.amountCents,
      currency: 'USD',
      square_order_id: payData.payment.order_id || null,
      square_payment_id: payData.payment.id || null,
      is_renewal: false,
      status: 'completed',
      completed_at: new Date().toISOString(),
    });

    await admin
      .from('profiles')
      .update({
        role: 'employer',
        subscription_tier: plan.key,
        subscription_status: 'active',
        active_job_slots: plan.activeSlots,
        current_period_end: nextPeriodEnd,
        grace_period_until: null,
        monthly_hunt_quota: plan.monthlyHuntQuota,
        hunts_used_this_period: 0,
        auto_renew: true,
        default_square_card_id: cardId,
      })
      .eq('id', user.id);

    if (plan.includesVerifiedBadge) {
      await admin.from('companies').update({ verified: true }).eq('owner_id', user.id);
    }

    // Re-open any jobs paused by a prior billing grace expiration up to slot limit
    await admin
      .from('jobs')
      .update({ status: 'open', paused_by_billing: false })
      .eq('employer_id', user.id)
      .eq('paused_by_billing', true);

    return NextResponse.json({
      ok: true,
      planKey: plan.key,
      activeSlots: plan.activeSlots,
      currentPeriodEnd: nextPeriodEnd,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Subscription activation failed.' },
      { status: 500 }
    );
  }
}
