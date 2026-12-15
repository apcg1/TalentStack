import { createHmac, timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';
import { getCloudflareContext } from '@opennextjs/cloudflare';
import { createClient } from '@supabase/supabase-js';

export const dynamic = 'force-dynamic';

const DEFAULT_NOTIFICATION_URL =
  'https://talentstack.allpowernj.workers.dev/api/billing/square-webhook';

interface SquareWebhookPayload {
  type?: string;
  event_id?: string;
  data?: {
    object?: {
      payment?: {
        id?: string;
        order_id?: string;
        status?: string;
      };
    };
  };
}

interface StoredSquareOrder {
  id: string;
  employer_id: string;
  plan_key: 'single_post' | 'five_pack' | 'unlimited_monthly';
  credits_granted: number;
  target_job_id: string | null;
  status: string;
}

function readEnv(envObj: Record<string, unknown>, key: string): string | undefined {
  const val = envObj[key] ?? process.env[key];
  return typeof val === 'string' && val.trim() ? val.trim() : undefined;
}

function verifySquareSignature(
  rawBody: string,
  signatureHeader: string,
  signatureKey: string,
  notificationUrl: string
): boolean {
  const expectedBase64 = createHmac('sha256', signatureKey)
    .update(notificationUrl + rawBody, 'utf8')
    .digest('base64');

  const encoder = new TextEncoder();
  const expectedBytes = encoder.encode(expectedBase64);
  const receivedBytes = encoder.encode(signatureHeader.trim());

  if (expectedBytes.byteLength !== receivedBytes.byteLength) {
    return false;
  }

  return timingSafeEqual(expectedBytes, receivedBytes);
}

export async function GET() {
  return NextResponse.json({
    ok: true,
    endpoint: 'square-webhook',
    ready: true,
  });
}

export async function POST(req: Request) {
  try {
    const rawBody = await req.text();
    const signatureHeader = (req.headers.get('x-square-hmacsha256-signature') || '').trim();

    let cfEnv: Record<string, unknown> = {};
    try {
      const ctx = await getCloudflareContext({ async: true });
      cfEnv = (ctx.env || {}) as unknown as Record<string, unknown>;
    } catch {
      cfEnv = {};
    }

    const signatureKey = readEnv(cfEnv, 'SQUARE_WEBHOOK_SIGNATURE_KEY');
    const notificationUrl =
      readEnv(cfEnv, 'SQUARE_WEBHOOK_NOTIFICATION_URL') || DEFAULT_NOTIFICATION_URL;
    const supabaseUrl = readEnv(cfEnv, 'NEXT_PUBLIC_SUPABASE_URL');
    const serviceRoleKey = readEnv(cfEnv, 'SUPABASE_SERVICE_ROLE_KEY');

    if (!signatureKey || !signatureHeader) {
      return NextResponse.json(
        { error: 'Missing Square webhook signature or SQUARE_WEBHOOK_SIGNATURE_KEY.' },
        { status: 401 }
      );
    }

    const isValid = verifySquareSignature(
      rawBody,
      signatureHeader,
      signatureKey,
      notificationUrl
    );

    if (!isValid) {
      return NextResponse.json({ error: 'Invalid Square signature.' }, { status: 403 });
    }

    const event = JSON.parse(rawBody) as SquareWebhookPayload;
    if (event.type !== 'payment.updated') {
      return NextResponse.json({ received: true, ignored: event.type || 'unknown' });
    }

    const payment = event.data?.object?.payment;
    if (!payment || payment.status !== 'COMPLETED' || !payment.order_id) {
      return NextResponse.json({ received: true, paymentStatus: payment?.status || 'none' });
    }

    if (!supabaseUrl || !serviceRoleKey) {
      return NextResponse.json(
        { error: 'Missing Supabase service credentials.' },
        { status: 500 }
      );
    }

    const supabase = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false },
    });

    const { data: orderRow, error: orderErr } = await supabase
      .from('square_orders')
      .select('id, employer_id, plan_key, credits_granted, target_job_id, status')
      .eq('square_order_id', payment.order_id)
      .maybeSingle();

    if (orderErr || !orderRow) {
      return NextResponse.json({ received: true, matchedOrder: false });
    }

    const order = orderRow as StoredSquareOrder;

    if (order.status === 'completed') {
      return NextResponse.json({ received: true, alreadyFulfilled: true });
    }

    const { data: claimed } = await supabase
      .from('square_orders')
      .update({
        status: 'completed',
        square_payment_id: payment.id || null,
        completed_at: new Date().toISOString(),
      })
      .eq('id', order.id)
      .eq('status', 'pending')
      .select('id')
      .maybeSingle();

    if (!claimed) {
      return NextResponse.json({ received: true, alreadyFulfilled: true });
    }

    const { data: profile } = await supabase
      .from('profiles')
      .select('job_credits, unlimited_until')
      .eq('id', order.employer_id)
      .maybeSingle();

    const currentCredits = typeof profile?.job_credits === 'number' ? profile.job_credits : 0;

    if (order.plan_key === 'unlimited_monthly') {
      const baseDate =
        profile?.unlimited_until && new Date(profile.unlimited_until).getTime() > Date.now()
          ? new Date(profile.unlimited_until)
          : new Date();
      const nextExpiry = new Date(baseDate.getTime() + 30 * 86_400_000).toISOString();

      await supabase
        .from('profiles')
        .update({ unlimited_until: nextExpiry, role: 'employer' })
        .eq('id', order.employer_id);

      await supabase
        .from('companies')
        .update({ verified: true })
        .eq('owner_id', order.employer_id);
    } else {
      await supabase
        .from('profiles')
        .update({
          job_credits: currentCredits + order.credits_granted,
          role: 'employer',
        })
        .eq('id', order.employer_id);
    }

    if (order.target_job_id) {
      await supabase
        .from('jobs')
        .update({ is_featured: true, status: 'open' })
        .eq('id', order.target_job_id)
        .eq('employer_id', order.employer_id);
    }

    return NextResponse.json({ received: true, fulfilled: order.plan_key });
  } catch (err: unknown) {
    console.error('Square webhook error:', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Webhook processing failed.' },
      { status: 500 }
    );
  }
}
