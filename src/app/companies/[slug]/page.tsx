import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import { createClient } from '@supabase/supabase-js';
import { getRuntimeEnv } from '@/lib/env';
import CompanyStorefrontClient from '@/components/CompanyStorefrontClient';

export const dynamic = 'force-dynamic';

export default async function CompanyStorefrontPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const hdrs = await headers();
  const host = hdrs.get('host') || 'talentstack.allpowernj.workers.dev';
  const proto = host.includes('localhost') ? 'http' : 'https';
  const env = await getRuntimeEnv(`${proto}://${host}`);

  const supabase = createClient(env.supabaseUrl, env.supabasePublishableKey);

  const { data: company } = await supabase
    .from('companies')
    .select('*')
    .eq('slug', slug)
    .maybeSingle();

  if (!company) notFound();

  const { data: jobs } = await supabase
    .from('jobs')
    .select('id, title, location, work_mode, salary_range, employment_type, logic_enabled, created_at')
    .eq('employer_id', company.owner_id)
    .eq('status', 'open')
    .eq('is_external', false)
    .order('created_at', { ascending: false });

  return (
    <CompanyStorefrontClient
      company={{
        ...company,
        benefits: Array.isArray(company.benefits) ? company.benefits : [],
        hiring_steps: Array.isArray(company.hiring_steps) ? company.hiring_steps : [],
      }}
      jobs={jobs || []}
      pageUrl={`${proto}://${host}/companies/${company.slug}`}
    />
  );
}
