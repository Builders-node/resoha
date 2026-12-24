import { NextResponse } from 'next/server';
import { readFirstTouch } from '@/lib/firstTouch';
import { buyerGuideEmail, guidePdfUrl, MARKETING_FROM, nextAt, unsubscribeHeaders } from '@/lib/marketing';
import { notifySecret, sendEmail } from '@/lib/notify';
import { supabaseAnon } from '@/lib/supabase/anon';

/** Лід-магніти, які вміє видавати форма. Поки один: «Roatán Buyer’s Guide 2027». */
const MAGNETS = new Set(['roatan-buyers-guide']);

/**
 * Форма лід-магніту (LeadMagnetForm, міграція 0129). Без входу: email, мова, район, звідки прийшов (UTM і hg_ft).
 * Новій адресі одразу йде лист 1 з гайдом (його людина сама попросила), далі ланцюжок A шле крон.
 * Відповідь завжди однакова — за нею не видно, чи адреса вже була в базі; посилання на PDF віддаємо одразу.
 */
export async function POST(req: Request) {
  const b = await req.json().catch(() => ({}));
  const lang = b.lang === 'es' ? 'es' : 'en';
  const done = NextResponse.json({ ok: true, pdf: guidePdfUrl(lang) });
  // бот-пастка: заповнене приховане поле або форма відправлена швидше ніж за 2 секунди
  if (b.website || (typeof b.ts === 'number' && b.ts > 0 && Date.now() - b.ts < 2000)) return done;
  const email = String(b.email ?? '').trim().slice(0, 200);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return NextResponse.json({ error: 'Enter a valid email' }, { status: 400 });
  const magnet = MAGNETS.has(String(b.magnet)) ? String(b.magnet) : 'roatan-buyers-guide';
  const ft = readFirstTouch(req.headers.get('cookie'));
  const utm = (b.utm && typeof b.utm === 'object') ? b.utm as Record<string, unknown> : {};
  const source = {
    page: String(b.page ?? '').slice(0, 200),
    ...Object.fromEntries(['source', 'medium', 'campaign', 'content'].map((k) => [k, String(utm[k] ?? '').slice(0, 80)]).filter(([, v]) => v)),
    ...(ft ? { first_touch: ft } : {}),
  };

  const client = supabaseAnon();
  const { data, error } = await client.rpc('marketing_subscribe', {
    p_email: email, p_lang: lang, p_magnet: magnet, p_area: String(b.area ?? '').slice(0, 80), p_source: source,
  });
  if (error) return NextResponse.json({ error: 'Something went wrong' }, { status: 500 });
  const row = Array.isArray(data) ? data[0] as { id: number; token: string } | undefined : undefined;
  if (row?.token) {
    const m = buyerGuideEmail(lang, row.token);
    const err = await sendEmail(email, m.subject, m.html, m.text, undefined, { from: MARKETING_FROM(), headers: unsubscribeHeaders(row.token) })
      .catch((e) => String(e));
    const secret = notifySecret();
    if (secret) {
      await client.rpc('marketing_mark', {
        p_secret: secret, p_id: row.id, p_step: 1, p_next_at: nextAt('buyer_roatan', 1)?.toISOString() ?? null,
        p_finished: false, p_sent: !err, p_error: err ?? '',
      });
    }
  }
  return done;
}
