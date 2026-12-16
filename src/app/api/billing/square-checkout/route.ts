import { NextResponse } from 'next/server';
import { createClient as createAdminClient } from '@supabase/supabase-js';
import { createClient as createServerSupabase } from '@/lib/supabase/server';
import { getRuntimeEnv } from '@/lib/env';
import { SUBSCRIPTION_PLANS, type SubscriptionPlanKey } from '@/lib/billing/plans';
import { deriveSquareIdempotencyKey, normalizeAttemptKey } from '@/lib/billing/fulfill';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      planKey?: string;
      jobId?: string;
      attemptId?: string;
    };
    const planKey = body.planKey as SubscriptionPlanKey | undefined;

    if (!planKey || !(planKey in SUBSCRIPTION_PLANS)) {
      return NextResponse.json({ error: 'Invalid pricing plan selected.' }, { status: 400 });
    }

    const plan = SUBSCRIPTION_PLANS[planKey];
    const supabaseUser = await createServerSupabase();
    const {
      data: { user },
    } = await supabaseUser.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: 'Please sign in before checking out.' },
        { status: 401 }
      );
    }

    const origin = new URL(req.url).origin;
    const env = await getRuntimeEnv(origin);

    if (!env.squareAccessToken || !env.squareLocationId) {
      return NextResponse.json(
        { error: 'Square credentials missing in Cloudflare Variables and Secrets.' },
        { status: 500 }
      );
    }

    const attemptKey = normalizeAttemptKey(body.attemptId);
    const idempotencyKey = await deriveSquareIdempotencyKey(
      `link:${user.id}:${plan.key}:${attemptKey}`
    );

    const squarePayload: Record<string, unknown> = {
      idempotency_key: idempotencyKey,
      description: `employer:${user.id}|plan:${plan.key}`,
      quick_pay: {
        name: plan.name,
        price_money: { amount: plan.amountCents, currency: 'USD' },
        location_id: env.squareLocationId,
      },
      checkout_options: {
        redirect_url: `${origin}/pricing?checkout=success&plan=${plan.key}`,
        ask_for_shipping_address: false,
      },
    };

    if (user.email && user.email.includes('@')) {
      squarePayload.pre_populated_data = { buyer_email: user.email };
    }

    const squareRes = await fetch(`${env.squareBaseUrl}/v2/online-checkout/payment-links`, {
      method: 'POST',
      headers: {
        'Square-Version': '2026-11-18',
        Authorization: `Bearer ${env.squareAccessToken}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(squarePayload),
    });

    const squareData = (await squareRes.json()) as {
      payment_link?: { id?: string; url?: string; long_url?: string; order_id?: string };
      errors?: Array<{ detail?: string }>;
    };
    const checkoutUrl = squareData.payment_link?.url || squareData.payment_link?.long_url;

    if (!squareRes.ok || !checkoutUrl) {
      return NextResponse.json(
        { error: squareData.errors?.[0]?.detail || `Square HTTP ${squareRes.status}` },
        { status: 502 }
      );
    }

    const admin = createAdminClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
      auth: { persistSession: false },
    });

    const paymentLinkId = squareData.payment_link?.id || null;
    const squareOrderId = squareData.payment_link?.order_id || null;

    // Avoid duplicate order rows if the exact same payment link was returned by Square idempotency
    if (squareOrderId) {
      const { data: existingOrder, error: existingErr } = await admin
        .from('square_orders')
        .select('id')
        .eq('square_order_id', squareOrderId)
        .maybeSingle();

      if (existingErr) {
        return NextResponse.json({ error: existingErr.message }, { status: 500 });
      }

      if (existingOrder) {
        return NextResponse.json({ url: checkoutUrl, orderId: squareOrderId });
      }
    }

    const { error: dbErr } = await admin.from('square_orders').insert({
      employer_id: user.id,
      plan_key: plan.key,
      credits_granted: 0,
      slots_granted: plan.activeSlots,
      amount_cents: plan.amountCents,
      currency: 'USD',
      square_payment_link_id: paymentLinkId,
      square_order_id: squareOrderId,
      target_job_id: body.jobId || null,
      status: 'pending',
    });

    if (dbErr) {
      return NextResponse.json({ error: dbErr.message }, { status: 500 });
    }

    return NextResponse.json({ url: checkoutUrl, orderId: squareOrderId });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unable to start Square Checkout.' },
      { status: 500 }
    );
  }
}
