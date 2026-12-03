import { NextResponse } from 'next/server';
import { developmentFeedback, voteDevelopment } from '@/lib/db';
import { visitorOf } from '@/lib/track';

type Ctx = { params: Promise<{ id: string }> };

/** «Інформація про ціни правильна?» — голос покупця під таблицею цін ЖК (0087). Один на день від відвідувача. */
export async function POST(req: Request, { params }: Ctx) {
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  if (!/^[0-9a-f-]{36}$/i.test(id) || typeof body.ok !== 'boolean') return NextResponse.json({ ok: false }, { status: 400 });
  await voteDevelopment(id, body.ok, visitorOf(req.headers)).catch(() => {});
  return NextResponse.json({ ok: true });
}

/** Зведення за 90 днів — для власника ЖК (RLS пускає лише його й адміна) */
export async function GET(_req: Request, { params }: Ctx) {
  return NextResponse.json(await developmentFeedback((await params).id));
}
