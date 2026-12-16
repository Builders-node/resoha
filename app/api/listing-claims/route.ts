import { NextResponse } from 'next/server';
import { kickNotifications } from '@/lib/notify';
import { currentUser } from '@/lib/session';
import { clip, withinLimit } from '@/lib/guard';
import { getLang } from '@/lib/i18n/server';
import { claimAccept, claimInfo, claimStart, claimSuggest, claimVerify } from '@/lib/listingClaims';

/**
 * Риелтор забирает импортированные объявления (миграция 0116).
 * GET ?agency=<id> — кому можно забрать (email маскированы); GET ?suggest=1 — объявления с почтой или
 * телефоном вошедшего человека (миграция 0117); POST — код, проверка кода, ссылка из письма.
 */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  if (q.get('suggest')) {
    if (!(await currentUser())) return NextResponse.json({ suggestions: [] });
    return NextResponse.json({ suggestions: await claimSuggest() });
  }
  const agency = q.get('agency') ?? '';
  if (!/^[0-9a-f-]{36}$/i.test(agency)) return NextResponse.json({ info: null });
  return NextResponse.json({ info: await claimInfo(agency) });
}

type Body =
  | { action: 'start'; agencyId?: string; ref?: string }
  | { action: 'verify'; id?: string; code?: string }
  | { action: 'accept'; token?: string };

export async function POST(req: Request) {
  if (!(await withinLimit(req, 'listing-claim', 30, 3600))) {
    return NextResponse.json({ error: 'Too many attempts. Please try again in an hour.' }, { status: 429 });
  }
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: 'Sign in to claim the listings', signIn: true }, { status: 401 });
  const b = (await req.json().catch(() => ({}))) as Body;

  if (b.action === 'start') {
    const res = await claimStart(clip(b.agencyId, 40), clip(b.ref, 40), await getLang());
    if ('error' in res) return NextResponse.json({ error: res.error }, { status: 400 });
    if (!('done' in res)) kickNotifications();
    return NextResponse.json(res);
  }
  if (b.action === 'verify') {
    const res = await claimVerify(clip(b.id, 40), clip(b.code, 12).replace(/\s/g, ''));
    if ('error' in res) return NextResponse.json(res, { status: 400 });
    return NextResponse.json(res);
  }
  if (b.action === 'accept') {
    const res = await claimAccept(clip(b.token, 100));
    if ('error' in res) return NextResponse.json(res, { status: 400 });
    return NextResponse.json(res);
  }
  return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
}
