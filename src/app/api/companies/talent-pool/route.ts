import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { getRuntimeEnv } from '@/lib/env';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      companyId?: string;
      employerId?: string;
      fullName?: string;
      email?: string;
      phone?: string;
      smsConsent?: boolean;
      targetRole?: string;
      resumeSummary?: string;
      linkedinUrl?: string;
    };

    const fullName = (body.fullName || '').trim();
    const email = (body.email || '').trim().toLowerCase();
    if (!fullName || !email.includes('@')) {
      return NextResponse.json({ error: 'Name and valid email are required.' }, { status: 400 });
    }

    const env = await getRuntimeEnv(new URL(req.url).origin);
    const admin = createClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
      auth: { persistSession: false },
    });

    const { error } = await admin.from('talent_pool_leads').insert({
      company_id: body.companyId || null,
      employer_id: body.employerId || null,
      full_name: fullName,
      email,
      phone: (body.phone || '').trim() || null,
      sms_consent: Boolean(body.smsConsent),
      target_role: (body.targetRole || '').trim() || null,
      resume_summary: (body.resumeSummary || '').trim() || null,
      linkedin_url: (body.linkedinUrl || '').trim() || null,
    });

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to join talent network.' },
      { status: 500 }
    );
  }
}
