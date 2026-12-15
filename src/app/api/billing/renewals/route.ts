import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { getRuntimeEnv } from '@/lib/env';
import { SUBSCRIPTION_PLANS, type SubscriptionPlanKey } from '@/lib/billing/plans';
import { buildDunningAlertEmail, sendTransactionalEmail } from '@/lib/email/resend';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const url = new URL(req.url);
    const env = await getRuntimeEnv(url.origin);
    const bearer = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '').trim();
    const secret = url.searchParams.get('secret') || bearer;

    if (!env.syncSecret || secret !== env.syncSecret) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const admin = createClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
      auth: { persistSession: false },
    });

    const nowIso = new Date().toISOString();
    let renewed = 0;
    let enteredGrace = 0;
    let pausedExpired = 0;

    // 1. Charge due active subscriptions with auto_renew = true
    const { data: dueProfiles } = await admin
      .from('profiles')
      .select(
        'id, subscription_tier, square_customer_id, default_square_card_id, billing_company, billing_email, auto_renew'
      )
      .eq('subscription_status', 'active')
      .lte('current_period_end', nowIso)
      .limit(100);

    for (const prof of dueProfiles || []) {
      const planKey = prof.subscription_tier as SubscriptionPlanKey;
      const plan = SUBSCRIPTION_PLANS[planKey];

      if (!prof.auto_renew || !plan) {
        await admin
          .from('profiles')
          .update({ subscription_status: 'canceled', active_job_slots: 0 })
          .eq('id', prof.id);
        await admin
          .from('jobs')
          .update({ status: 'closed', paused_by_billing: true })
          .eq('employer_id', prof.id)
          .eq('is_external', false)
          .eq('status', 'open');
        pausedExpired++;
        continue;
      }

      let paid = false;
      if (prof.square_customer_id && prof.default_square_card_id && env.squareAccessToken) {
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
            source_id: prof.default_square_card_id,
            customer_id: prof.square_customer_id,
            location_id: env.squareLocationId,
            autocomplete: true,
            amount_money: { amount: plan.amountCents, currency: 'USD' },
            note: `30-Day Auto-Renewal: ${plan.name}`,
          }),
        });
        const payData = (await payRes.json()) as {
          payment?: { id?: string; order_id?: string; status?: string };
        };
        if (payRes.ok && payData.payment?.status === 'COMPLETED') {
          paid = true;
          const nextEnd = new Date(Date.now() + plan.cycleDays * 86_400_000).toISOString();
          await admin.from('square_orders').insert({
            employer_id: prof.id,
            plan_key: plan.key,
            slots_granted: plan.activeSlots,
            amount_cents: plan.amountCents,
            currency: 'USD',
            square_order_id: payData.payment.order_id || null,
            square_payment_id: payData.payment.id || null,
            is_renewal: true,
            status: 'completed',
            completed_at: nowIso,
          });
          await admin
            .from('profiles')
            .update({
              current_period_end: nextEnd,
              grace_period_until: null,
              hunts_used_this_period: 0,
            })
            .eq('id', prof.id);
          renewed++;
        }
      }

      if (!paid) {
        const graceUntil = new Date(Date.now() + 3 * 86_400_000);
        await admin
          .from('profiles')
          .update({
            subscription_status: 'past_due',
            grace_period_until: graceUntil.toISOString(),
          })
          .eq('id', prof.id);

        if (prof.billing_email) {
          await sendTransactionalEmail(env, {
            to: prof.billing_email,
            subject: 'Action Required: TalentStack Renewal Payment Failed (3-Day Grace Period)',
            html: buildDunningAlertEmail({
              companyName: prof.billing_company || 'Employer Account',
              planName: plan.shortName,
              graceDeadline: graceUntil.toLocaleDateString('en-US', {
                month: 'short',
                day: 'numeric',
                year: 'numeric',
              }),
              billingUrl: `${env.siteUrl}/settings/billing`,
            }),
          });
        }
        enteredGrace++;
      }
    }

    // 2. Auto-pause open jobs for past_due accounts whose 3-day grace window expired
    const { data: expiredGrace } = await admin
      .from('profiles')
      .select('id')
      .eq('subscription_status', 'past_due')
      .lte('grace_period_until', nowIso)
      .limit(100);

    for (const exp of expiredGrace || []) {
      await admin
        .from('profiles')
        .update({ subscription_status: 'inactive', active_job_slots: 0 })
        .eq('id', exp.id);
      await admin
        .from('jobs')
        .update({ status: 'closed', paused_by_billing: true })
        .eq('employer_id', exp.id)
        .eq('is_external', false)
        .eq('status', 'open');
      pausedExpired++;
    }

    return NextResponse.json({ ok: true, renewed, enteredGrace, pausedExpired });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Renewal sweep failed.' },
      { status: 500 }
    );
  }
}
