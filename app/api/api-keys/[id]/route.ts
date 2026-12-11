import { NextResponse } from 'next/server';
import { badWebhookUrl, revokeApiKey, updateApiKey } from '@/lib/apiKeys';
import { currentUser } from '@/lib/session';

type Ctx = { params: Promise<{ id: string }> };

/** Назва ключа, адреса для заявок і секрет підпису (порожній секрет — лишити збережений) */
export async function PATCH(req: Request, { params }: Ctx) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: 'Sign in first' }, { status: 401 });
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const input: { name?: string; webhookUrl?: string; webhookSecret?: string } = {};
  if (typeof body.name === 'string') input.name = body.name.trim().slice(0, 80);
  if (typeof body.webhookUrl === 'string') {
    const url = body.webhookUrl.trim();
    input.webhookUrl = url;
    const bad = badWebhookUrl(url);
    if (bad) return NextResponse.json({ error: bad }, { status: 400 });
  }
  if (typeof body.webhookSecret === 'string' && body.webhookSecret.trim()) input.webhookSecret = body.webhookSecret.trim().slice(0, 200);
  if (!Object.keys(input).length) return NextResponse.json({ error: 'Nothing to save' }, { status: 400 });
  try {
    if (!await updateApiKey(id, input)) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  } catch (e) {
    const err = e as { code?: string; message?: string };
    if (err.code === '42703' || err.code === 'PGRST204' || err.code === '42501') {
      return NextResponse.json({ error: 'Enquiries for API keys need database migration 0101.' }, { status: 501 });
    }
    if (err.code === '23514') return NextResponse.json({ error: 'Check the link: it has to start with https://' }, { status: 400 });
    return NextResponse.json({ error: err.message ?? 'Could not save' }, { status: 400 });
  }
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
