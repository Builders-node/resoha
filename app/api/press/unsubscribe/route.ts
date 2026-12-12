import { NextResponse } from 'next/server';
import { supabaseAnon } from '@/lib/supabase/anon';

/** Відписка преси за токеном із листа (кнопкою на /unsubscribe?what=press, не самим переходом) */
export async function POST(req: Request) {
  const { token } = await req.json().catch(() => ({}));
  if (typeof token !== 'string' || token.length < 20) return NextResponse.json({ error: 'Bad link' }, { status: 400 });
  const { data, error } = await supabaseAnon().rpc('press_unsubscribe', { p_token: token });
  if (error || !data) return NextResponse.json({ error: 'Bad link' }, { status: 400 });
  return NextResponse.json({ ok: true });
}
