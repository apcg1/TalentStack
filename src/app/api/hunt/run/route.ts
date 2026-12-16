import { NextResponse } from 'next/server';
import { createClient as createAdminClient } from '@supabase/supabase-js';
import { createClient as createServerSupabase } from '@/lib/supabase/server';
import { getRuntimeEnv, type RuntimeEnv } from '@/lib/env';
import { buildHuntInviteEmail, sendTransactionalEmail } from '@/lib/email/resend';
import { sendCompliantOptInSms } from '@/lib/sms/twilio';

export const dynamic = 'force-dynamic';

interface DiscoveredSignal {
  fullName: string;
  headline: string;
  location: string;
  sourceUrl: string;
  signalType: string;
  signalLabel: string;
  snippet: string;
  email: string | null;
  phone: string | null;
  smsConsent: boolean;
  fitScore: number;
}

function extractEmailFromText(text: string): string | null {
  const match = text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  return match ? match[0].toLowerCase() : null;
}

async function searchWebSignals(
  env: RuntimeEnv,
  job: { title: string; location: string; required_skills: string[] | null }
): Promise<DiscoveredSignal[]> {
  const results: DiscoveredSignal[] = [];
  const skill = (job.required_skills || [])[0] || '';
  const locToken = /remote/i.test(job.location)
    ? 'Remote'
    : job.location.split(',')[0] || 'New Jersey';

  // 1. Serper Google X-Ray Search across LinkedIn Posts & Profiles
  if (env.serperApiKey) {
    const queries = [
      {
        q: `site:linkedin.com/posts "${job.title}" ("open to work" OR "#opentowork" OR "laid off" OR "looking for my next role") "${locToken}"`,
        type: 'layoff_post',
        label: 'LinkedIn Open-to-Work / Transition Post',
      },
      {
        q: `site:linkedin.com/in "${job.title}" "${skill}" ("open to work" OR "seeking new opportunities" OR "available immediately") "${locToken}"`,
        type: 'open_to_work',
        label: 'LinkedIn #OpenToWork Profile Signal',
      },
    ];

    for (const item of queries) {
      try {
        const res = await fetch('https://google.serper.dev/search', {
          method: 'POST',
          headers: {
            'X-API-KEY': env.serperApiKey,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ q: item.q, num: 8 }),
        });
        if (!res.ok) continue;
        const data = (await res.json()) as {
          organic?: Array<{ title?: string; link?: string; snippet?: string }>;
        };
        for (const org of data.organic || []) {
          const cleanName = (org.title || 'Candidate')
            .split(/[-|–•:]/)[0]
            .replace(/on LinkedIn/i, '')
            .trim();
          const snippet = org.snippet || '';
          results.push({
            fullName: cleanName.slice(0, 70) || 'Prospective Candidate',
            headline: `${job.title} • ${locToken}`,
            location: locToken,
            sourceUrl: org.link || '',
            signalType: item.type,
            signalLabel: item.label,
            snippet: snippet.slice(0, 280),
            email: extractEmailFromText(snippet),
            phone: null,
            smsConsent: false,
            fitScore: Math.min(94, 74 + (snippet.toLowerCase().includes(skill.toLowerCase()) ? 12 : 4)),
          });
        }
      } catch {
        // continue
      }
    }
  }

  // 2. Exa Neural People & Portfolio Availability Search
  if (env.exaApiKey) {
    try {
      const res = await fetch('https://api.exa.ai/search', {
        method: 'POST',
        headers: {
          'x-api-key': env.exaApiKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          query: `${job.title} ${skill} in ${locToken} open to work laid off seeking new role contact email`,
          numResults: 8,
          type: 'auto',
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          results?: Array<{ title?: string; url?: string; text?: string }>;
        };
        for (const r of data.results || []) {
          const txt = r.text || '';
          results.push({
            fullName: (r.title || 'Web Talent Match').split(/[-|]/)[0].trim().slice(0, 70),
            headline: `${job.title} Specialist`,
            location: locToken,
            sourceUrl: r.url || '',
            signalType: 'web_profile',
            signalLabel: 'Web / Portfolio Availability Signal',
            snippet: txt.slice(0, 260),
            email: extractEmailFromText(txt),
            phone: null,
            smsConsent: false,
            fitScore: 79,
          });
        }
      }
    } catch {
      // continue
    }
  }

  return results;
}

export async function POST(req: Request) {
  try {
    const url = new URL(req.url);
    const env = await getRuntimeEnv(url.origin);
    const bearer = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '').trim();
    const isCronAuth = Boolean(env.syncSecret && bearer === env.syncSecret);

    let employerUserId: string | null = null;
    if (!isCronAuth) {
      const supabaseUser = await createServerSupabase();
      const { data } = await supabaseUser.auth.getUser();
      if (!data.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
      employerUserId = data.user.id;
    }

    const body = (await req.json().catch(() => ({}))) as {
      jobId?: string;
      approveProspectId?: string;
      manualOverrideProspectId?: string;
    };

    const admin = createAdminClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
      auth: { persistSession: false },
    });

    // Manual override: promote a below-threshold hunted candidate into Employer Review
    if (body.manualOverrideProspectId && employerUserId) {
      const { data: p } = await admin
        .from('hunt_prospects')
        .update({ outreach_status: 'qualified', employer_override: true })
        .eq('id', body.manualOverrideProspectId)
        .eq('employer_id', employerUserId)
        .select('application_id')
        .maybeSingle();

      if (p?.application_id) {
        await admin
          .from('applications')
          .update({ meets_employer_standards: true, pipeline_stage: 'screened' })
          .eq('id', p.application_id);
      }
      return NextResponse.json({ ok: true, overridden: true });
    }

    // Co-Pilot 1-click approve single prospect outreach
    if (body.approveProspectId && employerUserId) {
      const { data: prospect } = await admin
        .from('hunt_prospects')
        .select('*, jobs!inner(title, company_name, location, salary_range)')
        .eq('id', body.approveProspectId)
        .eq('employer_id', employerUserId)
        .maybeSingle();

      if (!prospect || !prospect.email) {
        return NextResponse.json(
          { error: 'Prospect has no direct email enriched; open their LinkedIn URL directly.' },
          { status: 400 }
        );
      }

      const jobRec = Array.isArray(prospect.jobs) ? prospect.jobs[0] : prospect.jobs;
      const inviteUrl = `${env.siteUrl}/hunt-invite/${prospect.invite_token}`;
      const unsubUrl = `${env.siteUrl}/api/hunt/unsubscribe?token=${prospect.invite_token}`;

      await sendTransactionalEmail(env, {
        to: prospect.email,
        subject: `Fast-Track Invite: ${jobRec.title} at ${jobRec.company_name}`,
        html: buildHuntInviteEmail({
          prospectName: prospect.full_name,
          jobTitle: jobRec.title,
          companyName: jobRec.company_name,
          location: jobRec.location,
          salaryRange: jobRec.salary_range || '',
          personalizedMessage:
            prospect.outreach_body ||
            `Hi ${prospect.full_name.split(' ')[0]},\n\nOur hiring team came across your background and wanted to invite you to fast-track directly to our shortlist for ${jobRec.title} at ${jobRec.company_name}.`,
          inviteUrl,
          unsubscribeUrl: unsubUrl,
          mailingAddress: env.mailingAddress,
        }),
      });

      await admin
        .from('hunt_prospects')
        .update({ outreach_status: 'contacted', contacted_at: new Date().toISOString() })
        .eq('id', prospect.id);

      return NextResponse.json({ ok: true, contacted: 1 });
    }

    // Sweep open jobs with hunt_mode in ('copilot', 'autonomous')
    let query = admin
      .from('jobs')
      .select(
        'id, employer_id, title, company_name, location, salary_range, required_skills, hunt_mode, hunt_min_fit'
      )
      .eq('status', 'open')
      .eq('is_external', false)
      .neq('hunt_mode', 'off')
      .limit(25);

    if (body.jobId) query = query.eq('id', body.jobId);
    if (employerUserId) query = query.eq('employer_id', employerUserId);

    const { data: activeJobs } = await query;
    let discoveredCount = 0;
    let contactedCount = 0;
    let nudgedCount = 0;

    for (const job of activeJobs || []) {
      const { data: emp } = await admin
        .from('profiles')
        .select('monthly_hunt_quota, hunts_used_this_period, subscription_status')
        .eq('id', job.employer_id)
        .maybeSingle();

      const quota = emp?.monthly_hunt_quota ?? 50;
      let used = emp?.hunts_used_this_period ?? 0;

      // 1. Internal TalentStack Talent Pool & Past Candidates (Zero Quota Cost)
      const { data: poolLeads } = await admin
        .from('talent_pool_leads')
        .select('full_name, email, phone, sms_consent, target_role, resume_summary, linkedin_url')
        .limit(30);

      const internalSignals: DiscoveredSignal[] = (poolLeads || [])
        .filter((l) => {
          const hay = `${l.target_role || ''} ${l.resume_summary || ''}`.toLowerCase();
          const titleWord = job.title.toLowerCase().split(/\s+/)[0] || '';
          return titleWord.length > 2 && hay.includes(titleWord);
        })
        .map((l) => ({
          fullName: l.full_name,
          headline: l.target_role || job.title,
          location: job.location,
          sourceUrl: l.linkedin_url || '',
          signalType: 'vault_match',
          signalLabel: 'TalentStack Internal Vault Match',
          snippet: (l.resume_summary || '').slice(0, 240),
          email: l.email.toLowerCase(),
          phone: l.phone,
          smsConsent: Boolean(l.sms_consent),
          fitScore: 84,
        }));

      // 2. External LinkedIn & Web Open-to-Work Signals
      const externalSignals =
        used < quota ? await searchWebSignals(env, job) : [];

      const combined = [...internalSignals, ...externalSignals];

      for (const sig of combined) {
        if (sig.fitScore < Math.max(60, (job.hunt_min_fit ?? 75) - 10)) continue;

        // Check global suppression
        if (sig.email) {
          const { data: sup } = await admin
            .from('outreach_suppressions')
            .select('id')
            .ilike('email', sig.email)
            .maybeSingle();
          if (sup) continue;
        }

        // Deduplicate per job by email or sourceUrl
        if (sig.email) {
          const { data: dup } = await admin
            .from('hunt_prospects')
            .select('id')
            .eq('job_id', job.id)
            .ilike('email', sig.email)
            .maybeSingle();
          if (dup) continue;
        } else if (sig.sourceUrl) {
          const { data: dupUrl } = await admin
            .from('hunt_prospects')
            .select('id')
            .eq('job_id', job.id)
            .eq('source_url', sig.sourceUrl)
            .maybeSingle();
          if (dupUrl) continue;
        }

        const firstName = sig.fullName.split(/\s+/)[0] || 'there';
        const messageBody = `Hi ${firstName},\n\nWe spotted your ${sig.signalLabel.toLowerCase()} and thought your background aligned strongly with our open ${job.title} role at ${job.company_name} (${job.location}${job.salary_range ? ` • ${job.salary_range}` : ''}).\n\nInstead of a traditional resume black hole, you can take our 3-minute Fast-Track role screen below—passing puts your profile directly on our hiring manager's desk today.`;

        const shouldAutoSend =
          job.hunt_mode === 'autonomous' &&
          Boolean(sig.email) &&
          (sig.signalType === 'vault_match' || used < quota);

        const { data: inserted } = await admin
          .from('hunt_prospects')
          .insert({
            job_id: job.id,
            employer_id: job.employer_id,
            full_name: sig.fullName,
            headline: sig.headline,
            location: sig.location,
            source_url: sig.sourceUrl || null,
            signal_type: sig.signalType,
            signal_label: sig.signalLabel,
            signal_snippet: sig.snippet,
            email: sig.email,
            phone: sig.phone,
            sms_consent: sig.smsConsent,
            profile_fit_score: sig.fitScore,
            outreach_subject: `Fast-Track Invite: ${job.title} at ${job.company_name}`,
            outreach_body: messageBody,
            outreach_status: shouldAutoSend ? 'contacted' : 'discovered',
            contacted_at: shouldAutoSend ? new Date().toISOString() : null,
          })
          .select('id, invite_token')
          .single();

        if (!inserted) continue;
        discoveredCount++;

        if (shouldAutoSend && sig.email) {
          const inviteUrl = `${env.siteUrl}/hunt-invite/${inserted.invite_token}`;
          const unsubUrl = `${env.siteUrl}/api/hunt/unsubscribe?token=${inserted.invite_token}`;

          await sendTransactionalEmail(env, {
            to: sig.email,
            subject: `Fast-Track Invite: ${job.title} at ${job.company_name}`,
            html: buildHuntInviteEmail({
              prospectName: sig.fullName,
              jobTitle: job.title,
              companyName: job.company_name,
              location: job.location,
              salaryRange: job.salary_range || '',
              personalizedMessage: messageBody,
              inviteUrl,
              unsubscribeUrl: unsubUrl,
              mailingAddress: env.mailingAddress,
            }),
          });

          if (sig.phone && sig.smsConsent) {
            await sendCompliantOptInSms(env, {
              toPhone: sig.phone,
              hasExplicitConsent: true,
              body: `TalentStack Fast-Track: ${job.company_name} matched you for ${job.title} (${job.salary_range || job.location}). 3-min screen: ${inviteUrl}`,
            });
          }

          contactedCount++;
          if (sig.signalType !== 'vault_match') {
            used++;
            await admin
              .from('profiles')
              .update({ hunts_used_this_period: used })
              .eq('id', job.employer_id);
          }
        }
      }

      // 3. Single 48-Hour Nudge for Contacted Prospects Who Haven't Finished Screening
      if (job.hunt_mode === 'autonomous') {
        const twoDaysAgo = new Date(Date.now() - 48 * 3_600_000).toISOString();
        const { data: stale } = await admin
          .from('hunt_prospects')
          .select('id, full_name, email, phone, sms_consent, invite_token')
          .eq('job_id', job.id)
          .eq('outreach_status', 'contacted')
          .is('nudged_at', null)
          .lte('contacted_at', twoDaysAgo)
          .limit(10);

        for (const st of stale || []) {
          if (!st.email) continue;
          const inviteUrl = `${env.siteUrl}/hunt-invite/${st.invite_token}`;
          const unsubUrl = `${env.siteUrl}/api/hunt/unsubscribe?token=${st.invite_token}`;

          await sendTransactionalEmail(env, {
            to: st.email,
            subject: `Quick reminder: ${job.title} Fast-Track slot at ${job.company_name}`,
            html: buildHuntInviteEmail({
              prospectName: st.full_name,
              jobTitle: job.title,
              companyName: job.company_name,
              location: job.location,
              salaryRange: job.salary_range || '',
              personalizedMessage: `Hi ${st.full_name.split(' ')[0]},\n\nJust one quick follow-up—your Fast-Track screening link for ${job.title} at ${job.company_name} is still open if you'd like to jump straight onto the hiring manager's review list.`,
              inviteUrl,
              unsubscribeUrl: unsubUrl,
              mailingAddress: env.mailingAddress,
            }),
          });

          await admin
            .from('hunt_prospects')
            .update({ outreach_status: 'nudged', nudged_at: new Date().toISOString() })
            .eq('id', st.id);
          nudgedCount++;
        }
      }
    }

    return NextResponse.json({
      ok: true,
      discovered: discoveredCount,
      contacted: contactedCount,
      nudged: nudgedCount,
      externalSignalProvidersConfigured: {
        serper: Boolean(env.serperApiKey),
        exa: Boolean(env.exaApiKey),
        twilioSms: Boolean(env.twilioAccountSid && env.twilioPhoneNumber),
      },
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Autonomous hunt sweep failed.' },
      { status: 500 }
    );
  }
}
