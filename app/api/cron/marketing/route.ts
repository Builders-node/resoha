import { NextResponse } from 'next/server';
import { timingSafeEqual } from 'node:crypto';
import { liveIndex } from '@/lib/buyersGuidePdf';
import {
  LAST_STEP, MARKETING_FROM, marketingEmail, marketingLive, nextAt, quietDay, unsubscribeHeaders, type DueContact,
} from '@/lib/marketing';
import { notifySecret, sendEmail } from '@/lib/notify';
import type { PriceIndex } from '@/lib/priceIndex';
import { supabaseAnon } from '@/lib/supabase/anon';

export const maxDuration = 60;

function same(a: string, b: string) {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/**
 * Маркетингові ланцюжки (міграція 0129), раз на день.
 * 1) Нових ріелторів (створених після MARKETING_START, без неї — за 2 останні дні; не старших за 3 дні) додає в онбординг D.
 * 2) Кожному, кому настав час, шле наступний лист або пропускає крок, який людина вже зробила.
 * Поки MARKETING_EMAILS не дорівнює «on», нічого не шле й нічого не змінює — лише рахує (сухий прогін).
 * ?dry=1 — сухий прогін і при ввімкнених листах. У тихі дні (24, 25, 31 грудня, 1 січня) — пауза.
 */
async function run(req: Request) {
  const secret = notifySecret();
  const header = req.headers.get('x-notify-secret') ?? '';
  const bearer = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  const ok = (secret && header && same(header, secret))
    || (process.env.CRON_SECRET && bearer && same(bearer, process.env.CRON_SECRET));
  if (!ok) return NextResponse.json({ error: 'Not allowed' }, { status: 401 });
  if (!secret) return NextResponse.json({ error: 'NOTIFY_SECRET is not set' }, { status: 500 });

  const live = marketingLive() && new URL(req.url).searchParams.get('dry') !== '1';
  if (live && quietDay()) return NextResponse.json({ live, paused: 'quiet day' });

  const client = supabaseAnon();
  let enrolled = 0;
  if (live) {
    const since = process.env.MARKETING_START && !Number.isNaN(Date.parse(process.env.MARKETING_START))
      ? new Date(process.env.MARKETING_START) : new Date(Date.now() - 2 * 86_400_000);
    const { data, error } = await client.rpc('marketing_enroll_agents', { p_secret: secret, p_since: since.toISOString() });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    enrolled = Number(data ?? 0);
  }

  const { data: due, error } = await client.rpc('marketing_due', { p_secret: secret, p_limit: 300 });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const list = (due ?? []) as DueContact[];

  let ix: PriceIndex | null | undefined;
  let sent = 0, skipped = 0;
  const would: Record<string, number> = {};
  const failed: string[] = [];
  for (const c of list) {
    const step = c.step + 1;
    if (step > LAST_STEP[c.sequence]) continue;
    if (c.sequence === 'buyer_roatan' && step === 2 && ix === undefined) ix = await liveIndex();
    const m = marketingEmail(c, step, ix ?? null);
    const key = `${c.sequence}:${step}${m ? '' : ':skip'}`;
    would[key] = (would[key] ?? 0) + 1;
    if (!live) continue;
    let err: string | null = null;
    if (m) {
      err = await sendEmail(c.email, m.subject, m.html, m.text, undefined, { from: MARKETING_FROM(), headers: unsubscribeHeaders(c.token) })
        .catch((e) => String(e));
    }
    const next = nextAt(c.sequence, step);
    await client.rpc('marketing_mark', {
      p_secret: secret, p_id: c.id, p_step: step, p_next_at: next?.toISOString() ?? null,
      p_finished: !next, p_sent: Boolean(m) && !err, p_error: err ?? '',
    });
    if (err) failed.push(err);
    else if (m) sent++;
    else skipped++;
  }
  return NextResponse.json({ live, enrolled, due: list.length, sent, skipped, steps: would, failed: failed.slice(0, 5) });
}

export const GET = run;
export const POST = run;
