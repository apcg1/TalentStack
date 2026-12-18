import { getRuntimeEnv } from '@/lib/env';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const env = await getRuntimeEnv(new URL(req.url).origin);
  if (!env.indexNowApiKey) {
    return new Response('INDEXNOW_API_KEY not configured', {
      status: 404,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }

  return new Response(env.indexNowApiKey, {
    status: 200,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  });
}
