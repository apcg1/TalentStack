import { NextResponse } from 'next/server';
import { createClient as createServerSupabase } from '@/lib/supabase/server';
import { getRuntimeEnv } from '@/lib/env';
import {
  checkPayTransparencyCompliance,
  generateAdaptiveAssessment,
} from '@/lib/ai/engine';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const supabaseUser = await createServerSupabase();
    const {
      data: { user },
    } = await supabaseUser.auth.getUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const body = (await req.json()) as {
      action?: 'assessment' | 'job_copy' | 'company_story';
      title?: string;
      description?: string;
      skills?: string[];
      location?: string;
      payMin?: number;
      payMax?: number;
      benefitsSummary?: string;
      forceLogic?: boolean;
      companyName?: string;
      industry?: string;
      rawNotes?: string;
    };

    const env = await getRuntimeEnv(new URL(req.url).origin);

    if (body.action === 'company_story') {
      const name = body.companyName || 'Our Company';
      const industry = body.industry || 'Modern Operations';
      const notes = body.rawNotes || 'Fast-moving team, transparent pay, real career growth.';

      if (env.aiBinding) {
        try {
          const res = (await env.aiBinding.run('@cf/meta/llama-3.1-8b-instruct', {
            messages: [
              {
                role: 'system',
                content:
                  'Write an authentic, high-converting 2-paragraph "Why Work Here" employer pitch (120-160 words, plain text, zero clichés).',
              },
              {
                role: 'user',
                content: `Company: ${name}\nIndustry: ${industry}\nHighlights: ${notes}`,
              },
            ],
            max_tokens: 400,
          })) as { response?: string };
          if (res?.response) {
            return NextResponse.json({ story: res.response.trim() });
          }
        } catch {
          // fallback below
        }
      }

      return NextResponse.json({
        story: `At ${name}, we build high-trust teams across ${industry} where execution, clear ownership, and transparent growth replace bureaucracy. Every role is backed by modern tooling, direct leadership access, and clear expectations from day one.\n\n${notes} When you join us, your impact shows up immediately in customer outcomes—and we reward strong performers with competitive compensation, reliable schedules, and advancement paths.`,
      });
    }

    if (body.action === 'job_copy') {
      const title = (body.title || 'Specialist').trim();
      const skills = (body.skills || []).filter(Boolean);
      const loc = (body.location || 'New Jersey / Hybrid').trim();

      if (env.aiBinding) {
        try {
          const res = (await env.aiBinding.run('@cf/meta/llama-3.1-8b-instruct', {
            messages: [
              {
                role: 'system',
                content:
                  'Write a clear, high-converting job description with 3 short sections: Mission Overview, Key 90-Day Responsibilities (4 bullets), and Qualifications (4 bullets). Plain text with line breaks, no markdown # headers, EEOC compliant.',
              },
              {
                role: 'user',
                content: `Title: ${title}\nLocation: ${loc}\nCore Skills: ${skills.join(', ')}\nNotes: ${body.description || ''}`,
              },
            ],
            max_tokens: 650,
          })) as { response?: string };
          if (res?.response) {
            return NextResponse.json({ description: res.response.trim() });
          }
        } catch {
          // fallback below
        }
      }

      return NextResponse.json({
        description: `We are hiring a high-ownership ${title} (${loc}) to drive daily operational excellence and measurable results across our growing team.\n\nKey Responsibilities:\n• Own core ${skills[0] || title} workflows end-to-end with high accuracy and reliability.\n• Collaborate directly with leadership and cross-functional peers to hit weekly milestones.\n• Diagnose bottlenecks early and document repeatable process improvements.\n• Maintain top safety, compliance, and customer-quality standards.\n\nWhat We Look For:\n• Proven hands-on experience with ${skills.join(', ') || title}.\n• Strong problem-solving judgment and clear written/verbal communication.\n• Track record of dependable execution in fast-moving environments.`,
      });
    }

    const compliance = checkPayTransparencyCompliance({
      location: body.location || '',
      payMin: body.payMin,
      payMax: body.payMax,
      benefitsSummary: body.benefitsSummary,
    });

    const assessment = await generateAdaptiveAssessment(env, {
      title: body.title || 'Open Role',
      description: body.description || '',
      skills: (body.skills || []).filter(Boolean),
      forceLogic: body.forceLogic,
    });

    return NextResponse.json({
      ok: true,
      compliance,
      assessment,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to generate AI assessment.' },
      { status: 500 }
    );
  }
}
