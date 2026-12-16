import { NextResponse } from 'next/server';
import { getSessionAdminContext } from '@/lib/security/admin';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    const ctx = await getSessionAdminContext(new URL(req.url).origin);
    if (!ctx.isAuthenticated) {
      return NextResponse.json({
        authenticated: false,
        isAdmin: false,
        role: null,
        email: '',
      });
    }

    return NextResponse.json({
      authenticated: true,
      isAdmin: ctx.isAdmin,
      role: ctx.role,
      email: ctx.email,
      v3SchemaReady: ctx.v3SchemaReady,
    });
  } catch {
    return NextResponse.json({
      authenticated: false,
      isAdmin: false,
      role: null,
      email: '',
    });
  }
}
