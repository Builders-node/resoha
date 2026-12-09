import { NextResponse } from 'next/server';
import { listImportRuns } from '@/lib/importSources';
import { currentUser } from '@/lib/session';

/** Журнал запусків фіда (30 останніх); RLS пускає власника й адміна */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: 'Sign in first' }, { status: 401 });
  const { id } = await params;
  return NextResponse.json({ items: await listImportRuns(id) });
}
