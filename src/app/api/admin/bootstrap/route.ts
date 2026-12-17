import { NextResponse } from 'next/server';
import { createClient as createAdminClient } from '@supabase/supabase-js';
import { getRuntimeEnv } from '@/lib/env';
import { timingSafeEqualStrings } from '@/lib/security/tokens';
import { recordAdminAudit } from '@/lib/security/admin';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const origin = new URL(req.url).origin;
    const env = await getRuntimeEnv(origin);

    if (!env.syncSecret || env.syncSecret.length < 8) {
      return NextResponse.json(
        { error: 'SYNC_SECRET is not configured in Cloudflare Variables and Secrets.' },
        { status: 503 }
      );
    }

    if (!env.supabaseUrl || !env.supabaseServiceRoleKey) {
      return NextResponse.json(
        { error: 'Supabase service credentials are missing in Cloudflare.' },
        { status: 503 }
      );
    }

    const body = (await req.json()) as {
      masterKey?: string;
      email?: string;
      password?: string;
      fullName?: string;
    };

    const providedKey = (body.masterKey || '').trim();
    if (!timingSafeEqualStrings(env.syncSecret, providedKey)) {
      return NextResponse.json(
        { error: 'Invalid Master Key (SYNC_SECRET). Verify your Cloudflare secret.' },
        { status: 403 }
      );
    }

    const email = (body.email || '').trim().toLowerCase();
    const password = body.password || '';
    const fullName = (body.fullName || 'Platform Owner').trim();

    if (email !== env.ownerEmail) {
      return NextResponse.json(
        { error: `Sole-Owner Lock: Admin access is reserved exclusively for ${env.ownerEmail}.` },
        { status: 403 }
      );
    }

    if (!email.includes('@') || password.length < 8) {
      return NextResponse.json(
        { error: 'Provide a valid email address and a password of at least 8 characters.' },
        { status: 400 }
      );
    }

    const adminDb = createAdminClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
      auth: { persistSession: false },
    });

    // Check if an Auth user already exists for this email
    const { data: listData, error: listErr } = await adminDb.auth.admin.listUsers({
      page: 1,
      perPage: 200,
    });
    if (listErr) {
      return NextResponse.json({ error: listErr.message }, { status: 500 });
    }

    const existingUser = (listData?.users || []).find(
      (u) => (u.email || '').toLowerCase() === email
    );

    let targetUserId: string;

    if (existingUser) {
      const { error: updAuthErr } = await adminDb.auth.admin.updateUserById(existingUser.id, {
        password,
        email_confirm: true,
        user_metadata: {
          ...(existingUser.user_metadata || {}),
          full_name: fullName,
          role: 'admin',
        },
      });
      if (updAuthErr) {
        return NextResponse.json({ error: updAuthErr.message }, { status: 500 });
      }
      targetUserId = existingUser.id;
    } else {
      const { data: created, error: createErr } = await adminDb.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: {
          full_name: fullName,
          role: 'admin',
        },
      });
      if (createErr || !created.user) {
        return NextResponse.json(
          { error: createErr?.message || 'Failed to create admin user.' },
          { status: 500 }
        );
      }
      targetUserId = created.user.id;
    }

    const oneYearOut = new Date(Date.now() + 365 * 86_400_000).toISOString();

    // Try v3 upsert with is_admin; fallback gracefully if migration_v3_admin_ai.sql hasn't run yet
    const { error: profV3Err } = await adminDb.from('profiles').upsert(
      {
        id: targetUserId,
        role: 'admin',
        is_admin: true,
        full_name: fullName,
        subscription_tier: 'enterprise',
        subscription_status: 'active',
        active_job_slots: 99,
        monthly_hunt_quota: 2500,
        current_period_end: oneYearOut,
      },
      { onConflict: 'id' }
    );

    if (profV3Err) {
      await adminDb.from('profiles').upsert(
        {
          id: targetUserId,
          role: 'admin',
          subscription_tier: 'enterprise',
          subscription_status: 'active',
          active_job_slots: 99,
          monthly_hunt_quota: 2500,
          current_period_end: oneYearOut,
        },
        { onConflict: 'id' }
      );
    }

    await recordAdminAudit(adminDb, {
      adminId: targetUserId,
      adminEmail: email,
      action: 'admin_bootstrap',
      targetInfo: email,
      metadata: { existed: Boolean(existingUser) },
    });

    return NextResponse.json({
      ok: true,
      userId: targetUserId,
      email,
      existed: Boolean(existingUser),
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Admin bootstrap failed.' },
      { status: 500 }
    );
  }
}
