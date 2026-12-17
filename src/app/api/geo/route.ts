import { NextResponse } from 'next/server';
import { createClient as createAdminClient } from '@supabase/supabase-js';
import { createClient as createServerSupabase } from '@/lib/supabase/server';
import { getRuntimeEnv } from '@/lib/env';
import {
  extractCloudflareEdgeUsLocation,
  getClosestTargetUsCities,
  resolveUsLocationCoordinates,
  sanitizeJobFilterPreferences,
  type JobFilterPreferences,
  type NearbyCityOption,
} from '@/lib/jobs/us-geo';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    const reqUrl = new URL(req.url);
    const queryLoc = (reqUrl.searchParams.get('location') || '').trim();
    const queryLat = reqUrl.searchParams.get('lat');
    const queryLon = reqUrl.searchParams.get('lon');

    const env = await getRuntimeEnv(reqUrl.origin);
    const edge = await extractCloudflareEdgeUsLocation(req.headers);

    let isSignedIn = false;
    let userRole: 'admin' | 'employer' | 'candidate' | null = null;
    let savedLocation: string | null = null;
    let savedFilters: JobFilterPreferences | null = null;

    try {
      const supabaseUser = await createServerSupabase();
      const {
        data: { user },
      } = await supabaseUser.auth.getUser();

      if (user && env.supabaseUrl && env.supabaseServiceRoleKey) {
        isSignedIn = true;
        const adminDb = createAdminClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
          auth: { persistSession: false },
        });

        const [{ data: prof }, { data: company }] = await Promise.all([
          adminDb.from('profiles').select('*').eq('id', user.id).maybeSingle(),
          adminDb
            .from('companies')
            .select('hq_location')
            .eq('owner_id', user.id)
            .maybeSingle(),
        ]);

        const profRec = (prof || {}) as Record<string, unknown>;
        const rawRole = String(profRec.role || user.user_metadata?.role || 'candidate');
        userRole =
          rawRole === 'admin' ? 'admin' : rawRole === 'employer' ? 'employer' : 'candidate';

        const metaFilters = user.user_metadata?.default_job_filters as
          | Partial<JobFilterPreferences>
          | undefined;
        const dbFilters = profRec.default_job_filters as
          | Partial<JobFilterPreferences>
          | undefined;

        const chosenFilterObj =
          dbFilters && Object.keys(dbFilters).length > 0 ? dbFilters : metaFilters;

        if (chosenFilterObj && Object.keys(chosenFilterObj).length > 0) {
          savedFilters = sanitizeJobFilterPreferences(chosenFilterObj);
        }

        const prefLoc =
          (typeof profRec.preferred_location === 'string' && profRec.preferred_location.trim()) ||
          (typeof user.user_metadata?.preferred_location === 'string' &&
            user.user_metadata.preferred_location.trim()) ||
          (company?.hq_location ? String(company.hq_location).trim() : '');

        if (prefLoc) {
          savedLocation = prefLoc;
        }
      }
    } catch {
      // Non-blocking if signed out
    }

    // Priority order for active anchor point:
    // 1. Explicit query ?lat=&lon= (from user clicking "Locate Me" GPS)
    // 2. Explicit query ?location= (from user typing a city/state)
    // 3. Signed-in user's saved custom anchorLocation (if useAutoLocation === false) or savedLocation
    // 4. Cloudflare Edge US Geolocation (zero-popup city/state near user)
    let activeLabel = '';
    let activeState: string | null = null;
    let activeLat: number | null = null;
    let activeLon: number | null = null;
    let source: 'gps' | 'query' | 'profile' | 'edge' | 'us_default' = 'us_default';

    if (queryLat !== null && queryLon !== null) {
      const latNum = Number(queryLat);
      const lonNum = Number(queryLon);
      if (!Number.isNaN(latNum) && !Number.isNaN(lonNum)) {
        const nearest = getClosestTargetUsCities(latNum, lonNum, 1, 800)[0];
        activeLabel = nearest ? nearest.label : 'United States';
        activeState = nearest ? nearest.state : null;
        activeLat = latNum;
        activeLon = lonNum;
        source = 'gps';
      }
    } else if (queryLoc) {
      const resolved = resolveUsLocationCoordinates(queryLoc);
      activeLabel = resolved.label;
      activeState = resolved.stateCode;
      activeLat = resolved.lat;
      activeLon = resolved.lon;
      source = 'query';
    } else if (
      savedFilters &&
      !savedFilters.useAutoLocation &&
      savedFilters.anchorLocation.trim()
    ) {
      const resolved = resolveUsLocationCoordinates(savedFilters.anchorLocation);
      activeLabel = resolved.label;
      activeState = resolved.stateCode;
      activeLat = resolved.lat;
      activeLon = resolved.lon;
      source = 'profile';
    } else if (edge.locationLabel && edge.lat !== null && edge.lon !== null) {
      activeLabel = edge.locationLabel;
      activeState = edge.stateCode;
      activeLat = edge.lat;
      activeLon = edge.lon;
      source = 'edge';
    } else if (savedLocation) {
      const resolved = resolveUsLocationCoordinates(savedLocation);
      activeLabel = resolved.label;
      activeState = resolved.stateCode;
      activeLat = resolved.lat;
      activeLon = resolved.lon;
      source = 'profile';
    }

    let closestCities: NearbyCityOption[] = [];
    if (activeLat !== null && activeLon !== null) {
      closestCities = getClosestTargetUsCities(activeLat, activeLon, 8, 220);
    }

    return NextResponse.json({
      ok: true,
      isSignedIn,
      userRole,
      source,
      detectedLocation: edge.locationLabel || savedLocation || '',
      activeLocation: activeLabel,
      stateCode: activeState,
      lat: activeLat,
      lon: activeLon,
      closestCities,
      savedFilters,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : 'Geo lookup failed.',
        closestCities: [],
      },
      { status: 200 }
    );
  }
}
