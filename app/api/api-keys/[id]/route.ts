import { NextResponse } from 'next/server';
import { renameApiKey, revokeApiKey } from '@/lib/apiKeys';
import { currentUser } from '@/lib/session';

type Ctx = { params: Promise<{ id: string }> };

/** Перейменувати ключ */
export async function PATCH(req: Request, { params }: Ctx) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: 'Sign in first' }, { status: 401 });
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  if (typeof body.name !== 'string') return NextResponse.json({ error: 'Nothing to save' }, { status: 400 });
  if (!await renameApiKey(id, body.name.trim().slice(0, 80))) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  return NextResponse.json({ ok: true });
}

/** Відкликати ключ назавжди. Оголошення, створені ним, лишаються. */
export async function DELETE(_req: Request, { params }: Ctx) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: 'Sign in first' }, { status: 401 });
  const { id } = await params;
  if (!await revokeApiKey(id)) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  return NextResponse.json({ ok: true });
}
