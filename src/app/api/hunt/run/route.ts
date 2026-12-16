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

  if (env.serperApiKey) {
    const queries = [
      {
        q: `site:linkedin.com/posts "${job.title}" ("open to work" OR "#opentowork" OR "laid off" OR "looking for my next role") "${locToken}"`,
        type: 'priority_match',
        label: 'Priority Match',
      },
      {
        q: `site:linkedin.com/in "${job.title}" "${skill}" ("open to work" OR "seeking new opportunities" OR "available immediately") "${locToken}"`,
        type: 'priority_match',
        label: 'Priority Match',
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
            fullName: cleanName.slice(0, 70) || 'Candidate',
            headline: `${job.title} • ${locToken}`,
            location: locToken,
            sourceUrl: org.link || '',
            signalType: item.type,
            signalLabel: item.label,
            snippet: snippet.slice(0, 280),
            email: extractEmailFromText(snippet),
            phone: null,
            smsConsent: false,
            fitScore: Math.min(
              94,
              74 + (snippet.toLowerCase().includes(skill.toLowerCase()) ? 12 : 4)
            ),
          });
        }
      } catch {
        // continue silently
      }
    }
  }

  if (env.exaApiKey) {
    try {
      const res = await fetch('https://api.exa.ai/search', {
        method: 'POST',
        headers: {
          'x-api-key': env.exaApiKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          query: `${job.title} ${skill} in ${locToken} open to work seeking new role contact email`,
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
            fullName: (r.title || 'Candidate').split(/[-|]/)[0].trim().slice(0, 70),
            headline: `${job.title} Specialist`,
            location: locToken,
            sourceUrl: r.url || '',
            signalType: 'priority_match',
            signalLabel: 'Priority Match',
            snippet: txt.slice(0, 260),
            email: extractEmailFromText(txt),
            phone: null,
            smsConsent: false,
            fitScore: 79,
          });
        }
      }
    } catch {
      // continue silently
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

    if (body.manualOverrideProspectId && employerUserId) {
      const { data: p, error: ovErr } = await admin
        .from('hunt_prospects')
        .update({ outreach_status: 'qualified', employer_override: true })
        .eq('id', body.manualOverrideProspectId)
        .eq('employer_id', employerUserId)
        .select('application_id')
        .maybeSingle();

      if (ovErr) {
        return NextResponse.json({ error: ovErr.message }, { status: 500 });
      }

      if (p?.application_id) {
        const { error: appErr } = await admin
          .from('applications')
          .update({ meets_employer_standards: true, pipeline_stage: 'screened' })
          .eq('id', p.application_id);
        if (appErr) {
          return NextResponse.json({ error: appErr.message }, { status: 500 });
        }
      }
      return NextResponse.json({ ok: true, overridden: true });
    }

    if (body.approveProspectId && employerUserId) {
      const { data: prospect } = await admin
        .from('hunt_prospects')
        .select('*, jobs!inner(title, company_name, location, salary_range)')
        .eq('id', body.approveProspectId)
        .eq('employer_id', employerUserId)
        .maybeSingle();

      if (!prospect || !prospect.email) {
        return NextResponse.json(
          { error: 'Direct email unavailable for this profile.' },
          { status: 400 }
        );
      }

      const jobRec = Array.isArray(prospect.jobs) ? prospect.jobs[0] : prospect.jobs;
      const inviteUrl = `${env.siteUrl}/hunt-invite/${prospect.invite_token}`;
      const unsubUrl = `${env.siteUrl}/api/hunt/unsubscribe?token=${prospect.invite_token}`;

      const emailResult = await sendTransactionalEmail(env, {
        to: prospect.email,
        subject: `Shortlist Invitation: ${jobRec.title} at ${jobRec.company_name}`,
        html: buildHuntInviteEmail({
          prospectName: prospect.full_name,
          jobTitle: jobRec.title,
          companyName: jobRec.company_name,
          location: jobRec.location,
          salaryRange: jobRec.salary_range || '',
          personalizedMessage:
            prospect.outreach_body ||
            `Hi ${prospect.full_name.split(' ')[0]},\n\nYour background stood out as a strong match for our open ${jobRec.title} position at ${jobRec.company_name}. We invite you to apply directly to our priority shortlist below.`,
          inviteUrl,
          unsubscribeUrl: unsubUrl,
          mailingAddress: env.mailingAddress,
        }),
      });

      if (!emailResult.ok) {
        return NextResponse.json(
          { error: emailResult.error || 'Failed to deliver invitation email.' },
          { status: 502 }
        );
      }

      const { error: markErr } = await admin
        .from('hunt_prospects')
        .update({ outreach_status: 'contacted', contacted_at: new Date().toISOString() })
        .eq('id', prospect.id);

      if (markErr) {
        return NextResponse.json({ error: markErr.message }, { status: 500 });
      }

      if (prospect.signal_type !== 'vault_match') {
        const { data: empProf } = await admin
          .from('profiles')
          .select('hunts_used_this_period')
          .eq('id', employerUserId)
          .maybeSingle();

        await admin
          .from('profiles')
          .update({ hunts_used_this_period: (empProf?.hunts_used_this_period ?? 0) + 1 })
          .eq('id', employerUserId);
      }

      return NextResponse.json({ ok: true, contacted: 1 });
    }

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
    let deliveryFailures = 0;

    for (const job of activeJobs || []) {
      const { data: emp } = await admin
        .from('profiles')
        .select('monthly_hunt_quota, hunts_used_this_period')
        .eq('id', job.employer_id)
        .maybeSingle();

      const quota = emp?.monthly_hunt_quota ?? 50;
      let used = emp?.hunts_used_this_period ?? 0;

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
          signalLabel: 'Priority Match',
          snippet: (l.resume_summary || '').slice(0, 240),
          email: l.email.toLowerCase(),
          phone: l.phone,
          smsConsent: Boolean(l.sms_consent),
          fitScore: 84,
        }));

      const externalSignals = used < quota ? await searchWebSignals(env, job) : [];
      const combined = [...internalSignals, ...externalSignals];

      for (const sig of combined) {
        if (sig.fitScore < Math.max(60, (job.hunt_min_fit ?? 75) - 10)) continue;

        if (sig.email) {
          const { data: sup } = await admin
            .from('outreach_suppressions')
            .select('id')
            .ilike('email', sig.email)
            .maybeSingle();
          if (sup) continue;
        }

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
        const messageBody = `Hi ${firstName},\n\nYour professional background stood out as a strong match for our open ${job.title} opportunity at ${job.company_name} (${job.location}${job.salary_range ? ` • ${job.salary_range}` : ''}).\n\nYou are invited to submit a priority application directly to our hiring team's shortlist using the private link below.`;

        // Always insert as 'discovered' first; only promote to 'contacted' & increment quota AFTER verified email delivery
        const { data: inserted, error: insertErr } = await admin
          .from('hunt_prospects')
          .insert({
            job_id: job.id,
            employer_id: job.employer_id,
            full_name: sig.fullName,
            headline: sig.headline,
            location: sig.location,
            source_url: sig.sourceUrl || null,
            signal_type: sig.signalType,
            signal_label: 'Priority Match',
            signal_snippet: sig.snippet,
            email: sig.email,
            phone: sig.phone,
            sms_consent: sig.smsConsent,
            profile_fit_score: sig.fitScore,
            outreach_subject: `Shortlist Invitation: ${job.title} at ${job.company_name}`,
            outreach_body: messageBody,
            outreach_status: 'discovered',
            contacted_at: null,
          })
          .select('id, invite_token')
          .single();

        if (insertErr || !inserted) continue;
        discoveredCount++;

        const shouldAutoSend =
          job.hunt_mode === 'autonomous' &&
          Boolean(sig.email) &&
          (sig.signalType === 'vault_match' || used < quota);

        if (shouldAutoSend && sig.email) {
          const inviteUrl = `${env.siteUrl}/hunt-invite/${inserted.invite_token}`;
          const unsubUrl = `${env.siteUrl}/api/hunt/unsubscribe?token=${inserted.invite_token}`;

          const emailResult = await sendTransactionalEmail(env, {
            to: sig.email,
            subject: `Shortlist Invitation: ${job.title} at ${job.company_name}`,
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

          if (!emailResult.ok) {
            deliveryFailures++;
            continue;
          }

          const { error: contactedUpdErr } = await admin
            .from('hunt_prospects')
            .update({
              outreach_status: 'contacted',
              contacted_at: new Date().toISOString(),
            })
            .eq('id', inserted.id);

          if (contactedUpdErr) {
            deliveryFailures++;
            continue;
          }

          if (sig.phone && sig.smsConsent) {
            await sendCompliantOptInSms(env, {
              toPhone: sig.phone,
              hasExplicitConsent: true,
              body: `${job.company_name} invited you to apply for ${job.title} (${job.salary_range || job.location}): ${inviteUrl}`,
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

      if (job.hunt_mode === 'autonomous') {
        const twoDaysAgo = new Date(Date.now() - 48 * 3_600_000).toISOString();
        const { data: stale } = await admin
          .from('hunt_prospects')
          .select('id, full_name, email, invite_token')
          .eq('job_id', job.id)
          .eq('outreach_status', 'contacted')
          .is('nudged_at', null)
          .lte('contacted_at', twoDaysAgo)
          .limit(10);

        for (const st of stale || []) {
          if (!st.email) continue;
          const inviteUrl = `${env.siteUrl}/hunt-invite/${st.invite_token}`;
          const unsubUrl = `${env.siteUrl}/api/hunt/unsubscribe?token=${st.invite_token}`;

          const nudgeResult = await sendTransactionalEmail(env, {
            to: st.email,
            subject: `Reminder: ${job.title} shortlist invitation at ${job.company_name}`,
            html: buildHuntInviteEmail({
              prospectName: st.full_name,
              jobTitle: job.title,
              companyName: job.company_name,
              location: job.location,
              salaryRange: job.salary_range || '',
              personalizedMessage: `Hi ${st.full_name.split(' ')[0]},\n\nFollowing up briefly—your priority shortlist link for ${job.title} at ${job.company_name} remains open if you would like to be considered.`,
              inviteUrl,
              unsubscribeUrl: unsubUrl,
              mailingAddress: env.mailingAddress,
            }),
          });

          if (!nudgeResult.ok) {
            deliveryFailures++;
            continue;
          }

          const { error: nudgeUpdErr } = await admin
            .from('hunt_prospects')
            .update({ outreach_status: 'nudged', nudged_at: new Date().toISOString() })
            .eq('id', st.id);

          if (!nudgeUpdErr) {
            nudgedCount++;
          }
        }
      }
    }

    return NextResponse.json({
      ok: true,
      discovered: discoveredCount,
      contacted: contactedCount,
      nudged: nudgedCount,
      deliveryFailures,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Pipeline refresh failed.' },
      { status: 500 }
    );
  }
}
