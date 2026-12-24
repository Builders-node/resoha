import { NextResponse } from 'next/server';
import { supabaseAnon } from '@/lib/supabase/anon';

/**
 * Відписка від маркетингових листів (міграція 0129). Токен — у ?t= (один клік з поштового клієнта, RFC 8058)
 * або в тілі запиту зі сторінки /unsubscribe.
 */
export async function POST(req: Request) {
  const fromQuery = new URL(req.url).searchParams.get('t');
  const b = fromQuery ? {} : await req.json().catch(() => ({}));
  const token = String(fromQuery ?? (b as { token?: unknown }).token ?? '').slice(0, 100);
  if (!token) return NextResponse.json({ error: 'Missing token' }, { status: 400 });
  const { data, error } = await supabaseAnon().rpc('marketing_unsubscribe', { p_token: token });
  if (error) return NextResponse.json({ error: 'Something went wrong' }, { status: 500 });
  return data ? NextResponse.json({ ok: true }) : NextResponse.json({ error: 'Not found' }, { status: 404 });
}
