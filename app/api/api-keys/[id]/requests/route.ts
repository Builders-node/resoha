import { NextResponse } from 'next/server';
import { apiKeyRequests } from '@/lib/apiKeys';
import { currentUser } from '@/lib/session';

type Ctx = { params: Promise<{ id: string }> };

/** Журнал запитів ключа (RLS: свій або адмін) */
export async function GET(_req: Request, { params }: Ctx) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: 'Sign in first' }, { status: 401 });
  const { id } = await params;
  return NextResponse.json({ items: await apiKeyRequests(id) });
}
