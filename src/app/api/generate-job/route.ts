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

    const { env } = getCloudflareContext();

    const prompt = `You are an expert technical and business recruiter for TalentStack.
Turn the employer's rough notes into a clear, high-converting, structured job posting.

Role: ${roleTitle}
Company: ${companyName || 'Confidential'}
Location: ${location || 'Not specified'}
Salary: ${salaryRange || 'Competitive'}
Rough Notes: ${roughNotes}

Return ONLY valid JSON in this exact format with no markdown fences:
{
  "title": "Refined job title",
  "description": "Engaging 3-paragraph job description covering role overview, key responsibilities, and qualifications.",
  "required_skills": ["Skill 1", "Skill 2", "Skill 3", "Skill 4", "Skill 5"]
}`;

    const aiResponse = await (env as any).AI.run(
      '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
      {
        messages: [
          { role: 'system', content: 'You output strictly valid JSON only.' },
          { role: 'user', content: prompt },
        ],
        temperature: 0.4,
      }
    );

    const rawText = aiResponse?.response || '';
    const cleaned = rawText.replace(/```json|```/g, '').trim();
    const parsed = JSON.parse(cleaned);

    return NextResponse.json(parsed);
  } catch (error: any) {
    console.error('AI generation error:', error);
    return NextResponse.json(
      { error: 'Failed to generate job post. Check Cloudflare AI binding.' },
      { status: 500 }
    );
  }
}
