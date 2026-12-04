import { NextResponse } from 'next/server';
import { getDevelopment } from '@/lib/db';
import { currentUser } from '@/lib/session';
import { salesTeam } from '@/lib/salesTeam';

type Ctx = { params: Promise<{ id: string }> };

/** Люди, яких можна поставити контактом відділу продажів ЖК (редактор проекту, вкладка Location & contacts). */
export async function GET(_req: Request, { params }: Ctx) {
  const { id } = await params;
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: 'Sign in required' }, { status: 401 });
  const dev = await getDevelopment(id);
  if (!dev) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  const mine = user.isAdmin || dev.agentId === user.id || (!!dev.agencyId && dev.agencyId === user.agencyId);
  if (!mine) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  return NextResponse.json({ members: await salesTeam(dev) });
}
