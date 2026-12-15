import type { MetadataRoute } from 'next';
import { createClient } from '@supabase/supabase-js';

export const dynamic = 'force-dynamic';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = 'https://talentstack.allpowernj.workers.dev';

  const entries: MetadataRoute.Sitemap = [
    { url: `${baseUrl}/`, changeFrequency: 'hourly', priority: 1.0 },
    { url: `${baseUrl}/pricing`, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${baseUrl}/resume-builder`, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${baseUrl}/post-job`, changeFrequency: 'weekly', priority: 0.8 },
  ];

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!supabaseUrl || !supabaseKey) {
    return entries;
  }

  try {
    const supabase = createClient(supabaseUrl, supabaseKey);
    const [{ data: jobs }, { data: companies }] = await Promise.all([
      supabase
        .from('jobs')
        .select('id, created_at')
        .eq('status', 'open')
        .eq('is_external', false)
        .order('created_at', { ascending: false })
        .limit(1000),
      supabase.from('companies').select('slug, updated_at').limit(500),
    ]);

    for (const job of jobs || []) {
      entries.push({
        url: `${baseUrl}/jobs/${job.id}`,
        lastModified: new Date(job.created_at),
        changeFrequency: 'daily',
        priority: 0.9,
      });
    }

    for (const company of companies || []) {
      entries.push({
        url: `${baseUrl}/companies/${company.slug}`,
        lastModified: company.updated_at ? new Date(company.updated_at) : new Date(),
        changeFrequency: 'weekly',
        priority: 0.7,
      });
    }
  } catch {
    // Return base entries if database lookup fails
  }

  return entries;
}
