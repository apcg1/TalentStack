import { createClient as createAdminClient, type SupabaseClient } from '@supabase/supabase-js';
import { createClient as createServerSupabase } from '@/lib/supabase/server';
import { getRuntimeEnv, type RuntimeEnv } from '@/lib/env';

export interface AdminSessionContext {
  isAuthenticated: boolean;
  isAdmin: boolean;
  userId: string | null;
  email: string;
  role: 'admin' | 'employer' | 'candidate' | null;
  v3SchemaReady: boolean;
  env: RuntimeEnv;
  adminDb: SupabaseClient | null;
}

export async function getSessionAdminContext(reqOrigin?: string): Promise<AdminSessionContext> {
  const env = await getRuntimeEnv(reqOrigin);
  const adminDb =
    env.supabaseUrl && env.supabaseServiceRoleKey
      ? createAdminClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
          auth: { persistSession: false },
        })
      : null;

  let userId: string | null = null;
  let email = '';
  let emailConfirmed = false;

  try {
    const supabaseUser = await createServerSupabase();
    const {
      data: { user },
    } = await supabaseUser.auth.getUser();

    if (user) {
      userId = user.id;
      email = (user.email || '').trim().toLowerCase();
      emailConfirmed = Boolean(user.email_confirmed_at);
    }
  } catch {
    userId = null;
  }

  if (!userId || !adminDb) {
    return {
      isAuthenticated: Boolean(userId),
      isAdmin: false,
      userId,
      email,
      role: null,
      v3SchemaReady: false,
      env,
      adminDb,
    };
  }

  let dbRole = 'candidate';
  let dbIsAdmin = false;
  let v3SchemaReady = true;

  const { data: fullProf, error: fullErr } = await adminDb
    .from('profiles')
    .select('role, is_admin')
    .eq('id', userId)
    .maybeSingle();

  if (fullErr) {
    v3SchemaReady = false;
    const { data: fallbackProf } = await adminDb
      .from('profiles')
      .select('role')
      .eq('id', userId)
      .maybeSingle();
    dbRole = fallbackProf?.role || 'candidate';
    dbIsAdmin = dbRole === 'admin';
  } else if (fullProf) {
    dbRole = fullProf.role || 'candidate';
    dbIsAdmin = Boolean(fullProf.is_admin) || dbRole === 'admin';
  }

  const matchesVerifiedAllowlist =
    emailConfirmed && email.length > 0 && env.adminEmails.includes(email);

  const isAdmin = dbIsAdmin || matchesVerifiedAllowlist;

  if (isAdmin && !dbIsAdmin && v3SchemaReady) {
    await adminDb
      .from('profiles')
      .upsert(
        {
          id: userId,
          role: dbRole === 'employer' ? 'employer' : 'admin',
          is_admin: true,
        },
        { onConflict: 'id' }
      );
  }

  const resolvedRole: 'admin' | 'employer' | 'candidate' = isAdmin
    ? 'admin'
    : dbRole === 'employer'
      ? 'employer'
      : 'candidate';

  return {
    isAuthenticated: true,
    isAdmin,
    userId,
    email,
    role: resolvedRole,
    v3SchemaReady,
    env,
    adminDb,
  };
}

export async function recordAdminAudit(
  adminDb: SupabaseClient | null,
  params: {
    adminId: string | null;
    adminEmail: string;
    action: string;
    targetInfo?: string;
    metadata?: Record<string, unknown>;
  }
): Promise<void> {
  if (!adminDb) return;
  try {
    await adminDb.from('admin_audit_logs').insert({
      admin_id: params.adminId,
      admin_email: params.adminEmail || null,
      action: params.action,
      target_info: params.targetInfo || null,
      metadata: params.metadata || {},
    });
  } catch {
    // Non-blocking if v3 audit table has not been migrated yet
  }
}
