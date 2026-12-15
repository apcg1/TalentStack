import { createClient } from '@supabase/supabase-js';

export const dynamic = 'force-dynamic';

function cdata(value: string | null | undefined) {
  const safe = (value || '').replace(/\]\]>/g, ']]]]><![CDATA[>');
  return `<![CDATA[${safe}]]>`;
}

const JOB_TYPE_XML: Record<string, string> = {
  FULL_TIME: 'Full-time',
  PART_TIME: 'Part-time',
  CONTRACTOR: 'Contract',
  TEMPORARY: 'Temporary',
  INTERN: 'Internship',
};

export async function GET(req: Request) {
  try {
    const origin = new URL(req.url).origin;

    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!
    );

    const { data: jobs, error } = await supabase
      .from('jobs')
      .select(
        'id, title, company_name, location, salary_range, work_mode, employment_type, description, required_skills, created_at, expires_at'
      )
      .eq('status', 'open')
      .eq('is_external', false)
      .order('created_at', { ascending: false })
      .limit(500);

    if (error) throw error;

    const items = (jobs || [])
      .map((job) => {
        const jobUrl = `${origin}/jobs/${job.id}`;
        const pubDate = new Date(job.created_at).toUTCString();
        const skillsLine =
          Array.isArray(job.required_skills) && job.required_skills.length > 0
            ? `\n\nKey Skills: ${job.required_skills.join(', ')}`
            : '';
        const fullDesc = `${job.description || ''}${skillsLine}`;
        const jobType = JOB_TYPE_XML[job.employment_type || 'FULL_TIME'] || 'Full-time';
        const remoteTag = job.work_mode === 'remote' ? 'Yes' : 'No';

        return `  <job>
    <title>${cdata(job.title)}</title>
    <date>${cdata(pubDate)}</date>
    <referencenumber>${cdata(job.id)}</referencenumber>
    <url>${cdata(jobUrl)}</url>
    <company>${cdata(job.company_name)}</company>
    <location>${cdata(job.location)}</location>
    <country>${cdata('US')}</country>
    <remote>${cdata(remoteTag)}</remote>
    <jobtype>${cdata(jobType)}</jobtype>
    <salary>${cdata(job.salary_range || '')}</salary>
    <description>${cdata(fullDesc)}</description>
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
      headers: {
        'Content-Type': 'application/xml; charset=utf-8',
        'Cache-Control': 'public, s-maxage=900, stale-while-revalidate=1800',
      },
    });
  } catch (err: unknown) {
    console.error('XML feed error:', err);
    return new Response(
      '<?xml version="1.0" encoding="utf-8"?><error>Failed to build XML feed</error>',
      {
        status: 500,
        headers: { 'Content-Type': 'application/xml; charset=utf-8' },
      }
    );
  }
}
