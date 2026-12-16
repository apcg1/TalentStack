import { NextResponse } from 'next/server';
import { createClient as createAdminClient } from '@supabase/supabase-js';
import { createClient as createServerSupabase } from '@/lib/supabase/server';
import { getRuntimeEnv } from '@/lib/env';
import { sendTransactionalEmail } from '@/lib/email/resend';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const supabaseUser = await createServerSupabase();
    const {
      data: { user },
    } = await supabaseUser.auth.getUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const body = (await req.json()) as {
      applicationId: string;
      templateType: 'interview' | 'rejection' | 'custom';
      subject: string;
      message: string;
    };

    const env = await getRuntimeEnv(new URL(req.url).origin);
    const admin = createAdminClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
      auth: { persistSession: false },
    });

    const { data: app } = await admin
      .from('applications')
      .select('id, candidate_email, candidate_name, jobs!inner(employer_id, title, company_name)')
      .eq('id', body.applicationId)
      .maybeSingle();

    const jobRec = app ? (Array.isArray(app.jobs) ? app.jobs[0] : app.jobs) : null;
    if (!app || !jobRec || jobRec.employer_id !== user.id || !app.candidate_email) {
      return NextResponse.json({ error: 'Candidate email unavailable.' }, { status: 404 });
    }

    const res = await sendTransactionalEmail(env, {
      to: app.candidate_email,
      replyTo: user.email || undefined,
      subject: body.subject,
      html: `<div style="font-family:system-ui,sans-serif;line-height:1.6;color:#0f172a;max-width:580px;margin:0 auto;padding:20px;">
        <p style="white-space:pre-line;">${body.message}</p>
        <hr style="border:none;border-top:1px solid #e2e8f0;margin:20px 0;"/>
        <p style="font-size:12px;color:#64748b;">Sent via TalentStack on behalf of ${jobRec.company_name}</p>
      </div>`,
    });

    if (!res.ok) {
      return NextResponse.json(
        { ok: false, error: res.error || 'Failed to deliver candidate email.' },
        { status: 502 }
      );
    }

    if (body.templateType === 'interview') {
      await admin
        .from('applications')
        .update({ pipeline_stage: 'interviewing' })
        .eq('id', app.id);
    } else if (body.templateType === 'rejection') {
      await admin
        .from('applications')
        .update({ pipeline_stage: 'archived' })
        .eq('id', app.id);
    }

    return NextResponse.json({ ok: true });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unable to send candidate email.' },
      { status: 500 }
    );
  }
}
