import { NextResponse } from 'next/server';
import { canSeeSource } from '@/lib/importSources';
import { runImportSource } from '@/lib/importSync';
import { kickNotifications } from '@/lib/notify';
import { currentUser } from '@/lib/session';

export const maxDuration = 60;

/** «Sync now»: запуск одного фіда зараз. Не частіше ніж раз на 2 хвилини — фід чужий сервер. */
const recent = new Map<string, number>();

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: 'Sign in first' }, { status: 401 });
  const { id } = await params;
  const src = await canSeeSource(id);
  if (!src) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  const last = recent.get(id) ?? 0;
  if (Date.now() - last < 120_000) return NextResponse.json({ error: 'This feed was synced a moment ago — try again in a couple of minutes' }, { status: 429 });
  recent.set(id, Date.now());
  try {
    const result = await runImportSource(id, user.isAdmin && src.agent_id !== user.id ? 'admin' : 'manual');
    if (result.counts.created || result.counts.updated) kickNotifications();
    return NextResponse.json(result);
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message ?? 'Sync failed' }, { status: 500 });
  }
}
