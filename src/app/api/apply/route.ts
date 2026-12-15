import { NextResponse } from 'next/server';
import { getCloudflareContext } from '@opennextjs/cloudflare';
import { createClient } from '@/lib/supabase/server';

interface AiBrief {
  strengths: string;
  gaps: string;
  interview_question: string;
}

interface WorkersAiBinding {
  run: (
    model: string,
    options: Record<string, unknown>
  ) => Promise<{ response?: unknown } | unknown>;
}

function parseJsonResponse(rawOutput: unknown): Record<string, unknown> | null {
  if (rawOutput && typeof rawOutput === 'object') {
    return rawOutput as Record<string, unknown>;
  }
  if (typeof rawOutput !== 'string') return null;

  const cleaned = rawOutput.replace(/```json|```/gi, '').trim();
  const first = cleaned.indexOf('{');
  const last = cleaned.lastIndexOf('}');
  const slice = first !== -1 && last !== -1 ? cleaned.slice(first, last + 1) : cleaned;

  try {
    return JSON.parse(slice) as Record<string, unknown>;
  } catch {
    try {
      const sanitized = slice.replace(/"(?:[^"\\]|\\.)*"/g, (m) =>
        m.replace(/\r?\n/g, '\\n')
      );
      return JSON.parse(sanitized) as Record<string, unknown>;
    } catch {
      return null;
    }
  }
}

function fallbackSkillScore(
  requiredSkills: string[],
  candidateSkills: string[],
  resumeText: string
): { score: number; brief: AiBrief } {
  const haystack = `${candidateSkills.join(' ')} ${resumeText}`.toLowerCase();
  if (requiredSkills.length === 0) {
    return {
      score: resumeText.length > 100 ? 72 : 55,
      brief: {
        strengths: candidateSkills.length
          ? `Lists relevant skills including ${candidateSkills.slice(0, 4).join(', ')}.`
          : 'Submitted profile and application for review.',
        gaps: 'Job listing has no explicit skill tags; review full resume for role fit.',
        interview_question:
          'Walk me through a recent project where you solved a tough operational challenge.',
      },
    };
  }

  const matched = requiredSkills.filter((skill) => haystack.includes(skill.toLowerCase()));
  const missing = requiredSkills.filter((skill) => !haystack.includes(skill.toLowerCase()));
  const ratio = matched.length / requiredSkills.length;
  const score = Math.max(25, Math.min(96, Math.round(35 + ratio * 60)));

  return {
    score,
    brief: {
      strengths: matched.length
        ? `Matches ${matched.length}/${requiredSkills.length} listed skills (${matched.slice(0, 4).join(', ')}).`
        : 'Candidate submitted profile for employer review.',
      gaps: missing.length
        ? `Missing explicit mention of: ${missing.slice(0, 4).join(', ')}.`
        : 'No major keyword gaps against required skills.',
      interview_question: missing.length
        ? `Can you share hands-on experience you have related to ${missing[0]}?`
        : `Which of your achievements best demonstrates your strength in ${matched[0]}?`,
    },
  };
}

export async function POST(req: Request) {
  try {
    const { jobId, coverNote } = (await req.json()) as {
      jobId?: string;
      coverNote?: string;
    };

    if (!jobId) {
      return NextResponse.json({ error: 'Job ID is required.' }, { status: 400 });
    }

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: 'Please sign in as a candidate to apply.' },
        { status: 401 }
      );
    }

    const [
      { data: job, error: jobErr },
      { data: profile },
      { data: candidate },
      { data: existing },
    ] = await Promise.all([
      supabase
        .from('jobs')
        .select(
          'id, title, company_name, location, description, required_skills, status, is_external'
        )
        .eq('id', jobId)
        .single(),
      supabase.from('profiles').select('full_name, role').eq('id', user.id).maybeSingle(),
      supabase
        .from('candidate_profiles')
        .select(
          'headline, summary, location, years_experience, skills, resume_url, resume_filename, resume_text'
        )
        .eq('id', user.id)
        .maybeSingle(),
      supabase
        .from('applications')
        .select('id')
        .eq('job_id', jobId)
        .eq('candidate_id', user.id)
        .maybeSingle(),
    ]);

    if (jobErr || !job) {
      return NextResponse.json({ error: 'Job listing not found.' }, { status: 404 });
    }

    if (job.status !== 'open') {
      return NextResponse.json(
        { error: 'This role is no longer accepting applications.' },
        { status: 400 }
      );
    }

    if (existing) {
      return NextResponse.json(
        { error: 'You have already applied to this role.' },
        { status: 409 }
      );
    }

    const requiredSkills: string[] = Array.isArray(job.required_skills)
      ? job.required_skills
      : [];
    const candidateSkills: string[] = Array.isArray(candidate?.skills)
      ? candidate.skills
      : [];
    const resumeText = (candidate?.resume_text || '').trim().slice(0, 7000);
    const trimmedNote = (coverNote || '').trim().slice(0, 1500);

    let matchResult = fallbackSkillScore(requiredSkills, candidateSkills, resumeText);

    try {
      const { env } = await getCloudflareContext({ async: true });
      const envRecord = (env || {}) as unknown as Record<string, unknown>;
      const ai = envRecord.AI as WorkersAiBinding | undefined;

      if (ai) {
        const candidateSnapshot = [
          `Name: ${profile?.full_name || 'Candidate'}`,
          candidate?.headline ? `Headline: ${candidate.headline}` : '',
          candidate?.location ? `Location: ${candidate.location}` : '',
          candidate?.years_experience != null
            ? `Years Experience: ${candidate.years_experience}`
            : '',
          candidateSkills.length ? `Skills: ${candidateSkills.join(', ')}` : '',
          candidate?.summary ? `Summary: ${candidate.summary}` : '',
          trimmedNote ? `Applicant Note: ${trimmedNote}` : '',
          resumeText ? `Resume Text:\n${resumeText}` : 'Resume Text: Not uploaded yet.',
        ]
          .filter(Boolean)
          .join('\n');

        const prompt = `You are an expert hiring screener for TalentStack.
Score how well this candidate matches the open job from 0 to 100 and write a crisp 3-bullet employer brief.

Scoring rubric:
- 85-100: Strong match on core skills and relevant experience.
- 65-84: Solid match with minor trainable gaps.
- 40-64: Partial or transferable experience; notable gaps.
- 0-39: Weak alignment or missing critical details.

Job Title: ${job.title}
Company: ${job.company_name}
Location: ${job.location}
Required Skills: ${requiredSkills.join(', ') || 'See description'}
Job Description:
${(job.description || '').slice(0, 3500)}

Candidate Profile:
${candidateSnapshot}

Return ONLY valid JSON with no markdown fences:
{
  "score": 82,
  "strengths": "One concrete sentence highlighting the candidate's strongest alignment with this role.",
  "gaps": "One concrete sentence noting missing skills, experience gaps, or items to verify.",
  "interview_question": "One sharp, role-specific interview question tailored to probe this candidate's fit."
}`;

        const aiRes = await ai.run('@cf/meta/llama-3.3-70b-instruct-fp8-fast', {
          messages: [
            {
              role: 'system',
              content: 'You are a strict JSON hiring evaluator. Output valid JSON only.',
            },
            { role: 'user', content: prompt },
          ],
          max_tokens: 550,
          temperature: 0.2,
        });

        const unwrapped =
          aiRes && typeof aiRes === 'object' && 'response' in aiRes
            ? (aiRes as { response?: unknown }).response
            : aiRes;
        const parsed = parseJsonResponse(unwrapped);
        if (parsed) {
          const rawScore = Number(parsed.score);
          const boundedScore = Number.isFinite(rawScore)
            ? Math.max(0, Math.min(100, Math.round(rawScore)))
            : matchResult.score;

          matchResult = {
            score: boundedScore,
            brief: {
              strengths:
                typeof parsed.strengths === 'string' && parsed.strengths.trim()
                  ? parsed.strengths.trim()
                  : matchResult.brief.strengths,
              gaps:
                typeof parsed.gaps === 'string' && parsed.gaps.trim()
                  ? parsed.gaps.trim()
                  : matchResult.brief.gaps,
              interview_question:
                typeof parsed.interview_question === 'string' &&
                parsed.interview_question.trim()
                  ? parsed.interview_question.trim()
                  : matchResult.brief.interview_question,
            },
          };
        }
      }
    } catch (aiErr) {
      console.error('AI scoring fallback triggered:', aiErr);
    }

    const { data: inserted, error: insertErr } = await supabase
      .from('applications')
      .insert({
        job_id: job.id,
        candidate_id: user.id,
        candidate_name: profile?.full_name || user.email?.split('@')[0] || 'Candidate',
        candidate_email: user.email || null,
        candidate_headline: candidate?.headline || null,
        cover_note: trimmedNote || null,
        resume_url: candidate?.resume_url || null,
        resume_filename: candidate?.resume_filename || null,
        ai_match_score: matchResult.score,
        ai_brief: matchResult.brief,
        status: 'submitted',
      })
      .select('id, status, ai_match_score, ai_brief, created_at')
      .single();

    if (insertErr) {
      if (insertErr.code === '23505') {
        return NextResponse.json(
          { error: 'You have already applied to this role.' },
          { status: 409 }
        );
      }
      throw new Error(insertErr.message);
    }

    return NextResponse.json({
      application: inserted,
      score: matchResult.score,
      brief: matchResult.brief,
    });
  } catch (err: unknown) {
    console.error('Apply error:', err);
    const message =
      err instanceof Error
        ? err.message
        : (err as { message?: string })?.message || 'Failed to submit application.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
