import { NextResponse } from 'next/server';
import { timingSafeEqual } from 'node:crypto';
import { dueSources, runImportSource } from '@/lib/importSync';
import { notifySecret } from '@/lib/notify';

export const maxDuration = 60;

/** Запас часу: один великий фід іде до ~20 с, тож новий почнемо, лише якщо лишилось більше */
const BUDGET_MS = 38_000;

function same(a: string, b: string) {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/**
 * Щоденна синхронізація фідів агенцій (міграція 0097). Vercel Cron кличе раз на добу; за виклик —
 * стільки фідів, скільки влазить у час функції, а якщо лишились ще — передаємо естафету новому виклику.
 */
async function run(req: Request) {
  const secret = notifySecret();
  const header = req.headers.get('x-notify-secret') ?? '';
  const bearer = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  const ok = (secret && header && same(header, secret))
    || (process.env.CRON_SECRET && bearer && same(bearer, process.env.CRON_SECRET));
  if (!ok) return NextResponse.json({ error: 'Not allowed' }, { status: 401 });
  if (!secret) return NextResponse.json({ error: 'NOTIFY_SECRET is not set' }, { status: 500 });

  const t0 = Date.now();
  const hop = Number(new URL(req.url).searchParams.get('hop')) || 0;
  const due = await dueSources(20);
  const done: { id: string; status: string }[] = [];
  for (const id of due) {
    if (Date.now() - t0 > BUDGET_MS) break;
    try {
      const r = await runImportSource(id, 'cron');
      done.push({ id, status: r.status });
    } catch (e) {
      done.push({ id, status: `error: ${(e as Error).message}` });
    }
  }

  // ще є черга — наступний виклик (не більше 25 поспіль за добу, щоб не зациклитись)
  const left = due.length - done.length;
  if (left > 0 && hop < 25) {
    const next = new URL(req.url);
    next.searchParams.set('hop', String(hop + 1));
    await fetch(next, { method: 'POST', headers: { 'x-notify-secret': secret }, signal: AbortSignal.timeout(3000) }).catch(() => null);
  }
  return NextResponse.json({ done, left });
}

export const GET = run;
export const POST = run;
