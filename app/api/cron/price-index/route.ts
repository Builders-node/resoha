import { NextResponse } from 'next/server';
import { timingSafeEqual } from 'node:crypto';
import { priceHistoryListings } from '@/lib/db';
import { notifySecret, sendEmail } from '@/lib/notify';
import { buildPriceIndex, lastClosedMonth, parseIndexMonth } from '@/lib/priceIndex';
import { rowsBefore } from '@/lib/priceIndexHistory';
import { pressEditionEmail } from '@/lib/pressReport';
import { supabaseAnon } from '@/lib/supabase/anon';

export const maxDuration = 60;

function same(a: string, b: string) {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/**
 * Roatán Property Report: 1-го числа заморожує «Індекс Hogarli» за минулий місяць у price_index_snapshots
 * (міграція 0109) і розсилає випуск пресі. Повторний виклик перезаписує знімок, але лист тій самій людині
 * вдруге не йде (press_subscribers.last_sent). ?month=2026-11 — заморозити конкретний місяць (ціни на його кінець з історії цін);
 * &send=0 — лише знімок, без листів.
 */
async function run(req: Request) {
  const secret = notifySecret();
  const header = req.headers.get('x-notify-secret') ?? '';
  const bearer = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  const ok = (secret && header && same(header, secret))
    || (process.env.CRON_SECRET && bearer && same(bearer, process.env.CRON_SECRET));
  if (!ok) return NextResponse.json({ error: 'Not allowed' }, { status: 401 });
  if (!secret) return NextResponse.json({ error: 'NOTIFY_SECRET is not set' }, { status: 500 });

  const params = new URL(req.url).searchParams;
  const month = parseIndexMonth(params.get('month') ?? '') ?? lastClosedMonth();
  // ціни на кінець місяця з історії (listing_prices) — ті самі цифри, що й у ряду на сторінці, зі зміною за місяць
  const start = new Date(`${month}T00:00:00.000Z`);
  const end = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 1)).toISOString();
  const ix = { ...buildPriceIndex(rowsBefore(await priceHistoryListings(), end), start), month: start.toISOString(), kind: 'final' as const };
  if (!ix.total) return NextResponse.json({ month, saved: false, reason: 'no listings' });

  const client = supabaseAnon();
  const { error } = await client.rpc('price_index_save', { p_secret: secret, p_month: month, p_data: ix });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (params.get('send') === '0') return NextResponse.json({ month, saved: true, sent: 0 });

  const { data: people, error: rErr } = await client.rpc('press_recipients', { p_secret: secret, p_month: month });
  if (rErr) return NextResponse.json({ month, saved: true, error: rErr.message }, { status: 500 });
  let sent = 0;
  const failed: string[] = [];
  for (const p of (people ?? []) as { id: number; email: string; name: string; lang: string; token: string }[]) {
    const m = pressEditionEmail(ix, p.lang === 'es' ? 'es' : 'en', p.name, p.token);
    const err = await sendEmail(p.email, m.subject, m.html, m.text);
    if (err) { failed.push(err); continue; }
    await client.rpc('press_mark_sent', { p_secret: secret, p_id: p.id, p_month: month });
    sent++;
  }
  return NextResponse.json({ month, saved: true, sent, failed: failed.slice(0, 5) });
}

export const GET = run;
export const POST = run;
