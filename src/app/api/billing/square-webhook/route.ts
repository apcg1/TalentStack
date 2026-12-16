import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { getRuntimeEnv } from '@/lib/env';
import { SUBSCRIPTION_PLANS, type SubscriptionPlanKey } from '@/lib/billing/plans';
import { fulfillSubscriptionOrder } from '@/lib/billing/fulfill';

export const dynamic = 'force-dynamic';

async function verifySquareSignature(
  rawBody: string,
  signatureHeader: string,
  signatureKey: string,
  notificationUrl: string
): Promise<boolean> {
  const encoder = new TextEncoder();
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    encoder.encode(signatureKey),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const macBuffer = await crypto.subtle.sign(
    'HMAC',
    cryptoKey,
    encoder.encode(notificationUrl + rawBody)
  );
  const macBytes = new Uint8Array(macBuffer);
  let binary = '';
  for (let i = 0; i < macBytes.length; i++) binary += String.fromCharCode(macBytes[i]);

  const expectedBytes = encoder.encode(btoa(binary));
  const receivedBytes = encoder.encode(signatureHeader.trim());
  if (expectedBytes.length !== receivedBytes.length) return false;

  let diff = 0;
  for (let i = 0; i < expectedBytes.length; i++) diff |= expectedBytes[i] ^ receivedBytes[i];
  return diff === 0;
}

export async function GET(req: Request) {
  const env = await getRuntimeEnv(new URL(req.url).origin);
  return NextResponse.json({
    ok: true,
    endpoint: 'square-webhook-v2',
    checks: {
      hasSignatureKey: Boolean(env.squareWebhookSignatureKey),
      hasSupabaseUrl: Boolean(env.supabaseUrl),
      hasSupabaseServiceKey: Boolean(env.supabaseServiceRoleKey),
    },
  });
}

export async function POST(req: Request) {
  try {
    const rawBody = await req.text();
    const sig = (req.headers.get('x-square-hmacsha256-signature') || '').trim();
    const env = await getRuntimeEnv(new URL(req.url).origin);

    if (!env.squareWebhookSignatureKey || !sig) {
      return NextResponse.json({ error: 'Missing webhook signature' }, { status: 401 });
    }

    const valid = await verifySquareSignature(
      rawBody,
      sig,
      env.squareWebhookSignatureKey,
      env.squareWebhookNotificationUrl
    );
    if (!valid) {
      return NextResponse.json({ error: 'Invalid Square signature' }, { status: 403 });
    }

    const event = JSON.parse(rawBody) as {
      type?: string;
      data?: { object?: { payment?: { id?: string; order_id?: string; status?: string } } };
    };
    if (event.type !== 'payment.updated') {
      return NextResponse.json({ received: true, ignored: event.type });
    }

    const payment = event.data?.object?.payment;
    if (!payment || payment.status !== 'COMPLETED' || !payment.order_id) {
      return NextResponse.json({ received: true, status: payment?.status || 'none' });
    }

    const supabase = createClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
      auth: { persistSession: false },
    });

    const { data: orderRow, error: lookupErr } = await supabase
      .from('square_orders')
      .select('id, employer_id, plan_key, status')
      .eq('square_order_id', payment.order_id)
      .maybeSingle();

    if (lookupErr) {
      return NextResponse.json({ error: lookupErr.message }, { status: 500 });
    }

    if (!orderRow) return NextResponse.json({ received: true, matchedOrder: false });
    if (orderRow.status === 'completed') {
      return NextResponse.json({ received: true, alreadyFulfilled: true });
    }

    // Claim order as 'paid_unfulfilled' (NOT 'completed' yet!) so any failure triggers a clean Square webhook retry
    const { data: claimed, error: claimErr } = await supabase
      .from('square_orders')
      .update({
        status: 'paid_unfulfilled',
        square_payment_id: payment.id || null,
      })
      .eq('id', orderRow.id)
      .in('status', ['pending', 'paid_unfulfilled'])
      .select('id')
      .maybeSingle();

    if (claimErr) {
      return NextResponse.json({ error: claimErr.message }, { status: 500 });
    }
    if (!claimed) {
      return NextResponse.json({ received: true, alreadyFulfilled: true });
    }

    const planKey = (
      orderRow.plan_key in SUBSCRIPTION_PLANS ? orderRow.plan_key : 'single_post'
    ) as SubscriptionPlanKey;

    // Atomically updates profile, company badge & paused jobs BEFORE marking square_orders 'completed'.
    // If any DB write fails, throws -> returns HTTP 500 so Square retries the webhook automatically.
    await fulfillSubscriptionOrder(supabase, {
      orderId: orderRow.id,
      employerId: orderRow.employer_id,
      planKey,
      squarePaymentId: payment.id || null,
      squareOrderId: payment.order_id,
    });

    return NextResponse.json({ received: true, fulfilled: planKey });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Webhook failed' },
      { status: 500 }
    );
  }
}
