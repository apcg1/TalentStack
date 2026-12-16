import type { MetadataRoute } from 'next';
import { headers } from 'next/headers';
import { createClient } from '@supabase/supabase-js';
import { getRuntimeEnv } from '@/lib/env';

export const dynamic = 'force-dynamic';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const hdrs = await headers();
  const host = hdrs.get('host') || 'talentstack.allpowernj.workers.dev';
  const proto = host.includes('localhost') ? 'http' : 'https';
  const env = await getRuntimeEnv(`${proto}://${host}`);
  const baseUrl = env.siteUrl;

  const entries: MetadataRoute.Sitemap = [
    { url: `${baseUrl}/`, changeFrequency: 'hourly', priority: 1.0 },
    { url: `${baseUrl}/pricing`, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${baseUrl}/post-job`, changeFrequency: 'weekly', priority: 0.85 },
    { url: `${baseUrl}/login`, changeFrequency: 'monthly', priority: 0.7 },
    { url: `${baseUrl}/forgot-password`, changeFrequency: 'monthly', priority: 0.5 },
    { url: `${baseUrl}/terms`, changeFrequency: 'monthly', priority: 0.6 },
    { url: `${baseUrl}/privacy`, changeFrequency: 'monthly', priority: 0.6 },
    { url: `${baseUrl}/disclaimer`, changeFrequency: 'monthly', priority: 0.6 },
  ];

  if (!env.supabaseUrl || !env.supabasePublishableKey) return entries;

  try {
    const supabase = createClient(env.supabaseUrl, env.supabasePublishableKey);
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
        priority: 0.8,
      });
    }
  } catch {
    // return core routes if DB unreachable
  }

  return entries;
}
