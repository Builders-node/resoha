import { NextResponse } from 'next/server';
import { timingSafeEqual } from 'node:crypto';
import { notifySecret } from '@/lib/notify';
import { liveRanking, monthSnapshotsOfYear, RANK_KINDS, toSnapRows, yearRows, type RankRow, type Volume } from '@/lib/rankings';
import { supabaseAnon } from '@/lib/supabase/anon';

export const maxDuration = 60;

function same(a: string, b: string) {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/**
 * Заморожує рейтинги за минулий місяць у ranking_snapshots (міграція 0085): агенти, агенції, забудовники —
 * з балами, показниками й обсягами (перегляди, контакти, заявки, угоди). 1 січня ще й підсумок року.
 * Vercel Cron кличе 1-го числа; повторний виклик перезаписує той самий місяць.
 * ?month=2026-11 — заморозити конкретний місяць (заявки й обсяги — за нього, якість і відгуки — як зараз).
 */
async function run(req: Request) {
  const secret = notifySecret();
  const header = req.headers.get('x-notify-secret') ?? '';
  const bearer = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  const ok = (secret && header && same(header, secret))
    || (process.env.CRON_SECRET && bearer && same(bearer, process.env.CRON_SECRET));
  if (!ok) return NextResponse.json({ error: 'Not allowed' }, { status: 401 });
  if (!secret) return NextResponse.json({ error: 'NOTIFY_SECRET is not set' }, { status: 500 });

  // «зараз» — перше число місяця після потрібного: rankingPeriod() візьме саме його
  const m = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(new URL(req.url).searchParams.get('month') ?? '');
  const now = m ? new Date(Date.UTC(Number(m[1]), Number(m[2]), 1)) : new Date();

  const client = supabaseAnon();
  const saved: Record<string, number> = {};
  let month = '';
  for (const kind of RANK_KINDS) {
    const { period, rows } = await liveRanking(kind, now);
    month = period.month.slice(0, 10);
    const { data: vol } = await client.rpc('ranking_volume_stats', { p_secret: secret, p_from: period.from, p_to: period.to });
    const byId = new Map(((vol ?? []) as Record<string, unknown>[])
      .filter((v) => v.kind === kind)
      .map((v) => [String(v.entity_id), {
        views: Number(v.views) || 0, contacts: Number(v.contacts) || 0, leads: Number(v.leads) || 0, deals: Number(v.deals) || 0,
      } satisfies Volume]));
    const withVol: RankRow[] = rows.map((r) => ({ ...r, volume: byId.get(r.id) ?? { views: 0, contacts: 0, leads: 0, deals: 0 } }));
    const { data, error } = await client.rpc('ranking_save', {
      p_secret: secret, p_kind: kind, p_period_type: 'month', p_period: month, p_rows: toSnapRows(withVol),
    });
    if (error) return NextResponse.json({ error: error.message, kind }, { status: 500 });
    saved[kind] = Number(data) || 0;

    // заморозили грудень — підбиваємо рік з усіх його місяців
    if (month.endsWith('-12-01')) {
      const year = Number(month.slice(0, 4));
      const months = await monthSnapshotsOfYear(kind, year);
      const { error: yErr } = await client.rpc('ranking_save', {
        p_secret: secret, p_kind: kind, p_period_type: 'year', p_period: `${year}-01-01`, p_rows: toSnapRows(yearRows(months)),
      });
      if (yErr) return NextResponse.json({ error: yErr.message, kind, year }, { status: 500 });
      saved[`${kind}_year`] = year;
    }
  }
  return NextResponse.json({ month, saved });
}

export const GET = run;
export const POST = run;
