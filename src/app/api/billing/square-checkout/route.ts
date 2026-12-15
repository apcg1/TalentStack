import { NextResponse } from 'next/server';
import { getCloudflareContext } from '@opennextjs/cloudflare';
import { createClient as createAdminClient } from '@supabase/supabase-js';
import { createClient as createServerSupabase } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

type PlanKey = 'single_post' | 'five_pack' | 'unlimited_monthly';

interface PlanConfig {
  key: PlanKey;
  name: string;
  amountCents: number;
  credits: number;
}

const PLANS: Record<PlanKey, PlanConfig> = {
  single_post: {
    key: 'single_post',
    name: 'TalentStack — Single Featured Job Post (30 Days)',
    amountCents: 4900,
    credits: 1,
  },
  five_pack: {
    key: 'five_pack',
    name: 'TalentStack — 5 Featured Job Posts Bundle',
    amountCents: 19900,
    credits: 5,
  },
  unlimited_monthly: {
    key: 'unlimited_monthly',
    name: 'TalentStack — 30-Day Unlimited Hiring Pass + Verified Badge',
    amountCents: 29900,
    credits: 0,
  },
};

interface SquarePaymentLinkResponse {
  payment_link?: {
    id?: string;
    url?: string;
    long_url?: string;
    order_id?: string;
  };
  errors?: Array<{ code?: string; detail?: string }>;
}

function readEnv(envObj: Record<string, unknown>, key: string): string | undefined {
  const val = envObj[key] ?? process.env[key];
  return typeof val === 'string' && val.trim() ? val.trim() : undefined;
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      planKey?: string;
      jobId?: string;
    };

    const planKey = body.planKey as PlanKey | undefined;
    if (!planKey || !(planKey in PLANS)) {
      return NextResponse.json({ error: 'Invalid pricing plan selected.' }, { status: 400 });
    }

    const plan = PLANS[planKey];

    const supabaseUserClient = await createServerSupabase();
    const {
      data: { user },
    } = await supabaseUserClient.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: 'Please sign in to your employer account before checking out.' },
        { status: 401 }
      );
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

    if (!squareToken || !squareLocationId) {
      return NextResponse.json(
        {
          error:
            'Square Checkout is not configured yet. Add SQUARE_ACCESS_TOKEN and SQUARE_LOCATION_ID in Cloudflare Variables and Secrets.',
        },
        { status: 500 }
      );
    }

    if (!supabaseUrl || !serviceRoleKey) {
      return NextResponse.json(
        { error: 'Missing Supabase runtime credentials in Cloudflare Variables and Secrets.' },
        { status: 500 }
      );
    }

    const squareBaseUrl =
      squareEnv === 'production'
        ? 'https://connect.squareup.com'
        : 'https://connect.squareupsandbox.com';

    const origin = new URL(req.url).origin;
    const redirectUrl = `${origin}/pricing?checkout=success&plan=${plan.key}`;

    const squarePayload: Record<string, unknown> = {
      idempotency_key: crypto.randomUUID(),
      description: `employer:${user.id}|plan:${plan.key}`,
      quick_pay: {
        name: plan.name,
        price_money: {
          amount: plan.amountCents,
          currency: 'USD',
        },
        location_id: squareLocationId,
      },
      checkout_options: {
        redirect_url: redirectUrl,
        ask_for_shipping_address: false,
      },
    };

    if (user.email && user.email.includes('@')) {
      squarePayload.pre_populated_data = {
        buyer_email: user.email,
      };
    }

    const squareRes = await fetch(`${squareBaseUrl}/v2/online-checkout/payment-links`, {
      method: 'POST',
      headers: {
        'Square-Version': '2026-11-18',
        Authorization: `Bearer ${squareToken}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(squarePayload),
    });

    const squareData = (await squareRes.json()) as SquarePaymentLinkResponse;
    const checkoutUrl = squareData.payment_link?.url || squareData.payment_link?.long_url;

    if (!squareRes.ok || !checkoutUrl) {
      const detail =
        squareData.errors?.[0]?.detail || `Square API error (HTTP ${squareRes.status})`;
      return NextResponse.json({ error: detail }, { status: 502 });
    }

    const paymentLinkId = squareData.payment_link?.id || null;
    const squareOrderId = squareData.payment_link?.order_id || null;

    const supabaseAdmin = createAdminClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false },
    });

    const { error: dbErr } = await supabaseAdmin.from('square_orders').insert({
      employer_id: user.id,
      plan_key: plan.key,
      credits_granted: plan.credits,
      amount_cents: plan.amountCents,
      currency: 'USD',
      square_payment_link_id: paymentLinkId,
      square_order_id: squareOrderId,
      target_job_id: body.jobId || null,
      status: 'pending',
    });

    if (dbErr) {
      return NextResponse.json(
        { error: `Failed to record Square order: ${dbErr.message}` },
        { status: 500 }
      );
    }

    return NextResponse.json({
      url: checkoutUrl,
      orderId: squareOrderId,
    });
  } catch (err: unknown) {
    console.error('Square checkout error:', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unable to start Square Checkout.' },
      { status: 500 }
    );
  }
}
