import { NextResponse } from 'next/server';
import { createClient as createAdminClient } from '@supabase/supabase-js';
import { createClient as createServerSupabase } from '@/lib/supabase/server';
import { getRuntimeEnv } from '@/lib/env';

export const dynamic = 'force-dynamic';

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

export async function POST(req: Request) {
  try {
    const supabaseUser = await createServerSupabase();
    const {
      data: { user },
    } = await supabaseUser.auth.getUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const body = (await req.json()) as {
      name?: string;
      slug?: string;
      tagline?: string;
      industry?: string;
      companySize?: string;
      hqLocation?: string;
      workPolicy?: string;
      websiteUrl?: string;
      logoUrl?: string;
      bannerUrl?: string;
      whyWorkHere?: string;
      benefits?: string[];
      hiringSteps?: string[];
      culturePhotos?: string[];
      videoUrl?: string;
    };

    const name = (body.name || '').trim();
    if (!name) return NextResponse.json({ error: 'Company name is required.' }, { status: 400 });

    const env = await getRuntimeEnv(new URL(req.url).origin);
    const admin = createAdminClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
      auth: { persistSession: false },
    });

    const { data: existing } = await admin
      .from('companies')
      .select('id, slug')
      .eq('owner_id', user.id)
      .maybeSingle();

    const desiredSlug = slugify(body.slug || existing?.slug || name) || `company-${user.id.slice(0, 6)}`;

    const payload = {
      owner_id: user.id,
      name,
      slug: desiredSlug,
      tagline: (body.tagline || '').trim() || null,
      industry: (body.industry || '').trim() || null,
      company_size: (body.companySize || '').trim() || null,
      hq_location: (body.hqLocation || '').trim() || null,
      work_policy: (body.workPolicy || '').trim() || 'Onsite / Hybrid',
      website_url: (body.websiteUrl || '').trim() || null,
      logo_url: (body.logoUrl || '').trim() || null,
      banner_url: (body.bannerUrl || '').trim() || null,
      why_work_here: (body.whyWorkHere || '').trim() || null,
      benefits: (body.benefits || []).filter(Boolean),
      hiring_steps: (body.hiringSteps || []).filter(Boolean),
      culture_photos: (body.culturePhotos || []).filter(Boolean),
      video_url: (body.videoUrl || '').trim() || null,
      updated_at: new Date().toISOString(),
    };

    let saved;
    if (existing?.id) {
      const { data, error } = await admin
        .from('companies')
        .update(payload)
        .eq('id', existing.id)
        .select('*')
        .single();
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      saved = data;
    } else {
      const { data, error } = await admin
        .from('companies')
        .insert(payload)
        .select('*')
        .single();
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      saved = data;
    }

    // Sync company logo & slug onto employer's open jobs so homepage cards show logo immediately
    await admin
      .from('jobs')
      .update({
        company_name: name,
        company_slug: saved.slug,
        company_logo_url: saved.logo_url || null,
      })
      .eq('employer_id', user.id)
      .eq('is_external', false);

    return NextResponse.json({ ok: true, company: saved });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unable to save company hub.' },
      { status: 500 }
    );
  }
}
