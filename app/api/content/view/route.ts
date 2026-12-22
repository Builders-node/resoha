import { NextResponse } from 'next/server';
import { trackContentViewAfterResponse } from '@/lib/track';

/** Перегляд статті чи гайда — з браузера (ContentViewBeacon). Повтори й ботів відсіює база й lib/track. */
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const kind = body.kind === 'guide' ? 'guide' : body.kind === 'post' ? 'post' : null;
  const slug = typeof body.slug === 'string' ? body.slug : '';
  if (!kind || !/^[a-z0-9-]{1,120}$/.test(slug)) return NextResponse.json({ ok: false }, { status: 400 });
  await trackContentViewAfterResponse(kind, slug, req.headers);
  return NextResponse.json({ ok: true });
}
