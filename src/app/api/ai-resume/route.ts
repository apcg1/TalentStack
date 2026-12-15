import { NextResponse } from 'next/server';
import { getCloudflareContext } from '@opennextjs/cloudflare';

interface WorkersAiBinding {
  run: (
    model: string,
    options: Record<string, unknown>
  ) => Promise<{ response?: unknown } | unknown>;
}

function extractJsonObject(rawOutput: unknown): Record<string, unknown> {
  if (rawOutput && typeof rawOutput === 'object') {
    return rawOutput as Record<string, unknown>;
  }
  if (typeof rawOutput !== 'string') {
    throw new Error('Empty response from Workers AI.');
  }

  const cleaned = rawOutput.replace(/```json|```/gi, '').trim();
  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  const jsonSlice =
    firstBrace !== -1 && lastBrace !== -1
      ? cleaned.slice(firstBrace, lastBrace + 1)
      : cleaned;

  try {
    return JSON.parse(jsonSlice) as Record<string, unknown>;
  } catch {
    const sanitized = jsonSlice.replace(/"(?:[^"\\]|\\.)*"/g, (match) =>
      match.replace(/\r?\n/g, '\\n')
    );
    return JSON.parse(sanitized) as Record<string, unknown>;
  }
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      mode?: 'parse' | 'generate';
      sourceText?: string;
      targetRole?: string;
      tone?: string;
      candidateName?: string;
      candidateEmail?: string;
    };

    const mode = body.mode || 'generate';
    const sourceText = (body.sourceText || '').trim().slice(0, 14000);

    if (!sourceText || sourceText.length < 20) {
      return NextResponse.json(
        { error: 'Please provide resume text, a LinkedIn PDF, or brief experience notes first.' },
        { status: 400 }
      );
    }

    const { env } = await getCloudflareContext({ async: true });
    const envRecord = (env || {}) as unknown as Record<string, unknown>;
    const ai = envRecord.AI as WorkersAiBinding | undefined;

    if (!ai) {
      return NextResponse.json(
        { error: 'Workers AI binding "AI" is not attached in Cloudflare.' },
        { status: 500 }
      );
    }

    if (mode === 'parse') {
      const prompt = `Extract structured candidate profile details from the resume text below.
Return ONLY valid JSON with no markdown fences and no extra text:
{
  "headline": "Short professional title (e.g. Senior Operations Manager)",
  "location": "City, State or Remote (empty string if unknown)",
  "years_experience": 5,
  "summary": "Concise 2-sentence professional bio.",
  "skills": ["Skill 1", "Skill 2", "Skill 3", "Skill 4", "Skill 5", "Skill 6", "Skill 7", "Skill 8"]
}

Resume Text:
${sourceText}`;

      const aiResponse = await ai.run('@cf/meta/llama-3.3-70b-instruct-fp8-fast', {
        messages: [
          {
            role: 'system',
            content: 'You are a strict JSON API. Output valid JSON only.',
          },
          { role: 'user', content: prompt },
        ],
        max_tokens: 900,
        temperature: 0.2,
      });

      const unwrapped =
        aiResponse && typeof aiResponse === 'object' && 'response' in aiResponse
          ? (aiResponse as { response?: unknown }).response
          : aiResponse;
      const parsed = extractJsonObject(unwrapped);

      return NextResponse.json({
        headline: typeof parsed.headline === 'string' ? parsed.headline : '',
        location: typeof parsed.location === 'string' ? parsed.location : '',
        years_experience:
          typeof parsed.years_experience === 'number'
            ? parsed.years_experience
            : Number(parsed.years_experience) || null,
        summary: typeof parsed.summary === 'string' ? parsed.summary : '',
        skills: Array.isArray(parsed.skills)
          ? parsed.skills.filter((s): s is string => typeof s === 'string').slice(0, 15)
          : [],
      });
    }

    const targetRole = (body.targetRole || '').trim();
    const tone = (body.tone || 'modern').trim();

    const prompt = `You are an elite executive resume writer and ATS optimization specialist.
Transform the candidate's raw background (which may come from a LinkedIn PDF export, an old resume, or rough bullet notes) into a crisp, high-impact, ATS-friendly resume.

Rules:
- Never invent fake employers, degrees, or credentials that are not supported by the source text.
- Rewrite responsibilities into punchy, action-verb bullets highlighting measurable outcomes where possible.
- Keep bullets concise (1-2 lines each, 3-4 bullets per role).
- Target Role: ${targetRole || 'Best fit based on candidate history'}
- Tone/Style: ${tone}
- Candidate Name Hint: ${body.candidateName || 'Use name from source text'}
- Candidate Email Hint: ${body.candidateEmail || 'Use email from source text if present'}

Return ONLY valid JSON in this exact schema with no markdown fences:
{
  "fullName": "Candidate Full Name",
  "headline": "Target Role or Professional Headline",
  "email": "email@example.com",
  "phone": "(555) 123-4567",
  "location": "City, State",
  "linkedin": "linkedin.com/in/username",
  "summary": "3-sentence high-impact professional summary tailored to the target role.",
  "skills": ["Skill 1", "Skill 2", "Skill 3", "Skill 4", "Skill 5", "Skill 6", "Skill 7", "Skill 8", "Skill 9", "Skill 10"],
  "experience": [
    {
      "role": "Job Title",
      "company": "Company Name",
      "location": "City, State or Remote",
      "dates": "2022 – Present",
      "bullets": [
        "Led X initiative resulting in Y measurable outcome.",
        "Streamlined Z process across N team members."
      ]
    }
  ],
  "education": [
    {
      "degree": "Degree or Certification Program",
      "school": "Institution Name",
      "year": "2020"
    }
  ],
  "certifications": ["Certification 1", "Certification 2"]
}

Candidate Source Material:
${sourceText}`;

    const aiResponse = await ai.run('@cf/meta/llama-3.3-70b-instruct-fp8-fast', {
      messages: [
        {
          role: 'system',
          content:
            'You are a strict JSON resume generator. Output valid JSON matching the exact schema with no markdown fences or extra commentary.',
        },
        { role: 'user', content: prompt },
      ],
      max_tokens: 2200,
      temperature: 0.35,
    });

    const unwrapped =
      aiResponse && typeof aiResponse === 'object' && 'response' in aiResponse
        ? (aiResponse as { response?: unknown }).response
        : aiResponse;
    const parsed = extractJsonObject(unwrapped);

    return NextResponse.json({
      resume: {
        fullName: typeof parsed.fullName === 'string' ? parsed.fullName : body.candidateName || '',
        headline: typeof parsed.headline === 'string' ? parsed.headline : targetRole,
        email: typeof parsed.email === 'string' ? parsed.email : body.candidateEmail || '',
        phone: typeof parsed.phone === 'string' ? parsed.phone : '',
        location: typeof parsed.location === 'string' ? parsed.location : '',
        linkedin: typeof parsed.linkedin === 'string' ? parsed.linkedin : '',
        summary: typeof parsed.summary === 'string' ? parsed.summary : '',
        skills: Array.isArray(parsed.skills)
          ? parsed.skills.filter((s): s is string => typeof s === 'string')
          : [],
        experience: Array.isArray(parsed.experience) ? parsed.experience : [],
        education: Array.isArray(parsed.education) ? parsed.education : [],
        certifications: Array.isArray(parsed.certifications)
          ? parsed.certifications.filter((c): c is string => typeof c === 'string')
          : [],
      },
    });
  } catch (error: unknown) {
    console.error('AI resume route error:', error);
    return NextResponse.json(
      {
        error: `AI resume processing failed: ${
          error instanceof Error ? error.message : 'Unknown error'
        }`,
      },
      { status: 500 }
    );
  }
}
