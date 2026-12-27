import { NextResponse } from 'next/server';
import { supabaseServer } from '@/lib/supabase/server';
import { UNSUB_KEYS } from '@/lib/notifyCategories';

/** Відписка за токеном із листа — без входу. Токен випадковий і знає його лише адресат. */
export async function POST(req: Request) {
  const { token, what } = await req.json().catch(() => ({}));
  if (typeof token !== 'string' || token.length < 20) return NextResponse.json({ error: 'Bad link' }, { status: 400 });
  const { data, error } = await (await supabaseServer()).rpc('notify_unsubscribe', {
    p_token: token, p_what: typeof what === 'string' && UNSUB_KEYS.has(what) ? what : 'alerts',
  });
  if (error || !data) return NextResponse.json({ error: 'Bad link' }, { status: 400 });
  return NextResponse.json({ ok: true });
}
