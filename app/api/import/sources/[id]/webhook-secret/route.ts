import { NextResponse } from 'next/server';
import { rotateLeadWebhookSecret } from '@/lib/importSources';
import { currentUser } from '@/lib/session';

type Ctx = { params: Promise<{ id: string }> };

/** Новий секрет вебхука заявок. Функція в базі пускає лише власника фіда й адміна. */
export async function POST(_req: Request, { params }: Ctx) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: 'Sign in first' }, { status: 401 });
  const { id } = await params;
  try {
    return NextResponse.json({ secret: await rotateLeadWebhookSecret(id) });
  } catch {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }
}
