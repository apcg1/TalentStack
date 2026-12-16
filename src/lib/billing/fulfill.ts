import type { SupabaseClient } from '@supabase/supabase-js';
import { SUBSCRIPTION_PLANS, type SubscriptionPlanKey } from '@/lib/billing/plans';

export class FulfillmentError extends Error {
  public readonly retryable = true;
  constructor(message: string) {
    super(message);
    this.name = 'FulfillmentError';
  }
}

function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

/**
 * Produces a deterministic <= 39-char Square idempotency key (Square's limit is 45 chars).
 */
export async function deriveSquareIdempotencyKey(seed: string): Promise<string> {
  const enc = new TextEncoder();
  const digest = await crypto.subtle.digest('SHA-256', enc.encode(seed));
  const hex = bytesToHex(new Uint8Array(digest)).slice(0, 36);
  return `ts_${hex}`;
}

export function normalizeAttemptKey(rawAttemptId?: string | null): string {
  const cleaned = typeof rawAttemptId === 'string' ? rawAttemptId.trim() : '';
  if (cleaned.length >= 8 && cleaned.length <= 128) {
    return cleaned;
  }
  // Fallback 2-minute bucket prevents rapid double-clicks / retries even if client omits attemptId
  const twoMinBucket = Math.floor(Date.now() / 120_000);
  return `bucket_${twoMinBucket}`;
}

export interface OrderRecordState {
  id: string;
  status: string;
  square_payment_id: string | null;
  square_order_id: string | null;
}

/**
 * Finds an existing order for this attempt (or creates a pending order BEFORE charging Square)
 * so database connectivity is verified up front and retries reuse the same order & idempotency key.
 */
export async function getOrCreateAttemptOrder(
  admin: SupabaseClient,
  params: {
    employerId: string;
    planKey: string;
    slotsGranted: number;
    creditsGranted: number;
    amountCents: number;
    isRenewal: boolean;
    attemptMarker: string;
  }
): Promise<OrderRecordState> {
  const markerValue = `attempt:${params.attemptMarker}`;

  const { data: existing, error: lookupErr } = await admin
    .from('square_orders')
    .select('id, status, square_payment_id, square_order_id')
    .eq('employer_id', params.employerId)
    .eq('plan_key', params.planKey)
    .eq('square_payment_link_id', markerValue)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (lookupErr) {
    throw new Error(`Failed checking existing payment orders: ${lookupErr.message}`);
  }

  if (existing && existing.status !== 'failed') {
    return {
      id: String(existing.id),
      status: String(existing.status),
      square_payment_id: existing.square_payment_id ?? null,
      square_order_id: existing.square_order_id ?? null,
    };
  }

  const { data: created, error: insertErr } = await admin
    .from('square_orders')
    .insert({
      employer_id: params.employerId,
      plan_key: params.planKey,
      credits_granted: params.creditsGranted,
      slots_granted: params.slotsGranted,
      amount_cents: params.amountCents,
      currency: 'USD',
      square_payment_link_id: markerValue,
      is_renewal: params.isRenewal,
      status: 'pending',
    })
    .select('id, status, square_payment_id, square_order_id')
    .single();

  if (insertErr || !created) {
    throw new Error(
      `Unable to initialize order record before payment: ${insertErr?.message || 'Unknown DB error'}`
    );
  }

  return {
    id: String(created.id),
    status: String(created.status),
    square_payment_id: created.square_payment_id ?? null,
    square_order_id: created.square_order_id ?? null,
  };
}

/**
 * Persists Square's payment identifiers as 'paid_unfulfilled' immediately after a completed charge,
 * then applies all profile/company/job entitlements (checking every DB error), and ONLY marks the
 * order 'completed' after every entitlement update succeeds.
 */
export async function fulfillSubscriptionOrder(
  admin: SupabaseClient,
  params: {
    orderId: string;
    employerId: string;
    planKey: SubscriptionPlanKey;
    squarePaymentId: string | null;
    squareOrderId: string | null;
    cardId?: string | null;
  }
): Promise<{ nextPeriodEnd: string; activeSlots: number }> {
  const plan = SUBSCRIPTION_PLANS[params.planKey];
  const nextPeriodEnd = new Date(Date.now() + plan.cycleDays * 86_400_000).toISOString();

  // Step 1: Record payment reference as 'paid_unfulfilled' so charge evidence is never lost
  const { error: stageErr } = await admin
    .from('square_orders')
    .update({
      status: 'paid_unfulfilled',
      square_payment_id: params.squarePaymentId || undefined,
      square_order_id: params.squareOrderId || undefined,
    })
    .eq('id', params.orderId)
    .neq('status', 'completed');

  if (stageErr) {
    throw new FulfillmentError(
      `Payment succeeded, but staging order ${params.orderId} failed: ${stageErr.message}`
    );
  }

  // Step 2: Activate employer subscription & job slots FIRST, verifying row update
  const profilePatch: Record<string, unknown> = {
    role: 'employer',
    subscription_tier: plan.key,
    subscription_status: 'active',
    active_job_slots: plan.activeSlots,
    current_period_end: nextPeriodEnd,
    grace_period_until: null,
    monthly_hunt_quota: plan.monthlyHuntQuota,
    hunts_used_this_period: 0,
    auto_renew: true,
  };
  if (params.cardId) {
    profilePatch.default_square_card_id = params.cardId;
  }

  const { data: updatedProfile, error: profileErr } = await admin
    .from('profiles')
    .update(profilePatch)
    .eq('id', params.employerId)
    .select('id')
    .maybeSingle();

  if (profileErr || !updatedProfile) {
    throw new FulfillmentError(
      `Payment succeeded, but updating employer subscription failed: ${
        profileErr?.message || 'Employer profile not found'
      }. Retry safely — you will not be charged twice.`
    );
  }

  // Step 3: Grant verified company badge if included on tier
  if (plan.includesVerifiedBadge) {
    const { error: verifyErr } = await admin
      .from('companies')
      .update({ verified: true })
      .eq('owner_id', params.employerId);

    if (verifyErr) {
      throw new FulfillmentError(
        `Subscription active, but company badge update failed: ${verifyErr.message}. Retry safely to finalize.`
      );
    }
  }

  // Step 4: Re-open up to plan.activeSlots jobs that were previously paused by billing expiration
  const { data: pausedJobs, error: pausedQueryErr } = await admin
    .from('jobs')
    .select('id')
    .eq('employer_id', params.employerId)
    .eq('paused_by_billing', true)
    .limit(plan.activeSlots);

  if (pausedQueryErr) {
    throw new FulfillmentError(
      `Subscription active, but checking paused jobs failed: ${pausedQueryErr.message}`
    );
  }

  if (pausedJobs && pausedJobs.length > 0) {
    const resumeIds = pausedJobs.map((j) => String(j.id));
    const { error: resumeErr } = await admin
      .from('jobs')
      .update({ status: 'open', paused_by_billing: false })
      .in('id', resumeIds)
      .eq('employer_id', params.employerId);

    if (resumeErr) {
      throw new FulfillmentError(
        `Subscription active, but re-opening paused roles failed: ${resumeErr.message}`
      );
    }
  }

  // Step 5: Finalize order status to 'completed' ONLY after all entitlements succeeded
  const { error: completeErr } = await admin
    .from('square_orders')
    .update({
      status: 'completed',
      square_payment_id: params.squarePaymentId || undefined,
      square_order_id: params.squareOrderId || undefined,
      completed_at: new Date().toISOString(),
    })
    .eq('id', params.orderId);

  if (completeErr) {
    throw new FulfillmentError(
      `Subscription active, but finalizing order receipt failed: ${completeErr.message}`
    );
  }

  return { nextPeriodEnd, activeSlots: plan.activeSlots };
}
