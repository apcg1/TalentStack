import { headers } from 'next/headers';
import { createClient } from '@/lib/supabase/server';
import PricingCheckoutClient from '@/components/PricingCheckoutClient';

export const dynamic = 'force-dynamic';

export default async function PricingPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const checkoutSuccess = params.checkout === 'success';
  const redirectReason = typeof params.reason === 'string' ? params.reason : null;

  const hdrs = await headers();
  const host = hdrs.get('host') || 'talentstack.allpowernj.workers.dev';
  const proto = host.includes('localhost') ? 'http' : 'https';
  const siteOrigin = `${proto}://${host}`;

  let isSignedIn = false;
  let activeSlots = 0;
  let openJobsUsed = 0;
  let subscriptionTier = 'none';
  let subscriptionStatus = 'inactive';
  let currentPeriodEnd: string | null = null;

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (user) {
      isSignedIn = true;
      const [{ data: profile }, { count }] = await Promise.all([
        supabase
          .from('profiles')
          .select('active_job_slots, subscription_tier, subscription_status, current_period_end')
          .eq('id', user.id)
          .maybeSingle(),
        supabase
          .from('jobs')
          .select('id', { count: 'exact', head: true })
          .eq('employer_id', user.id)
          .eq('is_external', false)
          .eq('status', 'open'),
      ]);

      activeSlots = profile?.active_job_slots ?? 0;
      openJobsUsed = count ?? 0;
      subscriptionTier = profile?.subscription_tier || 'none';
      subscriptionStatus = profile?.subscription_status || 'inactive';
      currentPeriodEnd = profile?.current_period_end ?? null;
    }
  } catch {
    // Public pricing view allowed
  }

  return (
    <PricingCheckoutClient
      isSignedIn={isSignedIn}
      activeSlots={activeSlots}
      openJobsUsed={openJobsUsed}
      subscriptionTier={subscriptionTier}
      subscriptionStatus={subscriptionStatus}
      currentPeriodEnd={currentPeriodEnd}
      checkoutSuccess={checkoutSuccess}
      redirectReason={redirectReason}
      siteOrigin={siteOrigin}
    />
  );
}
