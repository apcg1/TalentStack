import { NextResponse } from 'next/server';
import { createClient as createAdminClient } from '@supabase/supabase-js';
import { createClient as createServerSupabase } from '@/lib/supabase/server';
import { getRuntimeEnv } from '@/lib/env';
import { SUBSCRIPTION_PLANS, type SubscriptionPlanKey } from '@/lib/billing/plans';
import {
  FulfillmentError,
  deriveSquareIdempotencyKey,
  fulfillSubscriptionOrder,
  getOrCreateAttemptOrder,
  normalizeAttemptKey,
} from '@/lib/billing/fulfill';

export const dynamic = 'force-dynamic';

const LEGACY_PLAN_ALIASES: Record<string, SubscriptionPlanKey> = {
  single_post: 'single_post',
  five_pack: 'growth_5',
  growth_5: 'growth_5',
  unlimited_monthly: 'scale_15',
  scale_15: 'scale_15',
};

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      planKey?: string;
      cardId?: string;
      attemptId?: string;
    };

    const resolvedKey = body.planKey ? LEGACY_PLAN_ALIASES[body.planKey] : undefined;
    if (!resolvedKey) {
      return NextResponse.json({ error: 'Invalid plan selected.' }, { status: 400 });
    }

    const supabaseUser = await createServerSupabase();
    const {
      data: { user },
    } = await supabaseUser.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Please sign in first.' }, { status: 401 });
    }

    const env = await getRuntimeEnv(new URL(req.url).origin);
    if (!env.squareAccessToken || !env.squareLocationId || !env.supabaseUrl || !env.supabaseServiceRoleKey) {
      return NextResponse.json(
        { error: 'Missing Square or Supabase runtime credentials.' },
        { status: 500 }
      );
    }

    const admin = createAdminClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
      auth: { persistSession: false },
    });

    const { data: profile, error: profErr } = await admin
      .from('profiles')
      .select('square_customer_id, default_square_card_id, current_period_end')
      .eq('id', user.id)
      .maybeSingle();

    if (profErr) {
      return NextResponse.json({ error: profErr.message }, { status: 500 });
    }

    const customerId = profile?.square_customer_id;
    const targetCardId = (body.cardId || profile?.default_square_card_id || '').trim();

    if (!customerId || !targetCardId) {
      return NextResponse.json(
        { error: 'No saved card on file found. Add a card in Billing & Settings first.' },
        { status: 400 }
      );
    }

    const listRes = await fetch(
      `${env.squareBaseUrl}/v2/cards?customer_id=${encodeURIComponent(customerId)}`,
      {
        headers: {
          'Square-Version': '2026-11-18',
          Authorization: `Bearer ${env.squareAccessToken}`,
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

    const plan = SUBSCRIPTION_PLANS[resolvedKey];
    const attemptKey = normalizeAttemptKey(body.attemptId);
    const squareIdempotencyKey = await deriveSquareIdempotencyKey(
      `chg:${user.id}:${plan.key}:${targetCardId}:${attemptKey}`
    );

    const orderState = await getOrCreateAttemptOrder(admin, {
      employerId: user.id,
      planKey: plan.key,
      slotsGranted: plan.activeSlots,
      creditsGranted: 0,
      amountCents: plan.amountCents,
      isRenewal: false,
      attemptMarker: squareIdempotencyKey,
    });

    if (orderState.status === 'completed') {
      return NextResponse.json({
        ok: true,
        alreadyFulfilled: true,
        paymentId: orderState.square_payment_id,
        planKey: plan.key,
      });
    }

    let squarePaymentId = orderState.square_payment_id;
    let squareOrderId = orderState.square_order_id;

    if (orderState.status !== 'paid_unfulfilled' || !squarePaymentId) {
      const payRes = await fetch(`${env.squareBaseUrl}/v2/payments`, {
        method: 'POST',
        headers: {
          'Square-Version': '2026-11-18',
          Authorization: `Bearer ${env.squareAccessToken}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          idempotency_key: squareIdempotencyKey,
          source_id: targetCardId,
          customer_id: customerId,
          location_id: env.squareLocationId,
          autocomplete: true,
          amount_money: {
            amount: plan.amountCents,
            currency: 'USD',
          },
          reference_id: orderState.id,
          note: plan.name,
        }),
      });

      const payData = (await payRes.json()) as {
        payment?: { id?: string; order_id?: string; status?: string };
        errors?: Array<{ detail?: string }>;
      };

      if (!payRes.ok || payData.payment?.status !== 'COMPLETED') {
        await admin
          .from('square_orders')
          .update({ status: 'failed' })
          .eq('id', orderState.id)
          .eq('status', 'pending');

        return NextResponse.json(
          {
            error: payData.errors?.[0]?.detail || 'Card charge was declined by issuer.',
            code: 'PAYMENT_DECLINED',
          },
          { status: 502 }
        );
      }

      squarePaymentId = payData.payment.id || null;
      squareOrderId = payData.payment.order_id || null;
    }

    await fulfillSubscriptionOrder(admin, {
      orderId: orderState.id,
      employerId: user.id,
      planKey: plan.key,
      squarePaymentId,
      squareOrderId,
      cardId: targetCardId,
    });

    return NextResponse.json({
      ok: true,
      paymentId: squarePaymentId,
      planKey: plan.key,
    });
  } catch (err: unknown) {
    const isRetryable = err instanceof FulfillmentError;
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : 'Unable to charge saved card.',
        code: isRetryable ? 'FULFILLMENT_RETRYABLE' : 'INTERNAL_ERROR',
      },
      { status: 500 }
    );
  }
}
