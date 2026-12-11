import { NextResponse } from 'next/server';
import { cleanWebhookUrl, deleteImportSource, updateImportSource } from '@/lib/importSources';
import { safeTarget } from '@/lib/safeFetch';
import { currentUser } from '@/lib/session';

type Ctx = { params: Promise<{ id: string }> };

/** Правка фіда: назва, посилання, розклад, «знімати зниклі», пауза. RLS пускає власника й адміна. */
export async function PATCH(req: Request, { params }: Ctx) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: 'Sign in first' }, { status: 401 });
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const patch: Parameters<typeof updateImportSource>[1] = {};
  if (typeof body.name === 'string') patch.name = body.name.trim().slice(0, 80);
  if (typeof body.url === 'string') {
    const url = body.url.trim().slice(0, 1000);
    if (!await safeTarget(url)) return NextResponse.json({ error: 'Enter a public http(s) link to the feed' }, { status: 400 });
    patch.url = url;
  }
  if (body.schedule === 'daily' || body.schedule === 'manual') patch.schedule = body.schedule;
  if (typeof body.unpublishMissing === 'boolean') patch.unpublishMissing = body.unpublishMissing;
  if (typeof body.active === 'boolean') patch.active = body.active;
  if (typeof body.webhookUrl === 'string') {
    const webhookUrl = await cleanWebhookUrl(body.webhookUrl);
    if (webhookUrl === null) return NextResponse.json({ error: 'Enter a public https link for enquiries' }, { status: 400 });
    patch.webhookUrl = webhookUrl;
    if (!webhookUrl) patch.webhookSecret = '';
  }
  // порожній секрет у формі — «не міняти»
  if (typeof body.webhookSecret === 'string' && body.webhookSecret.trim()) {
    const webhookSecret = body.webhookSecret.trim().slice(0, 200);
    if (webhookSecret.length < 16) return NextResponse.json({ error: 'The signing secret needs at least 16 characters' }, { status: 400 });
    patch.webhookSecret = webhookSecret;
  }
  try {
    if (!await updateImportSource(id, patch)) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (e) {
    const err = e as { code?: string; message?: string };
    if (err.code === '23505') return NextResponse.json({ error: 'This feed is already connected' }, { status: 409 });
    return NextResponse.json({ error: err.message ?? 'Could not save' }, { status: 400 });
  }
}

/** Відключити фід. Оголошення лишаються як є, просто більше не оновлюються. */
export async function DELETE(_req: Request, { params }: Ctx) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: 'Sign in first' }, { status: 401 });
  const { id } = await params;
  if (!await deleteImportSource(id)) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  return NextResponse.json({ ok: true });
}
