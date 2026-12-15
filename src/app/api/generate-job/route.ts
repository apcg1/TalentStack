import { NextResponse } from 'next/server';
import { getCloudflareContext } from '@opennextjs/cloudflare';

export async function POST(req: Request) {
  try {
    const { roleTitle, companyName, location, salaryRange, roughNotes } = await req.json();

    if (!roleTitle || !roughNotes) {
      return NextResponse.json(
        { error: 'Role title and rough notes are required.' },
        { status: 400 }
      );
    }

    const { env } = await getCloudflareContext({ async: true });
    const ai = (env as Record<string, any>)?.AI;

    if (!ai) {
      return NextResponse.json(
        {
          error:
            'Workers AI binding "AI" is missing. Go to Cloudflare Dashboard -> talentstack -> Settings -> Bindings and add Workers AI named AI.',
        },
        { status: 500 }
      );
    }

    const prompt = `You are an expert technical and business recruiter for TalentStack.
Turn the employer's rough notes into a clear, high-converting, structured job posting.

Role: ${roleTitle}
Company: ${companyName || 'Confidential'}
Location: ${location || 'Not specified'}
Salary: ${salaryRange || 'Competitive'}
Rough Notes: ${roughNotes}

Return ONLY valid JSON in this exact format with no markdown fences and no extra text:
{
  "title": "Refined job title",
  "description": "Engaging 3-paragraph job description covering role overview, key responsibilities, and qualifications. Separate paragraphs with \\n\\n.",
  "required_skills": ["Skill 1", "Skill 2", "Skill 3", "Skill 4", "Skill 5"]
}`;

    const aiResponse = await ai.run('@cf/meta/llama-3.3-70b-instruct-fp8-fast', {
      messages: [
        {
          role: 'system',
          content:
            'You are a JSON API. Output strictly valid JSON matching the requested keys with no markdown code blocks.',
        },
        { role: 'user', content: prompt },
      ],
      max_tokens: 1200,
      temperature: 0.3,
    });

    const rawOutput = aiResponse?.response ?? aiResponse;
    let parsed: any;

    if (rawOutput && typeof rawOutput === 'object') {
      parsed = rawOutput;
    } else if (typeof rawOutput === 'string') {
      const cleaned = rawOutput.replace(/```json|```/gi, '').trim();
      const firstBrace = cleaned.indexOf('{');
      const lastBrace = cleaned.lastIndexOf('}');
      const jsonSlice =
        firstBrace !== -1 && lastBrace !== -1
          ? cleaned.slice(firstBrace, lastBrace + 1)
          : cleaned;

      try {
        parsed = JSON.parse(jsonSlice);
      } catch {
        const sanitized = jsonSlice.replace(/"(?:[^"\\]|\\.)*"/g, (match) =>
          match.replace(/\r?\n/g, '\\n')
        );
        parsed = JSON.parse(sanitized);
      }
    } else {
      throw new Error('Empty response from Workers AI.');
    }

    return NextResponse.json({
      title: parsed.title || roleTitle,
      description: parsed.description || '',
      required_skills: Array.isArray(parsed.required_skills) ? parsed.required_skills : [],
    });
  } catch (error: any) {
    console.error('AI generation error:', error);
    return NextResponse.json(
      { error: `AI generation failed: ${error?.message || 'Unknown error'}` },
      { status: 500 }
    );
  }
}
