import { NextResponse } from 'next/server';
import type { EmailOtpType } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

function sanitizeRelativeNext(raw: string | null): string {
  if (!raw) return '/';
  const trimmed = raw.trim();
  if (trimmed.startsWith('/') && !trimmed.startsWith('//') && !trimmed.includes('\\')) {
    return trimmed;
  }
  return '/';
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get('code');
  const tokenHash = url.searchParams.get('token_hash');
  const otpType = url.searchParams.get('type') as EmailOtpType | null;
  const rawNext = url.searchParams.get('next');

  const safeNext =
    otpType === 'recovery' ? '/auth/reset-password' : sanitizeRelativeNext(rawNext);

  const supabase = await createClient();

  if (tokenHash && otpType) {
    const { error } = await supabase.auth.verifyOtp({
      type: otpType,
      token_hash: tokenHash,
    });
    if (!error) {
      return NextResponse.redirect(new URL(safeNext, url.origin));
    }
    return NextResponse.redirect(
      new URL('/auth/reset-password?error=expired_link', url.origin)
    );
  }

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      return NextResponse.redirect(new URL(safeNext, url.origin));
    }
    if (safeNext.startsWith('/auth/reset-password')) {
      return NextResponse.redirect(
        new URL('/auth/reset-password?error=expired_link', url.origin)
      );
    }
  }

  return NextResponse.redirect(new URL('/login', url.origin));
}
