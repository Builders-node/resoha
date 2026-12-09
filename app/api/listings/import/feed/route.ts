import { NextResponse } from 'next/server';
import { FEED_MAX_BYTES as MAX_BYTES, fetchPublic, safeTarget } from '@/lib/safeFetch';
import { currentUser } from '@/lib/session';

export const maxDuration = 60;

/**
 * XML-фід агенції (Kyero v3) за посиланням. Браузер напряму його не прочитає (CORS),
 * тож сервер тягне файл і віддає потоком; розбирає його вже браузер.
 */
export async function GET(req: Request) {
  const user = await currentUser();
  if (!user || user.role !== 'agent') return NextResponse.json({ error: 'Agent sign-in required' }, { status: 401 });

  if (!await safeTarget(new URL(req.url).searchParams.get('url') ?? '')) {
    return NextResponse.json({ error: 'Enter a public http(s) link to the feed' }, { status: 400 });
  }
  const res = await fetchPublic(new URL(req.url).searchParams.get('url') ?? '');
  if (!res) return NextResponse.json({ error: 'Could not download the feed' }, { status: 502 });
  if (!res.ok || !res.body) return NextResponse.json({ error: `The feed answered ${res.status}` }, { status: 502 });
  if (Number(res.headers.get('content-length')) > MAX_BYTES) return NextResponse.json({ error: 'The feed is over 30 MB' }, { status: 413 });

  // віддаємо потоком з обмеженням розміру: великий фід не впирається в ліміт тіла відповіді
  let seen = 0;
  const capped = res.body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, ctl) {
      seen += chunk.byteLength;
      if (seen > MAX_BYTES) ctl.error(new Error('Feed too large'));
      else ctl.enqueue(chunk);
    },
  }));
  return new Response(capped, { headers: { 'Content-Type': 'text/xml; charset=utf-8', 'Cache-Control': 'no-store' } });
}
