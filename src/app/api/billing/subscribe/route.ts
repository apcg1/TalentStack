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

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      planKey?: string;
      cardId?: string;
      attemptId?: string;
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
    if (!env.squareAccessToken || !env.squareLocationId) {
      return NextResponse.json(
        { error: 'Square payment credentials are not configured.' },
        { status: 500 }
      );
    }

    const admin = createAdminClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
      auth: { persistSession: false },
    });

    const { data: profile, error: profLookupErr } = await admin
      .from('profiles')
      .select('square_customer_id, default_square_card_id, current_period_end')
      .eq('id', user.id)
      .maybeSingle();

    if (profLookupErr) {
      return NextResponse.json({ error: profLookupErr.message }, { status: 500 });
    }

    const customerId = profile?.square_customer_id;
    const cardId = (body.cardId || profile?.default_square_card_id || '').trim();

    if (!customerId || !cardId) {
      return NextResponse.json(
        {
          error:
            'Add a Card on File first to activate a 30-day recurring plan (or use Square Hosted Checkout).',
          code: 'MISSING_CARD',
        },
        { status: 400 }
      );
    }

    const plan = SUBSCRIPTION_PLANS[planKey];
    const attemptKey = normalizeAttemptKey(body.attemptId);
    const idempotencySeed = `sub:${user.id}:${plan.key}:${cardId}:${attemptKey}`;
    const squareIdempotencyKey = await deriveSquareIdempotencyKey(idempotencySeed);

    // Step 1: Lookup or create pending order row BEFORE charging Square
    const orderState = await getOrCreateAttemptOrder(admin, {
      employerId: user.id,
      planKey: plan.key,
      slotsGranted: plan.activeSlots,
      creditsGranted: 0,
      amountCents: plan.amountCents,
      isRenewal: false,
      attemptMarker: squareIdempotencyKey,
    });

    // Already completed on an earlier click/attempt -> return idempotent success without charging
    if (orderState.status === 'completed') {
      return NextResponse.json({
        ok: true,
        alreadyFulfilled: true,
        planKey: plan.key,
        activeSlots: plan.activeSlots,
        currentPeriodEnd: profile?.current_period_end ?? null,
      });
    }

    let squarePaymentId = orderState.square_payment_id;
    let squareOrderId = orderState.square_order_id;

    // Step 2: Only call Square if charge hasn't already succeeded in a prior partial attempt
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
          source_id: cardId,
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
            error: payData.errors?.[0]?.detail || 'Card charge declined by issuer.',
            code: 'PAYMENT_DECLINED',
          },
          { status: 502 }
        );
      }

      squarePaymentId = payData.payment.id || null;
      squareOrderId = payData.payment.order_id || null;
    }

    // Step 3: Atomically apply all profile entitlements before marking order 'completed'
    const fulfilled = await fulfillSubscriptionOrder(admin, {
      orderId: orderState.id,
      employerId: user.id,
      planKey: plan.key,
      squarePaymentId,
      squareOrderId,
      cardId,
    });

    return NextResponse.json({
      ok: true,
      planKey: plan.key,
      activeSlots: fulfilled.activeSlots,
      currentPeriodEnd: fulfilled.nextPeriodEnd,
    });
  } catch (err: unknown) {
    const isRetryable = err instanceof FulfillmentError;
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : 'Subscription activation failed.',
        code: isRetryable ? 'FULFILLMENT_RETRYABLE' : 'INTERNAL_ERROR',
      },
      { status: 500 }
    );
  }
}
