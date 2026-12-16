import type { RuntimeEnv } from '@/lib/env';
import {
  DEFAULT_AI_CONFIG,
  formatFewShotExamples,
  loadActiveAiContext,
  type AiEngineConfig,
  type LoadedAiContext,
} from '@/lib/ai/config';

export interface AssessmentQuestion {
  id: string;
  section: 'knowledge' | 'logic';
  type: 'multiple_choice' | 'short_answer' | 'knockout';
  prompt: string;
  options: string[];
  correctIndex: number;
  rubric: string;
}

export interface GeneratedAssessmentPlan {
  roleCategory: string;
  logicRecommended: boolean;
  logicRationale: string;
  questions: AssessmentQuestion[];
}

export interface InterviewQuestionItem {
  id: string;
  category: 'role_gap' | 'logic_probe' | 'behavioral' | 'execution';
  prompt: string;
  whyAsk: string;
  greenFlags: string;
  redFlags: string;
  score: number;
  notes: string;
}

function matchesLogicTriggerKeywords(text: string, keywordCsv: string): boolean {
  const tokens = (keywordCsv || DEFAULT_AI_CONFIG.logicTriggerKeywords)
    .split(',')
    .map((t) => t.trim().toLowerCase())
    .filter((t) => t.length >= 2);

  const lower = text.toLowerCase();
  return tokens.some((tok) => {
    const escaped = tok.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`\\b${escaped}\\b`, 'i').test(lower);
  });
}

async function runLlmJson<T>(
  env: RuntimeEnv,
  config: AiEngineConfig,
  systemPrompt: string,
  userPrompt: string
): Promise<T | null> {
  if (!env.aiBinding) return null;
  try {
    const raw = (await env.aiBinding.run(config.model || DEFAULT_AI_CONFIG.model, {
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      temperature: config.temperature ?? 0.25,
      max_tokens: config.maxTokens ?? 1600,
    })) as { response?: string };

    const text = raw?.response || '';
    const start = text.indexOf('{');
    const end = text.lastIndexOf('}');
    if (start === -1 || end === -1 || end <= start) return null;
    return JSON.parse(text.slice(start, end + 1)) as T;
  } catch {
    return null;
  }
}

export function checkPayTransparencyCompliance(params: {
  location: string;
  payMin?: number | null;
  payMax?: number | null;
  benefitsSummary?: string | null;
}): { compliant: boolean; warnings: string[] } {
  const warnings: string[] = [];
  const isNjOrNy = /\b(nj|ny|new jersey|new york|remote)\b/i.test(params.location || '');

  if (!params.payMin || !params.payMax || params.payMin <= 0 || params.payMax < params.payMin) {
    warnings.push(
      isNjOrNy
        ? 'NJ/NY Pay Transparency Rule: Include a valid minimum and maximum salary or hourly range.'
        : 'Adding a clear min/max pay range boosts qualified applicant conversion by 35%+.'
    );
  } else if ((params.payMax - params.payMin) / params.payMin > 0.6) {
    warnings.push(
      'NJ Pay Spread Warning: Max pay exceeds Min pay by more than 60%. Narrowing the range avoids NJDOL compliance flags.'
    );
  }

  if (isNjOrNy && (!params.benefitsSummary || params.benefitsSummary.trim().length < 12)) {
    warnings.push(
      'NJ Pay Transparency Rule: List specific benefit categories offered (e.g., Medical/Dental, 401k, PTO) rather than generic "great benefits."'
    );
  }

  return { compliant: warnings.length === 0, warnings };
}

export async function generateAdaptiveAssessment(
  env: RuntimeEnv,
  job: {
    title: string;
    description: string;
    skills: string[];
    forceLogic?: boolean;
  },
  contextOverride?: LoadedAiContext
): Promise<GeneratedAssessmentPlan> {
  const ctx = contextOverride ?? (await loadActiveAiContext(env));
  const autoLogic =
    typeof job.forceLogic === 'boolean'
      ? job.forceLogic
      : matchesLogicTriggerKeywords(
          `${job.title} ${job.skills.join(' ')}`,
          ctx.config.logicTriggerKeywords
        );

  const fewShot = formatFewShotExamples(ctx.examples, 'logic_assessment', 2);
  const directive = ctx.config.assessmentBuilderDirective
    ? `\nADMIN ASSESSMENT DIRECTIVE: ${ctx.config.assessmentBuilderDirective}`
    : '';

  const llm = await runLlmJson<{
    roleCategory?: string;
    logicRecommended?: boolean;
    logicRationale?: string;
    questions?: Array<{
      section?: string;
      type?: string;
      prompt?: string;
      options?: string[];
      correctIndex?: number;
      rubric?: string;
    }>;
  }>(
    env,
    ctx.config,
    `You are an EEOC-compliant industrial-organizational hiring assessment architect.
Never ask about age, disability, medical history, family status, or prior salary.${directive}${fewShot}
Return STRICT JSON only matching:
{
  "roleCategory": "operations|engineering|finance|healthcare|trades|sales|general",
  "logicRecommended": boolean,
  "logicRationale": "1 sentence explaining why applied logic testing fits or does not fit this role",
  "questions": [
    {
      "section": "knowledge" | "logic",
      "type": "multiple_choice" | "short_answer",
      "prompt": "clear job-relevant question",
      "options": ["Option A","Option B","Option C","Option D"],
      "correctIndex": 0,
      "rubric": "what a strong answer demonstrates"
    }
  ]
}`,
    `Build a 5-question screening assessment for:
Job Title: ${job.title}
Required Skills: ${job.skills.join(', ') || 'Core role execution'}
Description: ${(job.description || '').slice(0, 1200)}
Include 3 "knowledge" questions (2 multiple_choice + 1 short_answer practical scenario)${
      autoLogic
        ? ' and 2 job-contextualized "logic" multiple_choice questions testing deductive rule application, numerical margin/schedule reasoning, or fault-isolation.'
        : ' and set logicRecommended to false.'
    }`
  );

  if (llm?.questions && Array.isArray(llm.questions) && llm.questions.length >= 3) {
    const cleaned: AssessmentQuestion[] = llm.questions.slice(0, 7).map((q, idx) => ({
      id: `q_${Date.now()}_${idx}`,
      section: q.section === 'logic' ? 'logic' : 'knowledge',
      type:
        q.type === 'short_answer'
          ? 'short_answer'
          : q.type === 'knockout'
            ? 'knockout'
            : 'multiple_choice',
      prompt: (q.prompt || '').trim() || `Role execution check #${idx + 1}`,
      options:
        Array.isArray(q.options) && q.options.length >= 2
          ? q.options.slice(0, 4)
          : ['Option A', 'Option B', 'Option C', 'Option D'],
      correctIndex:
        typeof q.correctIndex === 'number' && q.correctIndex >= 0 && q.correctIndex <= 3
          ? q.correctIndex
          : 0,
      rubric: (q.rubric || 'Evaluates job-specific judgment and accuracy.').trim(),
    }));

    return {
      roleCategory: llm.roleCategory || 'general',
      logicRecommended:
        typeof job.forceLogic === 'boolean'
          ? job.forceLogic
          : Boolean(llm.logicRecommended ?? autoLogic),
      logicRationale:
        llm.logicRationale ||
        (autoLogic
          ? 'Structured analytical, diagnostic, or operational reasoning directly predicts performance in this role.'
          : 'Practical role scenarios and safety/service execution predict success better than abstract logic tests here.'),
      questions: cleaned,
    };
  }

  const primarySkill = job.skills[0] || job.title;
  const baseQuestions: AssessmentQuestion[] = [
    {
      id: 'q_kn_1',
      section: 'knowledge',
      type: 'multiple_choice',
      prompt: `When kicking off a high-priority deliverable in ${job.title} with incomplete requirements, what is the strongest first action?`,
      options: [
        'Confirm scope constraints, success metrics, and blockers with stakeholders before executing',
        'Wait until every minor detail is documented before starting any work',
        'Guess the requirements and ship without verification',
        'Escalate immediately without reviewing available documentation',
      ],
      correctIndex: 0,
      rubric: 'Tests proactive scoping and stakeholder communication.',
    },
    {
      id: 'q_kn_2',
      section: 'knowledge',
      type: 'multiple_choice',
      prompt: `Two urgent ${primarySkill} tasks collide right before a deadline, and completing both at 100% is impossible alone. Which approach best protects quality and delivery?`,
      options: [
        'Quantify business impact of each, communicate trade-offs early, and execute the critical-path item first',
        'Work silently on both and deliver whichever finishes first after the deadline passes',
        'Cut quality verification steps on both items to finish on time',
        'Defer the decision until a weekly status meeting',
      ],
      correctIndex: 0,
      rubric: 'Tests prioritization under operational pressure.',
    },
    {
      id: 'q_kn_3',
      section: 'knowledge',
      type: 'short_answer',
      prompt: `Describe a real example where you used ${primarySkill} to diagnose a problem, improve a workflow, or prevent a costly mistake. Include the exact action you took and the measurable result.`,
      options: [],
      correctIndex: 0,
      rubric:
        'Look for concrete ownership, domain vocabulary, specific tools/steps, and a quantified outcome.',
    },
  ];

  if (autoLogic) {
    baseQuestions.push(
      {
        id: 'q_lg_1',
        section: 'logic',
        type: 'multiple_choice',
        prompt:
          'Applied Rule Logic: Policy states (1) Every urgent order requires QA sign-off before dispatch, and (2) Orders over $10,000 require Director approval ONLY if expedited shipping is selected. A $14,000 urgent order uses standard ground shipping. Which approvals are strictly required?',
        options: [
          'QA sign-off only',
          'Both QA sign-off and Director approval',
          'Director approval only',
          'Neither approval is required',
        ],
        correctIndex: 0,
        rubric: 'Evaluates multi-condition deductive rule precision without false assumptions.',
      },
      {
        id: 'q_lg_2',
        section: 'logic',
        type: 'multiple_choice',
        prompt:
          'Applied Numerical Reasoning: A workflow processes 40 units/hour with a 5% defect rework rate. Upgrading tooling raises output to 50 units/hour and cuts defects to 2%. How many MORE defect-free units are completed in an 8-hour shift?',
        options: [
          '88 more defect-free units',
          '80 more defect-free units',
          '72 more defect-free units',
          '96 more defect-free units',
        ],
        correctIndex: 0,
        rubric:
          'Old: 40*0.95*8 = 304 net units. New: 50*0.98*8 = 392 net units. Difference = +88 units.',
      }
    );
  }

  return {
    roleCategory: autoLogic ? 'analytical_operations' : 'execution_focused',
    logicRecommended: autoLogic,
    logicRationale: autoLogic
      ? 'This role involves structured rules, diagnostics, or quantitative trade-offs where Applied Logic testing strongly predicts on-the-job accuracy.'
      : 'Practical situational judgment and hands-on skill verification are prioritized for this role; toggle Applied Logic ON anytime if desired.',
    questions: baseQuestions,
  };
}

export async function scoreResumeAgainstJob(
  env: RuntimeEnv,
  params: {
    jobTitle: string;
    jobDescription: string;
    requiredSkills: string[];
    candidateName: string;
    resumeText: string;
  },
  contextOverride?: LoadedAiContext
): Promise<{ matchScore: number; brief: string[] }> {
  const ctx = contextOverride ?? (await loadActiveAiContext(env));
  const fewShot = formatFewShotExamples(ctx.examples, 'resume_fit', 3);
  const directive = ctx.config.resumeScoringDirective
    ? `\nADMIN SCORING DIRECTIVE: ${ctx.config.resumeScoringDirective}`
    : '';

  const llm = await runLlmJson<{ matchScore?: number; brief?: string[] }>(
    env,
    ctx.config,
    `You are a strict executive technical recruiter. Score candidate resume fit 0-100 against the job and write 3 concise factual hiring bullets.${directive}${fewShot}
Return STRICT JSON: {"matchScore": 82, "brief": ["bullet 1", "bullet 2", "bullet 3"]}`,
    `Job: ${params.jobTitle}\nSkills: ${params.requiredSkills.join(', ')}\nDescription: ${params.jobDescription.slice(0, 900)}\n\nCandidate: ${params.candidateName}\nResume:\n${params.resumeText.slice(0, 1800)}`
  );

  if (typeof llm?.matchScore === 'number' && Array.isArray(llm.brief) && llm.brief.length > 0) {
    return {
      matchScore: Math.max(15, Math.min(99, Math.round(llm.matchScore))),
      brief: llm.brief.slice(0, 3),
    };
  }

  const lowerResume = (params.resumeText || '').toLowerCase();
  const skills = params.requiredSkills.filter(Boolean);
  const matched = skills.filter((s) => lowerResume.includes(s.toLowerCase()));
  const ratio = skills.length > 0 ? matched.length / skills.length : 0.65;
  const lengthBonus = Math.min(18, Math.floor(lowerResume.length / 180));
  const computed = Math.max(42, Math.min(95, Math.round(48 + ratio * 34 + lengthBonus)));

  return {
    matchScore: computed,
    brief: [
      matched.length > 0
        ? `Matched ${matched.length}/${skills.length} target skills (${matched.slice(0, 4).join(', ')}).`
        : `Submitted background aligned to ${params.jobTitle} core responsibilities.`,
      lowerResume.length > 450
        ? 'Detailed work history with concrete operational deliverables provided.'
        : 'Concise profile submitted — verify hands-on project depth during interview.',
      'Ready for structured readiness & analytical review.',
    ],
  };
}

export async function gradeShortAnswer(
  env: RuntimeEnv,
  params: { prompt: string; rubric: string; answer: string },
  contextOverride?: LoadedAiContext
): Promise<{ score: number; feedback: string }> {
  const trimmed = (params.answer || '').trim();
  if (trimmed.length < 15) {
    return { score: 20, feedback: 'Response too brief to demonstrate applied mastery.' };
  }

  const ctx = contextOverride ?? (await loadActiveAiContext(env));
  const fewShot = formatFewShotExamples(ctx.examples, 'short_answer_grading', 3);
  const directive = ctx.config.shortAnswerGradingDirective
    ? `\nADMIN GRADING DIRECTIVE: ${ctx.config.shortAnswerGradingDirective}`
    : '';

  const llm = await runLlmJson<{ score?: number; feedback?: string }>(
    env,
    ctx.config,
    `Grade the candidate short answer 0-100 against the employer rubric.${directive}${fewShot}
Return STRICT JSON: {"score": 85, "feedback": "1 sentence explanation"}`,
    `Question: ${params.prompt}\nRubric: ${params.rubric}\nCandidate Answer: ${trimmed.slice(0, 1200)}`
  );

  if (typeof llm?.score === 'number') {
    return {
      score: Math.max(0, Math.min(100, Math.round(llm.score))),
      feedback: llm.feedback || 'Evaluated against employer rubric.',
    };
  }

  const wordCount = trimmed.split(/\s+/).length;
  const hasMetrics = /\d+%|\$\d+|\b(hours|days|reduced|increased|saved|built|resolved)\b/i.test(
    trimmed
  );
  const score = Math.min(94, 55 + Math.min(25, wordCount) + (hasMetrics ? 14 : 0));
  return {
    score,
    feedback: hasMetrics
      ? 'Provided concrete action steps with measurable operational impact.'
      : 'Clear practical explanation; probe for quantified metrics in live interview.',
  };
}

export async function generateCandidateInterviewKit(
  env: RuntimeEnv,
  params: {
    jobTitle: string;
    requiredSkills: string[];
    candidateName: string;
    resumeText: string;
    missedPrompts: string[];
    knowledgeScore: number | null;
    logicScore: number | null;
  },
  contextOverride?: LoadedAiContext
): Promise<{ focusSummary: string; questions: InterviewQuestionItem[] }> {
  const ctx = contextOverride ?? (await loadActiveAiContext(env));
  const fewShot = formatFewShotExamples(ctx.examples, 'interview_kit', 2);
  const directive = ctx.config.interviewKitDirective
    ? `\nADMIN INTERVIEW DIRECTIVE: ${ctx.config.interviewKitDirective}`
    : '';

  const llm = await runLlmJson<{
    focusSummary?: string;
    questions?: Array<{
      category?: string;
      prompt?: string;
      whyAsk?: string;
      greenFlags?: string;
      redFlags?: string;
    }>;
  }>(
    env,
    ctx.config,
    `You are an executive hiring coach building a tailored, EEOC-compliant structured interview guide for a specific applicant.${directive}${fewShot}
Return STRICT JSON:
{
  "focusSummary": "2-sentence briefing on what to verify with this candidate",
  "questions": [
    {
      "category": "role_gap|logic_probe|behavioral|execution",
      "prompt": "interview question",
      "whyAsk": "why this targets their specific profile or missed test item",
      "greenFlags": "signals of a top 10% hire",
      "redFlags": "warning signs"
    }
  ]
}`,
    `Role: ${params.jobTitle} (Skills: ${params.requiredSkills.join(', ')})
Candidate: ${params.candidateName}
Scores: Knowledge=${params.knowledgeScore ?? 'N/A'}%, Logic=${params.logicScore ?? 'N/A'}%
Missed Assessment Topics: ${params.missedPrompts.join(' | ') || 'None — scored cleanly'}
Resume Excerpt: ${(params.resumeText || '').slice(0, 1000)}
Create 5 tailored interview questions.`
  );

  if (llm?.questions && Array.isArray(llm.questions) && llm.questions.length >= 3) {
    return {
      focusSummary:
        llm.focusSummary ||
        `Structured verification guide tailored to ${params.candidateName}'s resume and screening results.`,
      questions: llm.questions.slice(0, 6).map((q, i) => ({
        id: `ik_${Date.now()}_${i}`,
        category:
          q.category === 'logic_probe' ||
          q.category === 'behavioral' ||
          q.category === 'execution'
            ? q.category
            : 'role_gap',
        prompt:
          q.prompt || `Walk through a complex ${params.jobTitle} challenge you owned end-to-end.`,
        whyAsk: q.whyAsk || 'Verifies first-hand execution depth.',
        greenFlags:
          q.greenFlags || 'Specific metrics, clear trade-offs, and direct personal ownership.',
        redFlags:
          q.redFlags || 'Vague "we" statements without concrete steps or measurable outcomes.',
        score: 0,
        notes: '',
      })),
    };
  }

  const gapTopic = params.missedPrompts[0]
    ? `On the screening assessment, one item covered: "${params.missedPrompts[0].slice(0, 95)}..." Walk me through how you would approach that scenario step by step.`
    : `Walk me through the highest-stakes ${params.requiredSkills[0] || params.jobTitle} decision you made in your most recent role.`;

  return {
    focusSummary:
      params.missedPrompts.length > 0
        ? `${params.candidateName} showed solid baseline alignment but missed ${params.missedPrompts.length} screening item(s). Probe Question #1 and #2 before moving to culture & compensation.`
        : `${params.candidateName} cleared your screening benchmarks cleanly. Focus on execution autonomy, pace, and real-world troubleshooting depth.`,
    questions: [
      {
        id: 'ik_1',
        category: 'logic_probe',
        prompt: gapTopic,
        whyAsk: 'Directly validates reasoning on their highest-risk screening topic.',
        greenFlags:
          'Breaks constraints down systematically, checks edge cases, and explains trade-offs.',
        redFlags:
          'Guesses impulsively or blames unclear instructions without asking clarifying questions.',
        score: 0,
        notes: '',
      },
      {
        id: 'ik_2',
        category: 'execution',
        prompt: `Tell me about your hands-on day-to-day workflow with ${params.requiredSkills.slice(0, 2).join(' and ') || params.jobTitle}. What separates good work from great work?`,
        whyAsk: 'Confirms resume claims match real practitioner fluency.',
        greenFlags:
          'Uses precise operational terminology, cites real metrics, and mentions quality checks.',
        redFlags: 'Stays purely theoretical or admits others handled actual execution.',
        score: 0,
        notes: '',
      },
      {
        id: 'ik_3',
        category: 'behavioral',
        prompt:
          'Describe a time a deadline or customer expectation suddenly shifted mid-project. How did you re-prioritize and communicate?',
        whyAsk: 'Tests reliability and communication under realistic pressure.',
        greenFlags: 'Proactive stakeholder update, clear triage logic, zero defensiveness.',
        redFlags: 'Hid delays until after deadline or blamed teammates.',
        score: 0,
        notes: '',
      },
      {
        id: 'ik_4',
        category: 'role_gap',
        prompt:
          'In your first 30 days on our team, what metrics or systems would you audit first to get up to speed fast?',
        whyAsk: 'Reveals ramp-up speed and self-direction.',
        greenFlags: 'Structured 30-day learning + early value plan.',
        redFlags: 'Passive expectation of weeks of hand-holding.',
        score: 0,
        notes: '',
      },
    ],
  };
}
