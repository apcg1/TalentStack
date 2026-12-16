import { redirect } from 'next/navigation';
import { getSessionAdminContext } from '@/lib/security/admin';
import PostJobStudioClient from '@/components/PostJobStudioClient';

export const dynamic = 'force-dynamic';

export default async function PostJobPage() {
  const ctx = await getSessionAdminContext();

  if (!ctx.isAuthenticated || !ctx.userId) {
    redirect('/login?next=/post-job');
  }

  if (!ctx.adminDb) {
    redirect('/pricing?reason=subscription_required');
  }

  const [{ data: profile }, { count: openJobsCount }, { data: company }] = await Promise.all([
    ctx.adminDb
      .from('profiles')
      .select(
        'job_credits, subscription_tier, subscription_status, active_job_slots, current_period_end, grace_period_until'
      )
      .eq('id', ctx.userId)
      .maybeSingle(),
    ctx.adminDb
      .from('jobs')
      .select('id', { count: 'exact', head: true })
      .eq('employer_id', ctx.userId)
      .eq('is_external', false)
      .eq('status', 'open'),
    ctx.adminDb
      .from('companies')
      .select('name, hq_location')
      .eq('owner_id', ctx.userId)
      .maybeSingle(),
  ]);

  if (ctx.isAdmin) {
    return (
      <PostJobStudioClient
        defaultCompanyName={company?.name || 'TalentStack Enterprise'}
        defaultLocation={company?.hq_location || 'Clark, NJ'}
        slotsRemaining={Math.max(10, (profile?.active_job_slots ?? 99) - (openJobsCount ?? 0))}
        subscriptionTier="enterprise"
      />
    );
  }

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
