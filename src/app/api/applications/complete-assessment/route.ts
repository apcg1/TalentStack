import { NextResponse } from 'next/server';
import { createClient as createAdminClient } from '@supabase/supabase-js';
import { getRuntimeEnv } from '@/lib/env';
import { gradeShortAnswer, type AssessmentQuestion } from '@/lib/ai/engine';
import { loadActiveAiContext } from '@/lib/ai/config';
import { buildApplicantDossierEmail, sendTransactionalEmail } from '@/lib/email/resend';
import { verifyAssessmentToken } from '@/lib/security/tokens';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      applicationId?: string;
      assessmentToken?: string;
      answers?: Array<{ questionId: string; selectedIndex?: number; textAnswer?: string }>;
      completionSeconds?: number;
      pasteCount?: number;
      tabSwitches?: number;
    };

    const applicationId = (body.applicationId || '').trim();
    const assessmentToken = (body.assessmentToken || '').trim();

    if (!applicationId || !Array.isArray(body.answers)) {
      return NextResponse.json({ error: 'Missing applicationId or answers.' }, { status: 400 });
    }

    const origin = new URL(req.url).origin;
    const env = await getRuntimeEnv(origin);
    const signingSecret = env.supabaseServiceRoleKey || env.syncSecret;

    const validToken = await verifyAssessmentToken(applicationId, assessmentToken, signingSecret);
    if (!validToken) {
      return NextResponse.json(
        { error: 'Unauthorized: Invalid or missing assessment session token.' },
        { status: 401 }
      );
    }

    const admin = createAdminClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
      auth: { persistSession: false },
    });

    const { data: existingSub, error: existingSubErr } = await admin
      .from('assessment_submissions')
      .select('id')
      .eq('application_id', applicationId)
      .maybeSingle();

    if (existingSubErr) {
      return NextResponse.json(
        { error: `Failed checking existing assessment submission: ${existingSubErr.message}` },
        { status: 500 }
      );
    }

    if (existingSub) {
      return NextResponse.json(
        { error: 'Assessment has already been submitted and locked.' },
        { status: 409 }
      );
    }

    const { data: app, error: claimErr } = await admin
      .from('applications')
      .update({ screening_status: 'grading' })
      .eq('id', applicationId)
      .eq('screening_status', 'pending')
      .select(
        'id, job_id, candidate_name, candidate_email, match_score, ai_brief, source_channel, hunt_prospect_id'
      )
      .maybeSingle();

    if (claimErr) {
      return NextResponse.json(
        { error: `Failed locking application for grading: ${claimErr.message}` },
        { status: 500 }
      );
    }

    if (!app) {
      const { data: checkApp, error: checkErr } = await admin
        .from('applications')
        .select('id, screening_status')
        .eq('id', applicationId)
        .maybeSingle();

      if (checkErr) {
        return NextResponse.json(
          { error: `Failed verifying application status: ${checkErr.message}` },
          { status: 500 }
        );
      }

      if (!checkApp) {
        return NextResponse.json({ error: 'Application not found.' }, { status: 404 });
      }
      return NextResponse.json(
        { error: 'Assessment has already been completed or is currently grading.' },
        { status: 409 }
      );
    }

    try {
      const [{ data: job }, { data: assessment }, aiCtx] = await Promise.all([
        admin
          .from('jobs')
          .select(
            'id, employer_id, title, logic_enabled, hunt_min_fit, hunt_min_knowledge, hunt_min_logic'
          )
          .eq('id', app.job_id)
          .single(),
        admin
          .from('job_assessments')
          .select('questions, passing_score, logic_enabled')
          .eq('job_id', app.job_id)
          .maybeSingle(),
        loadActiveAiContext(env),
      ]);

      if (!job || !assessment) {
        await admin
          .from('applications')
          .update({ screening_status: 'pending' })
          .eq('id', applicationId);
        return NextResponse.json({ error: 'Assessment definition missing.' }, { status: 404 });
      }

      const questions = (assessment.questions || []) as AssessmentQuestion[];
      const answerMap = new Map(body.answers.map((a) => [a.questionId, a]));

      const knowledgeScores: number[] = [];
      const logicScores: number[] = [];
      const gradedBreakdown: Array<{
        questionId: string;
        section: string;
        prompt: string;
        score: number;
        feedback: string;
      }> = [];

      for (const q of questions) {
        const submitted = answerMap.get(q.id);
        let itemScore = 0;
        let feedback = '';

        if (q.type === 'short_answer') {
          const graded = await gradeShortAnswer(
            env,
            {
              prompt: q.prompt,
              rubric: q.rubric,
              answer: submitted?.textAnswer || '',
            },
            aiCtx
          );
          itemScore = graded.score;
          feedback = graded.feedback;
        } else {
          const correct = submitted?.selectedIndex === q.correctIndex;
          itemScore = correct ? 100 : 0;
          feedback = correct
            ? 'Selected verified key response.'
            : `Missed expected answer (${q.options[q.correctIndex] || 'Key'}).`;
        }

        if (q.section === 'logic') {
          logicScores.push(itemScore);
        } else {
          knowledgeScores.push(itemScore);
        }

        gradedBreakdown.push({
          questionId: q.id,
          section: q.section,
          prompt: q.prompt,
          score: itemScore,
          feedback,
        });
      }

      const avg = (arr: number[]) =>
        arr.length > 0 ? Math.round(arr.reduce((a, b) => a + b, 0) / arr.length) : 0;

      const knowledgeScore = avg(knowledgeScores);
      const logicScore = logicScores.length > 0 ? avg(logicScores) : null;
      const allScores = [...knowledgeScores, ...logicScores];
      const totalScore = avg(allScores);
      const passed =
        totalScore >= (assessment.passing_score ?? aiCtx.config.defaultPassingScore ?? 70);

      const completionSeconds = Math.max(5, Math.round(body.completionSeconds || 120));
      const pasteCount = Math.max(0, Math.round(body.pasteCount || 0));
      const tabSwitches = Math.max(0, Math.round(body.tabSwitches || 0));

      let integrityFlag = 'Natural Pace';
      if (pasteCount >= 2) {
        integrityFlag = `Pasted Text Detected (${pasteCount}x)`;
      } else if (completionSeconds < questions.length * 10) {
        integrityFlag = `Rapid Completion (${completionSeconds}s)`;
      } else if (tabSwitches >= 4) {
        integrityFlag = `Frequent Tab Switches (${tabSwitches}x)`;
      }

      const matchScore = app.match_score ?? 75;
      const wFit = aiCtx.config.weightFit || 40;
      const wKn = aiCtx.config.weightKnowledge || 35;
      const wLg = aiCtx.config.weightLogic || 25;

      let combinedScore: number;
      if (logicScore !== null) {
        const totalWeight = Math.max(1, wFit + wKn + wLg);
        combinedScore = Math.round(
          (matchScore * wFit + knowledgeScore * wKn + logicScore * wLg) / totalWeight
        );
      } else {
        const twoWayWeight = Math.max(1, wFit + wKn);
        combinedScore = Math.round((matchScore * wFit + knowledgeScore * wKn) / twoWayWeight);
      }

      const meetsFit = matchScore >= (job.hunt_min_fit ?? 75);
      const meetsKn = knowledgeScore >= (job.hunt_min_knowledge ?? 70);
      const meetsLg =
        logicScore === null || !job.logic_enabled || logicScore >= (job.hunt_min_logic ?? 70);
      const meetsStandards =
        app.source_channel === 'autonomous_hunt' ? meetsFit && meetsKn && meetsLg : true;

      const { data: insertedSub, error: insertSubErr } = await admin
        .from('assessment_submissions')
        .insert({
          application_id: applicationId,
          job_id: app.job_id,
          answers: body.answers,
          graded_breakdown: gradedBreakdown,
          knowledge_score: knowledgeScore,
          logic_score: logicScore,
          total_score: totalScore,
          passed,
          completion_seconds: completionSeconds,
          paste_count: pasteCount,
          tab_switches: tabSwitches,
          integrity_flag: integrityFlag,
        })
        .select('id')
        .single();

      if (insertSubErr || !insertedSub) {
        return NextResponse.json(
          { error: insertSubErr?.message || 'Assessment already recorded.' },
          { status: 409 }
        );
      }

      const { data: updatedApp, error: appUpdateErr } = await admin
        .from('applications')
        .update({
          knowledge_score: knowledgeScore,
          logic_score: logicScore,
          combined_score: combinedScore,
          screening_status: 'completed',
          pipeline_stage: meetsStandards ? 'screened' : 'archived',
          integrity_flag: integrityFlag,
          completion_seconds: completionSeconds,
          paste_count: pasteCount,
          tab_switches: tabSwitches,
          meets_employer_standards: meetsStandards,
        })
        .eq('id', applicationId)
        .select('id')
        .maybeSingle();

      if (appUpdateErr || !updatedApp) {
        // Roll back submission row so inner catch resets screening_status back to 'pending' for clean retry
        await admin.from('assessment_submissions').delete().eq('id', insertedSub.id);
        throw new Error(
          `Failed updating application scores: ${appUpdateErr?.message || 'Application row not updated.'}`
        );
      }

      if (app.hunt_prospect_id) {
        const { data: updatedProspect, error: prospectUpdateErr } = await admin
          .from('hunt_prospects')
          .update({
            knowledge_score: knowledgeScore,
            logic_score: logicScore,
            combined_score: combinedScore,
            screened_at: new Date().toISOString(),
            outreach_status: meetsStandards ? 'qualified' : 'filtered_below_threshold',
          })
          .eq('id', app.hunt_prospect_id)
          .select('id')
          .maybeSingle();

        if (prospectUpdateErr || !updatedProspect) {
          // Roll back submission + application state so prospect state never diverges silently
          await admin.from('assessment_submissions').delete().eq('id', insertedSub.id);
          await admin
            .from('applications')
            .update({ screening_status: 'pending', pipeline_stage: 'new' })
            .eq('id', applicationId);
          throw new Error(
            `Failed updating prospect record: ${
              prospectUpdateErr?.message || 'Prospect row not updated.'
            }`
          );
        }
      }

      if (meetsStandards && job.employer_id) {
        const { data: empProfile } = await admin
          .from('profiles')
          .select('billing_email')
          .eq('id', job.employer_id)
          .maybeSingle();
        const { data: authOwner } = await admin.auth.admin.getUserById(job.employer_id);
        const employerEmail = empProfile?.billing_email || authOwner.user?.email || '';

        if (employerEmail) {
          const missed = gradedBreakdown.filter((g) => g.score < 70);
          const brief = Array.isArray(app.ai_brief) ? [...(app.ai_brief as string[])] : [];
          if (missed.length > 0) {
            brief.push(
              `Probe in interview: missed ${missed.length} assessment item(s) (${missed[0].section.toUpperCase()}).`
            );
          } else {
            brief.push('Scored 100% across screening benchmarks with clean pacing.');
          }

          await sendTransactionalEmail(env, {
            to: employerEmail,
            replyTo: app.candidate_email || undefined,
            subject:
              app.source_channel === 'autonomous_hunt'
                ? `[Priority Shortlist Match • ${combinedScore}%] ${app.candidate_name} qualified for ${job.title}`
                : `[New Screened Applicant • ${combinedScore}%] ${app.candidate_name} for ${job.title}`,
            html: buildApplicantDossierEmail({
              candidateName: app.candidate_name || 'Candidate',
              candidateEmail: app.candidate_email || '',
              jobTitle: job.title,
              sourceChannel: app.source_channel,
              matchScore,
              knowledgeScore,
              logicScore,
              integrityFlag,
              briefBullets: brief,
              dashboardUrl: `${env.siteUrl}/dashboard/employer?app=${applicationId}`,
            }),
          });
        }
      }

      return NextResponse.json({
        ok: true,
        knowledgeScore,
        logicScore,
        totalScore,
        combinedScore,
        passed,
        qualifiedForEmployerReview: meetsStandards,
      });
    } catch (innerErr: unknown) {
      await admin
        .from('applications')
        .update({ screening_status: 'pending' })
        .eq('id', applicationId)
        .eq('screening_status', 'grading');
      throw innerErr;
    }
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Assessment grading failed.' },
      { status: 500 }
    );
  }
}
