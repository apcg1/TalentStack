import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { getSessionAdminContext } from '@/lib/security/admin';
import {
  extractCloudflareEdgeUsLocation,
  getClosestTargetUsCities,
  resolveUsLocationCoordinates,
  type NearbyCityOption,
} from '@/lib/jobs/us-geo';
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

  const hdrs = await headers();
  const [edge, { data: profile }, { count: openJobsCount }, { data: company }] =
    await Promise.all([
      extractCloudflareEdgeUsLocation(hdrs),
      ctx.adminDb.from('profiles').select('*').eq('id', ctx.userId).maybeSingle(),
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

  const profRec = (profile || {}) as Record<string, unknown>;
  const savedPrefLoc =
    typeof profRec.preferred_location === 'string' ? profRec.preferred_location.trim() : '';

  const resolvedEmployerLocation =
    company?.hq_location ||
    savedPrefLoc ||
    edge.locationLabel ||
    'Remote (United States)';

  const anchorPt = resolveUsLocationCoordinates(resolvedEmployerLocation);
  const nearbyTargetCities: NearbyCityOption[] =
    anchorPt.lat !== null && anchorPt.lon !== null
      ? getClosestTargetUsCities(anchorPt.lat, anchorPt.lon, 6, 160)
      : [];

  if (ctx.isAdmin) {
    return (
      <PostJobStudioClient
        defaultCompanyName={company?.name || 'TalentStack Enterprise'}
        defaultLocation={resolvedEmployerLocation}
        nearbyTargetCities={nearbyTargetCities}
        slotsRemaining={Math.max(
          10,
          Number(profRec.active_job_slots ?? 99) - (openJobsCount ?? 0)
        )}
        subscriptionTier="enterprise"
      />
    );
  }

  const now = Date.now();
  const slots = Number(profRec.active_job_slots ?? 0);
  const legacyCredits = Number(profRec.job_credits ?? 0);
  const status = String(profRec.subscription_status || 'inactive');
  const periodEndStr = profRec.current_period_end ? String(profRec.current_period_end) : null;
  const graceStr = profRec.grace_period_until ? String(profRec.grace_period_until) : null;

  const periodValid =
    status === 'active' && Boolean(periodEndStr) && new Date(periodEndStr!).getTime() > now;
  const graceValid =
    status === 'past_due' && Boolean(graceStr) && new Date(graceStr!).getTime() > now;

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
      defaultLocation={resolvedEmployerLocation}
      nearbyTargetCities={nearbyTargetCities}
      slotsRemaining={hasValidSub ? Math.max(1, slots - used) : legacyCredits}
      subscriptionTier={String(profRec.subscription_tier || 'single_post')}
    />
  );
}
