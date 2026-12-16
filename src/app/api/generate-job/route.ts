import { NextResponse } from 'next/server';
import { createClient as createServerSupabase } from '@/lib/supabase/server';
import { getRuntimeEnv } from '@/lib/env';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const supabase = await createServerSupabase();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: 'Authentication required. Please sign in to generate job descriptions.' },
        { status: 401 }
      );
    }

    const body = (await req.json()) as {
      title?: string;
      companyName?: string;
      company_name?: string;
      location?: string;
      skills?: string[] | string;
      required_skills?: string[] | string;
      notes?: string;
    };

    const title = (body.title || '').trim().slice(0, 120);
    if (!title) {
      return NextResponse.json({ error: 'Job title is required.' }, { status: 400 });
    }

    const company = (body.companyName || body.company_name || 'Our Company').trim().slice(0, 120);
    const location = (body.location || 'United States').trim().slice(0, 120);
    const rawSkills = body.skills ?? body.required_skills ?? [];
    const skills = Array.isArray(rawSkills)
      ? rawSkills.map((s) => String(s).trim()).filter(Boolean).slice(0, 15)
      : String(rawSkills)
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 15);
    const notes = (body.notes || '').trim().slice(0, 1200);

    const env = await getRuntimeEnv(new URL(req.url).origin);

    if (env.aiBinding) {
      try {
        const aiRes = (await env.aiBinding.run('@cf/meta/llama-3.1-8b-instruct', {
          messages: [
            {
              role: 'system',
              content:
                'Write a clear, EEOC-compliant job description with 3 concise sections: Role Mission, Core Responsibilities (4 bullets), and Qualifications (4 bullets). Plain text only.',
            },
            {
              role: 'user',
              content: `Title: ${title}\nCompany: ${company}\nLocation: ${location}\nSkills: ${skills.join(', ')}\nNotes: ${notes}`,
            },
          ],
          max_tokens: 650,
        })) as { response?: string };

        if (aiRes?.response) {
          const text = aiRes.response.trim();
          return NextResponse.json({ description: text, jobDescription: text, content: text });
        }
      } catch {
        // deterministic fallback below
      }
    }

    const fallback = `${company} is hiring a ${title} (${location}) to drive reliable execution and measurable impact.\n\nCore Responsibilities:\n• Own daily ${skills[0] || title} workflows with high precision and accountability.\n• Partner across operations and leadership to hit weekly delivery targets.\n• Troubleshoot bottlenecks proactively and document repeatable improvements.\n\nQualifications:\n• Hands-on experience with ${skills.join(', ') || title}.\n• Strong analytical judgment and clear communication skills.`;

    return NextResponse.json({
      description: fallback,
      jobDescription: fallback,
      content: fallback,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unable to generate job description.' },
      { status: 500 }
    );
  }
}
