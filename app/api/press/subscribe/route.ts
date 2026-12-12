import { NextResponse } from 'next/server';
import { sendEmail } from '@/lib/notify';
import { pressWelcomeEmail } from '@/lib/pressReport';
import { supabaseAnon } from '@/lib/supabase/anon';

/**
 * Підписка преси на «Індекс Hogarli» (міграція 0109). Без входу: email, ім'я, видання.
 * Новій адресі одразу йде лист-привітання з посиланням на відписку — так власник адреси бачить,
 * що його підписали, і може відмовитись одним кліком. Повторна підписка мовчить.
 */
export async function POST(req: Request) {
  const b = await req.json().catch(() => ({}));
  // бот-пастка: заповнене приховане поле або форма відправлена швидше ніж за 2 секунди
  if (b.website || (typeof b.ts === 'number' && b.ts > 0 && Date.now() - b.ts < 2000)) return NextResponse.json({ ok: true });
  const email = String(b.email ?? '').trim().slice(0, 200);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return NextResponse.json({ error: 'Enter a valid email' }, { status: 400 });
  const lang = b.lang === 'es' ? 'es' : 'en';
  const { data, error } = await supabaseAnon().rpc('press_subscribe', {
    p_email: email, p_name: String(b.name ?? '').slice(0, 120), p_outlet: String(b.outlet ?? '').slice(0, 120), p_lang: lang,
  });
  if (error) return NextResponse.json({ error: 'Something went wrong' }, { status: 500 });
  if (typeof data === 'string' && data) {
    const m = pressWelcomeEmail(lang, String(b.name ?? ''), data);
    await sendEmail(email, m.subject, m.html, m.text).catch(() => null);
  }
  return NextResponse.json({ ok: true });
}
