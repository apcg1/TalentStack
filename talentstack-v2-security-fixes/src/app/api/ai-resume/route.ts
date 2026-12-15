import { NextResponse } from 'next/server';
import { createClient as createServerSupabase } from '@/lib/supabase/server';
import { getRuntimeEnv } from '@/lib/env';

export const dynamic = 'force-dynamic';

interface ResumeOutput {
  fullName: string;
  name: string;
  headline: string;
  title: string;
  email: string;
  phone: string;
  location: string;
  summary: string;
  skills: string[];
  experience: Array<{
    company: string;
    role: string;
    title: string;
    dates: string;
    period: string;
    bullets: string[];
    highlights: string[];
  }>;
  education: Array<{
    school: string;
    institution: string;
    degree: string;
    year: string;
    dates: string;
  }>;
}

export async function POST(req: Request) {
  try {
    const supabase = await createServerSupabase();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        {
          error:
            'Please sign in to your free TalentStack account to generate an AI ATS Resume.',
        },
        { status: 401 }
      );
    }

    const body = (await req.json()) as Record<string, unknown>;
    const rawSource = String(
      body.rawText ??
        body.linkedinText ??
        body.resumeText ??
        body.experience ??
        body.notes ??
        body.prompt ??
        ''
    )
      .trim()
      .slice(0, 6000);

    const fullName = String(body.fullName ?? body.name ?? '').trim().slice(0, 100) || 'Candidate Name';
    const targetRole =
      String(body.targetRole ?? body.title ?? body.headline ?? '').trim().slice(0, 120) ||
      'Operations & Technical Specialist';
    const email = String(body.email ?? user.email ?? '').trim().slice(0, 120);
    const phone = String(body.phone ?? '').trim().slice(0, 40);
    const location = String(body.location ?? '').trim().slice(0, 100);

    if (!rawSource && !body.targetRole && !body.skills) {
      return NextResponse.json(
        { error: 'Provide experience notes, LinkedIn text, or target role details.' },
        { status: 400 }
      );
    }

    const env = await getRuntimeEnv(new URL(req.url).origin);
    let structured: ResumeOutput | null = null;

    if (env.aiBinding) {
      try {
        const rawAi = (await env.aiBinding.run('@cf/meta/llama-3.1-8b-instruct', {
          messages: [
            {
              role: 'system',
              content: `Convert the candidate input into an ATS-optimized resume. Return STRICT JSON only:
{
  "summary": "3-sentence impact summary",
  "skills": ["Skill 1", "Skill 2"],
  "experience": [{"company": "Company", "role": "Title", "dates": "2022 - Present", "bullets": ["Action + metric bullet"]}],
  "education": [{"school": "School", "degree": "Degree", "year": "Year"}]
}`,
            },
            {
              role: 'user',
              content: `Name: ${fullName}\nTarget Role: ${targetRole}\nInput Background:\n${rawSource}`,
            },
          ],
          temperature: 0.25,
          max_tokens: 1400,
        })) as { response?: string };

        const txt = rawAi?.response || '';
        const s = txt.indexOf('{');
        const e = txt.lastIndexOf('}');
        if (s !== -1 && e > s) {
          const parsed = JSON.parse(txt.slice(s, e + 1)) as {
            summary?: string;
            skills?: string[];
            experience?: Array<{
              company?: string;
              role?: string;
              dates?: string;
              bullets?: string[];
            }>;
            education?: Array<{ school?: string; degree?: string; year?: string }>;
          };

          structured = {
            fullName,
            name: fullName,
            headline: targetRole,
            title: targetRole,
            email,
            phone,
            location,
            summary:
              parsed.summary ||
              `Results-driven ${targetRole} with proven execution and measurable operational impact.`,
            skills: Array.isArray(parsed.skills) ? parsed.skills.slice(0, 16) : [targetRole],
            experience: (parsed.experience || []).map((exp) => {
              const role = exp.role || targetRole;
              const dates = exp.dates || 'Recent';
              const bullets = Array.isArray(exp.bullets) ? exp.bullets : [];
              return {
                company: exp.company || 'Recent Employer',
                role,
                title: role,
                dates,
                period: dates,
                bullets,
                highlights: bullets,
              };
            }),
            education: (parsed.education || []).map((ed) => {
              const school = ed.school || 'Professional Training';
              const year = ed.year || '';
              return {
                school,
                institution: school,
                degree: ed.degree || 'Certification / Degree',
                year,
                dates: year,
              };
            }),
          };
        }
      } catch {
        structured = null;
      }
    }

    if (!structured) {
      const inputSkills = Array.isArray(body.skills)
        ? body.skills.map((s) => String(s))
        : String(body.skills || targetRole)
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean);

      const defaultBullets = rawSource
        .split(/\n+/)
        .map((line) => line.replace(/^[-•*]\s*/, '').trim())
        .filter((line) => line.length > 10)
        .slice(0, 5);

      const finalBullets =
        defaultBullets.length > 0
          ? defaultBullets
          : [
              `Executed core ${targetRole} initiatives with high reliability and measurable quality improvements.`,
              'Streamlined daily workflows and collaborated cross-functionally to hit critical deadlines.',
            ];

      structured = {
        fullName,
        name: fullName,
        headline: targetRole,
        title: targetRole,
        email,
        phone,
        location,
        summary: `High-ownership ${targetRole} focused on operational excellence, dependable execution, and measurable business outcomes.`,
        skills: inputSkills.length > 0 ? inputSkills : [targetRole, 'Process Execution', 'Quality Assurance'],
        experience: [
          {
            company: 'Recent Experience',
            role: targetRole,
            title: targetRole,
            dates: 'Present',
            period: 'Present',
            bullets: finalBullets,
            highlights: finalBullets,
          },
        ],
        education: [],
      };
    }

    const formattedPlain = [
      structured.fullName,
      [structured.headline, structured.location, structured.email, structured.phone]
        .filter(Boolean)
        .join(' | '),
      '',
      'PROFESSIONAL SUMMARY',
      structured.summary,
      '',
      'CORE SKILLS',
      structured.skills.join(' • '),
      '',
      'EXPERIENCE',
      ...structured.experience.flatMap((e) => [
        `${e.role} — ${e.company} (${e.dates})`,
        ...e.bullets.map((b) => `• ${b}`),
        '',
      ]),
    ].join('\n');

    return NextResponse.json({
      ok: true,
      ...structured,
      resume: structured,
      resumeText: formattedPlain,
      content: formattedPlain,
      markdown: formattedPlain,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'AI resume generation failed.' },
      { status: 500 }
    );
  }
}
