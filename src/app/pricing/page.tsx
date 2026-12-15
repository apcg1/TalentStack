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

  const hdrs = await headers();
  const host = hdrs.get('host') || 'talentstack.allpowernj.workers.dev';
  const proto = host.includes('localhost') ? 'http' : 'https';
  const siteOrigin = `${proto}://${host}`;

  let isSignedIn = false;
  let jobCredits = 0;
  let unlimitedUntil: string | null = null;

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (user) {
      isSignedIn = true;
      const { data: profile } = await supabase
        .from('profiles')
        .select('job_credits, unlimited_until')
        .eq('id', user.id)
        .maybeSingle();

      jobCredits = typeof profile?.job_credits === 'number' ? profile.job_credits : 0;
      unlimitedUntil = profile?.unlimited_until ?? null;
    }
  } catch {
    // Allow public view of pricing tiers
  }

  return (
    <PricingCheckoutClient
      isSignedIn={isSignedIn}
      jobCredits={jobCredits}
      unlimitedUntil={unlimitedUntil}
      checkoutSuccess={checkoutSuccess}
      siteOrigin={siteOrigin}
    />
  );
}
