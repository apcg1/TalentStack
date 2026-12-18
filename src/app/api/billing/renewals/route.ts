import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { getRuntimeEnv } from '@/lib/env';
import { SUBSCRIPTION_PLANS, type SubscriptionPlanKey } from '@/lib/billing/plans';
import { buildDunningAlertEmail, sendTransactionalEmail } from '@/lib/email/resend';
import { scheduleJobIndexingHook } from '@/lib/seo/indexing';
import {
  deriveSquareIdempotencyKey,
  fulfillSubscriptionOrder,
  getOrCreateAttemptOrder,
} from '@/lib/billing/fulfill';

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
    let fulfillmentErrors = 0;

    // 1. Charge due active subscriptions with deterministic per-cycle idempotency
    const { data: dueProfiles, error: dueErr } = await admin
      .from('profiles')
      .select(
        'id, subscription_tier, current_period_end, square_customer_id, default_square_card_id, billing_company, billing_email, auto_renew'
      )
      .eq('subscription_status', 'active')
      .lte('current_period_end', nowIso)
      .limit(100);

    if (dueErr) {
      return NextResponse.json({ error: dueErr.message }, { status: 500 });
    }

    for (const prof of dueProfiles || []) {
      const planKey = prof.subscription_tier as SubscriptionPlanKey;
      const plan = SUBSCRIPTION_PLANS[planKey];

      if (!prof.auto_renew || !plan) {
        const { error: cancelErr } = await admin
          .from('profiles')
          .update({ subscription_status: 'canceled', active_job_slots: 0 })
          .eq('id', prof.id);

        if (!cancelErr) {
          const { data: closedBillingJobs } = await admin
            .from('jobs')
            .update({ status: 'closed', paused_by_billing: true })
            .eq('employer_id', prof.id)
            .eq('is_external', false)
            .eq('status', 'open')
            .select('id');
          for (const cj of closedBillingJobs || []) {
            await scheduleJobIndexingHook(env, String(cj.id), 'URL_DELETED');
          }
          pausedExpired++;
        }
        continue;
      }

      let paid = false;
      if (prof.square_customer_id && prof.default_square_card_id && env.squareAccessToken) {
        const cycleAnchor = prof.current_period_end || 'cycle_0';
        const renewalIdemKey = await deriveSquareIdempotencyKey(
          `renew:${prof.id}:${plan.key}:${cycleAnchor}`
        );

        try {
          const orderState = await getOrCreateAttemptOrder(admin, {
            employerId: prof.id,
            planKey: plan.key,
            slotsGranted: plan.activeSlots,
            creditsGranted: 0,
            amountCents: plan.amountCents,
            isRenewal: true,
            attemptMarker: renewalIdemKey,
          });

          let squarePaymentId = orderState.square_payment_id;
          let squareOrderId = orderState.square_order_id;

          if (orderState.status === 'completed') {
            paid = true;
          } else {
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
                  idempotency_key: renewalIdemKey,
                  source_id: prof.default_square_card_id,
                  customer_id: prof.square_customer_id,
                  location_id: env.squareLocationId,
                  autocomplete: true,
                  amount_money: { amount: plan.amountCents, currency: 'USD' },
                  reference_id: orderState.id,
                  note: `30-Day Auto-Renewal: ${plan.name}`,
                }),
              });

              const payData = (await payRes.json()) as {
                payment?: { id?: string; order_id?: string; status?: string };
              };

              if (payRes.ok && payData.payment?.status === 'COMPLETED') {
                squarePaymentId = payData.payment.id || null;
                squareOrderId = payData.payment.order_id || null;
              } else {
                await admin
                  .from('square_orders')
                  .update({ status: 'failed' })
                  .eq('id', orderState.id)
                  .eq('status', 'pending');
              }
            }

            if (squarePaymentId || orderState.status === 'paid_unfulfilled') {
              paid = true;
              await fulfillSubscriptionOrder(admin, {
                orderId: orderState.id,
                employerId: prof.id,
                planKey: plan.key,
                squarePaymentId,
                squareOrderId,
                cardId: prof.default_square_card_id,
              });
              renewed++;
            }
          }
        } catch (err) {
          console.error('Renewal fulfillment error for employer', prof.id, err);
          fulfillmentErrors++;
          // If charge already succeeded (paid === true), do NOT push account into past_due!
          // Next cron sweep will re-run fulfillSubscriptionOrder idempotently without charging again.
          if (paid) {
            continue;
          }
        }
      }

      if (!paid) {
        const graceUntil = new Date(Date.now() + 3 * 86_400_000);
        const { error: graceErr } = await admin
          .from('profiles')
          .update({
            subscription_status: 'past_due',
            grace_period_until: graceUntil.toISOString(),
          })
          .eq('id', prof.id);

        if (!graceErr) {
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
    }

    // 2. Auto-pause open jobs for past_due accounts whose 3-day grace window expired
    const { data: expiredGrace } = await admin
      .from('profiles')
      .select('id')
      .eq('subscription_status', 'past_due')
      .lte('grace_period_until', nowIso)
      .limit(100);

    for (const exp of expiredGrace || []) {
      const { error: deactErr } = await admin
        .from('profiles')
        .update({ subscription_status: 'inactive', active_job_slots: 0 })
        .eq('id', exp.id);

      if (!deactErr) {
        const { data: graceClosedJobs } = await admin
          .from('jobs')
          .update({ status: 'closed', paused_by_billing: true })
          .eq('employer_id', exp.id)
          .eq('is_external', false)
          .eq('status', 'open')
          .select('id');
        for (const gj of graceClosedJobs || []) {
          await scheduleJobIndexingHook(env, String(gj.id), 'URL_DELETED');
        }
        pausedExpired++;
      }
    }

    return NextResponse.json({
      ok: true,
      renewed,
      enteredGrace,
      pausedExpired,
      fulfillmentErrors,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Renewal sweep failed.' },
      { status: 500 }
    );
  }
}
