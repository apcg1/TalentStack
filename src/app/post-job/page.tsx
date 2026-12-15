import { redirect } from 'next/navigation';
import { createClient as createAdminClient } from '@supabase/supabase-js';
import { createClient as createServerSupabase } from '@/lib/supabase/server';
import { getRuntimeEnv } from '@/lib/env';
import PostJobStudioClient from '@/components/PostJobStudioClient';

export const dynamic = 'force-dynamic';

export default async function PostJobPage() {
  const supabaseUser = await createServerSupabase();
  const {
    data: { user },
  } = await supabaseUser.auth.getUser();

  if (!user) {
    redirect('/login?next=/post-job');
  }

  const env = await getRuntimeEnv();
  const admin = createAdminClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
    auth: { persistSession: false },
  });

  const [{ data: profile }, { count: openJobsCount }, { data: company }] = await Promise.all([
    admin
      .from('profiles')
      .select(
        'job_credits, subscription_tier, subscription_status, active_job_slots, current_period_end, grace_period_until'
      )
      .eq('id', user.id)
      .maybeSingle(),
    admin
      .from('jobs')
      .select('id', { count: 'exact', head: true })
      .eq('employer_id', user.id)
      .eq('is_external', false)
      .eq('status', 'open'),
    admin
      .from('companies')
      .select('name, hq_location')
      .eq('owner_id', user.id)
      .maybeSingle(),
  ]);

  const now = Date.now();
  const slots = profile?.active_job_slots ?? 0;
  const legacyCredits = profile?.job_credits ?? 0;
  const status = profile?.subscription_status || 'inactive';
  const periodValid =
    status === 'active' &&
    Boolean(profile?.current_period_end) &&
    new Date(profile!.current_period_end!).getTime() > now;
  const graceValid =
    status === 'past_due' &&
    Boolean(profile?.grace_period_until) &&
    new Date(profile!.grace_period_until!).getTime() > now;

  const hasValidSub = slots > 0 && (periodValid || graceValid);
  const used = openJobsCount ?? 0;

  // HARD REDIRECT TO /pricing WHEN EMPLOYER HAS NO ACTIVE PLAN OR ZERO AVAILABLE SLOTS
  if (!hasValidSub && legacyCredits <= 0) {
    redirect('/pricing?reason=subscription_required');
  }

  if (hasValidSub && used >= slots && legacyCredits <= 0) {
    redirect('/pricing?reason=no_slots');
  }

  return (
    <PostJobStudioClient
      defaultCompanyName={company?.name || ''}
      defaultLocation={company?.hq_location || 'Newark, NJ'}
      slotsRemaining={hasValidSub ? Math.max(1, slots - used) : legacyCredits}
      subscriptionTier={profile?.subscription_tier || 'single_post'}
    />
  );
}
