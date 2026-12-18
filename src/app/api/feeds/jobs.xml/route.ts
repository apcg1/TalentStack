import { createClient } from '@supabase/supabase-js';
import { getRuntimeEnv } from '@/lib/env';
import { loadSyndicationConfig } from '@/lib/ai/config';
import { isStrictUsLocation } from '@/lib/jobs/usa';

export const dynamic = 'force-dynamic';

interface XmlJobRow {
  id: string;
  title: string;
  company_name: string;
  location: string;
  salary_range: string | null;
  work_mode: string | null;
  employment_type: string | null;
  description: string | null;
  required_skills: string[] | null;
  is_featured: boolean | null;
  created_at: string;
  expires_at: string | null;
}

function cdata(value: string | null | undefined): string {
  const safe = (value || '').replace(/\]\]>/g, ']]]]><![CDATA[>');
  return `<![CDATA[${safe}]]>`;
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function formatHtmlDescription(description: string, skills: string[] | null): string {
  const paragraphs = description
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p>${escapeHtml(p).replace(/\n/g, '<br />')}</p>`)
    .join('');

  const skillsBlock =
    Array.isArray(skills) && skills.length > 0
      ? `<p><strong>Required Skills:</strong></p><ul>${skills
          .map((s) => `<li>${escapeHtml(s)}</li>`)
          .join('')}</ul>`
      : '';

  return `${paragraphs}${skillsBlock}`;
}

function parseCityState(rawLocation: string): { city: string; state: string } {
  const cleaned = rawLocation.replace(/\(.*?\)/g, '').trim();
  if (/^remote$/i.test(cleaned)) return { city: '', state: '' };
  const parts = cleaned.split(',').map((p) => p.trim());
  return { city: parts[0] || '', state: parts[1] || '' };
}

function formatJoobleDate(iso: string): string {
  const d = new Date(iso);
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  return `${dd}.${mm}.${d.getUTCFullYear()}`;
}

const JOB_TYPE_STANDARD: Record<string, string> = {
  FULL_TIME: 'Full-time',
  PART_TIME: 'Part-time',
  CONTRACTOR: 'Contract',
  TEMPORARY: 'Temporary',
  INTERN: 'Internship',
};

const JOB_TYPE_JOOBLE: Record<string, string> = {
  FULL_TIME: 'full-time',
  PART_TIME: 'part-time',
  CONTRACTOR: 'contract',
  TEMPORARY: 'temporary',
  INTERN: 'internship',
};

export async function GET(req: Request) {
  try {
    const reqUrl = new URL(req.url);
    const origin = reqUrl.origin;
    const partner = (reqUrl.searchParams.get('partner') || '').trim().toLowerCase();
    const env = await getRuntimeEnv(origin);

    const syndicationCfg = await loadSyndicationConfig(env);
    if (!syndicationCfg.outboundXmlEnabled) {
      return new Response('<?xml version="1.0" encoding="utf-8"?><source><publisher>TalentStack</publisher></source>', {
        status: 200,
        headers: { 'Content-Type': 'application/xml; charset=utf-8' },
      });
    }

    const supabase = createClient(env.supabaseUrl, env.supabasePublishableKey);
    const nowIso = new Date().toISOString();

    const { data, error } = await supabase
      .from('jobs')
      .select('*')
      .eq('status', 'open')
      .eq('is_external', false)
      .or(`expires_at.is.null,expires_at.gt.${nowIso}`)
      .order('is_featured', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(1000);

    if (error) throw error;
    const rawRows = (data || []) as Array<Record<string, unknown>>;
    const jobs = rawRows
      .filter((r) => {
        if (Boolean(r.removed_by_admin) || r.moderation_status === 'removed') return false;
        if (syndicationCfg.excludeFlaggedFromOutbound && Boolean(r.is_flagged)) return false;
        const loc = String(r.location || '');
        const sal = r.salary_range ? String(r.salary_range) : null;
        return isStrictUsLocation(loc, sal) || /^remote$/i.test(loc.trim());
      })
      .sort((a, b) => {
        if (syndicationCfg.prioritizeFeaturedInOutbound && Boolean(a.is_featured) !== Boolean(b.is_featured)) {
          return Boolean(a.is_featured) ? -1 : 1;
        }
        return new Date(String(b.created_at || '')).getTime() - new Date(String(a.created_at || '')).getTime();
      }) as unknown as XmlJobRow[];

    if (partner === 'jooble') {
      const fortyFiveDaysAgo = Date.now() - 45 * 86_400_000;
      const joobleItems = jobs
        .filter((j) => new Date(j.created_at).getTime() >= fortyFiveDaysAgo)
        .map((job) => {
          const jobUrl = `${origin}/jobs/${job.id}?source=jooble`;
          const htmlDesc = formatHtmlDescription(job.description || '', job.required_skills);
          const pubDate = formatJoobleDate(job.created_at);
          const jobType = JOB_TYPE_JOOBLE[job.employment_type || 'FULL_TIME'] || 'full-time';
          const salaryNode = job.salary_range
            ? `\n    <salary>${cdata(job.salary_range)}</salary>`
            : '';

          return `  <job id="${escapeHtml(job.id)}">
    <link>${cdata(jobUrl)}</link>
    <name>${cdata(job.title)}</name>
    <region>${cdata(job.location || 'United States')}</region>${salaryNode}
    <description>${cdata(htmlDesc)}</description>
    <company>${cdata(job.company_name)}</company>
    <pubdate>${cdata(pubDate)}</pubdate>
    <updated>${cdata(pubDate)}</updated>
    <jobtype>${cdata(jobType)}</jobtype>
  </job>`;
        })
        .join('\n');

      return new Response(`<?xml version="1.0" encoding="utf-8"?>\n<jobs>\n${joobleItems}\n</jobs>`, {
        status: 200,
        headers: { 'Content-Type': 'application/xml; charset=utf-8' },
      });
    }

    if (partner === 'talent') {
      const talentItems = jobs
        .map((job) => {
          const jobUrl = `${origin}/jobs/${job.id}?source=talent`;
          const isoPosted = new Date(job.created_at).toISOString();
          const { city, state } = parseCityState(job.location || '');
          const jobType = JOB_TYPE_STANDARD[job.employment_type || 'FULL_TIME'] || 'Full-time';
          const htmlDesc = formatHtmlDescription(job.description || '', job.required_skills);
          const salaryNode = job.salary_range
            ? `<salary>${cdata(job.salary_range)}</salary>`
            : '';

          return `  <job>
    <referencenumber>${cdata(job.id)}</referencenumber>
    <title>${cdata(job.title)}</title>
    <company>${cdata(job.company_name)}</company>
    <city>${cdata(city)}</city>
    <state>${cdata(state)}</state>
    <country>${cdata('US')}</country>
    <dateposted>${cdata(isoPosted)}</dateposted>
    <url>${cdata(jobUrl)}</url>
    <jobtype>${cdata(jobType)}</jobtype>
    ${salaryNode}
    <description>${cdata(htmlDesc)}</description>
  </job>`;
        })
        .join('\n');

      const talentXml = `<?xml version="1.0" encoding="utf-8"?>
<source>
  <publisher>TalentStack</publisher>
  <publisherurl>${origin}</publisherurl>
  <lastbuilddate>${new Date().toISOString()}</lastbuilddate>
${talentItems}
</source>`;

      return new Response(talentXml, {
        status: 200,
        headers: { 'Content-Type': 'application/xml; charset=utf-8' },
      });
    }

    const sourceAttr = partner ? (partner === 'indeed' ? 'Indeed' : partner) : '';
    const items = jobs
      .map((job) => {
        const jobUrl = `${origin}/jobs/${job.id}${sourceAttr ? `?source=${encodeURIComponent(sourceAttr)}` : ''}`;
        const pubDate = new Date(job.created_at).toUTCString();
        const expDate = job.expires_at
          ? new Date(job.expires_at).toUTCString()
          : new Date(new Date(job.created_at).getTime() + 30 * 86_400_000).toUTCString();
        const { city, state } = parseCityState(job.location || '');
        const jobType = JOB_TYPE_STANDARD[job.employment_type || 'FULL_TIME'] || 'Full-time';
        const remoteType =
          job.work_mode === 'remote'
            ? 'Fully remote'
            : job.work_mode === 'hybrid'
              ? 'Hybrid remote'
              : '';
        const htmlDesc = formatHtmlDescription(job.description || '', job.required_skills);
        const salaryNode = job.salary_range
          ? `<salary>${cdata(job.salary_range)}</salary>`
          : '<salary />';

        return `  <job>
    <title>${cdata(job.title)}</title>
    <date>${cdata(pubDate)}</date>
    <expdate>${cdata(expDate)}</expdate>
    <referencenumber>${cdata(job.id)}</referencenumber>
    <url>${cdata(jobUrl)}</url>
    <company>${cdata(job.company_name)}</company>
    <sourcename>${cdata(job.company_name)}</sourcename>
    <city>${cdata(city)}</city>
    <state>${cdata(state)}</state>
    <country>${cdata('US')}</country>
    <location>${cdata(job.location)}</location>
    <remotetype>${cdata(remoteType)}</remotetype>
    <jobtype>${cdata(jobType)}</jobtype>
    ${salaryNode}
    <description>${cdata(htmlDesc)}</description>
  </job>`;
      })
      .join('\n');

    const xml = `<?xml version="1.0" encoding="utf-8"?>
<source>
  <publisher>TalentStack</publisher>
  <publisherurl>${origin}</publisherurl>
  <lastBuildDate>${new Date().toUTCString()}</lastBuildDate>
${items}
</source>`;

    return new Response(xml, {
      status: 200,
      headers: { 'Content-Type': 'application/xml; charset=utf-8' },
    });
  } catch {
    return new Response('<?xml version="1.0" encoding="utf-8"?><error>Feed unavailable</error>', {
      status: 500,
      headers: { 'Content-Type': 'application/xml; charset=utf-8' },
    });
  }
}
