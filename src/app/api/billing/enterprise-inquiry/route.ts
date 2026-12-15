import { NextResponse } from 'next/server';
import { createClient as createAdminClient } from '@supabase/supabase-js';
import { createClient as createServerSupabase } from '@/lib/supabase/server';
import { getRuntimeEnv } from '@/lib/env';
import { buildEnterpriseOwnerAlertEmail, sendTransactionalEmail } from '@/lib/email/resend';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      companyName?: string;
      contactName?: string;
      workEmail?: string;
      phone?: string;
      targetSlots?: string;
      notes?: string;
    };

    const companyName = (body.companyName || '').trim();
    const contactName = (body.contactName || '').trim();
    const workEmail = (body.workEmail || '').trim();
    const phone = (body.phone || '').trim();
    const targetSlots = (body.targetSlots || '16–30 Active Slots').trim();
    const notes = (body.notes || '').trim();

    if (!companyName || !contactName || !workEmail.includes('@')) {
      return NextResponse.json(
        { error: 'Please enter your company name, your name, and a valid work email.' },
        { status: 400 }
      );
    }

    let userId: string | null = null;
    try {
      const supabaseUser = await createServerSupabase();
      const { data } = await supabaseUser.auth.getUser();
      userId = data.user?.id ?? null;
    } catch {
      userId = null;
    }

    const env = await getRuntimeEnv(new URL(req.url).origin);
    const admin = createAdminClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
      auth: { persistSession: false },
    });

    const { error: dbErr } = await admin.from('enterprise_inquiries').insert({
      employer_id: userId,
      company_name: companyName,
      contact_name: contactName,
      work_email: workEmail,
      phone: phone || null,
      target_slots: targetSlots,
      notes: notes || null,
      status: 'new',
    });

    if (dbErr) {
      return NextResponse.json({ error: dbErr.message }, { status: 500 });
    }

    // Notify platform owner immediately
    await sendTransactionalEmail(env, {
      to: env.adminAlertEmail,
      replyTo: workEmail,
      subject: `[ENTERPRISE QUOTE] ${companyName} (${targetSlots}) — ${contactName}`,
      html: buildEnterpriseOwnerAlertEmail({
        companyName,
        contactName,
        workEmail,
        phone,
        targetSlots,
        notes,
      }),
    });

    return NextResponse.json({ ok: true });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unable to submit Enterprise inquiry.' },
      { status: 500 }
    );
  }
}
