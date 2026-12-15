import { createBrowserClient } from '@supabase/ssr';

export function createClient() {
  const rawUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim();
  const rawKey = (
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    ''
  ).trim();

  // Prevent build-time prerender crash on client pages (e.g. /login) when CI runs without env vars
  const supabaseUrl = rawUrl || 'https://placeholder.supabase.co';
  const supabaseKey = rawKey || 'placeholder-publishable-key';

  return createBrowserClient(supabaseUrl, supabaseKey);
}
