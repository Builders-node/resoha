import { NextResponse } from 'next/server';
import { KeyLimitError, createApiKey, listApiKeys } from '@/lib/apiKeys';
import { currentUser } from '@/lib/session';

const NO_MIGRATION = 'The API is not set up yet: run database migration 0100 first.';

/** Мої ключі API; адмін з ?all=1 — усі */
export async function GET(req: Request) {
  const user = await currentUser();
  if (!user || (user.role !== 'agent' && !user.isAdmin)) return NextResponse.json({ error: 'Sign in first' }, { status: 401 });
  const all = Boolean(user.isAdmin) && new URL(req.url).searchParams.get('all') === '1';
  const items = await listApiKeys(user.id, all);
  if (!items) return NextResponse.json({ error: NO_MIGRATION }, { status: 501 });
  return NextResponse.json({ items });
}

/** Новий ключ — повертаємо його повністю один раз */
export async function POST(req: Request) {
  const user = await currentUser();
  if (!user || user.role !== 'agent') return NextResponse.json({ error: 'Agent sign-in required' }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  try {
    const created = await createApiKey(user.id, String(body.name ?? '').trim().slice(0, 80));
    return NextResponse.json(created);
  } catch (e) {
    if (e instanceof KeyLimitError) return NextResponse.json({ error: e.message }, { status: 409 });
    const err = e as { code?: string; message?: string };
    if (err.code === '42P01' || err.code === 'PGRST205') return NextResponse.json({ error: NO_MIGRATION }, { status: 501 });
    return NextResponse.json({ error: err.message ?? 'Could not create the key' }, { status: 400 });
  }
}
