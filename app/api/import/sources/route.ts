import { NextResponse } from 'next/server';
import { cleanWebhookUrl, createImportSource, listImportSources } from '@/lib/importSources';
import { safeTarget } from '@/lib/safeFetch';
import { currentUser } from '@/lib/session';

const NO_MIGRATION = 'Feed sync is not set up yet: run database migration 0097 first.';

/** Мої підключені фіди; адмін з ?all=1 — усі */
export async function GET(req: Request) {
  const user = await currentUser();
  if (!user || (user.role !== 'agent' && !user.isAdmin)) return NextResponse.json({ error: 'Sign in first' }, { status: 401 });
  const all = Boolean(user.isAdmin) && new URL(req.url).searchParams.get('all') === '1';
  const items = await listImportSources(all);
  if (!items) return NextResponse.json({ error: NO_MIGRATION }, { status: 501 });
  return NextResponse.json({ items });
}

/** Підключити фід: посилання має бути публічним */
export async function POST(req: Request) {
  const user = await currentUser();
  if (!user || user.role !== 'agent') return NextResponse.json({ error: 'Agent sign-in required' }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const url = String(body.url ?? '').trim().slice(0, 1000);
  if (!await safeTarget(url)) return NextResponse.json({ error: 'Enter a public http(s) link to the feed' }, { status: 400 });
  const webhookUrl = await cleanWebhookUrl(body.webhookUrl);
  if (webhookUrl === null) return NextResponse.json({ error: 'Enter a public https link for enquiries' }, { status: 400 });
  const webhookSecret = String(body.webhookSecret ?? '').trim().slice(0, 200);
  if (webhookUrl && webhookSecret.length < 16) return NextResponse.json({ error: 'The signing secret needs at least 16 characters' }, { status: 400 });
  try {
    const id = await createImportSource({
      agentId: user.id,
      name: String(body.name ?? '').trim().slice(0, 80),
      url,
      schedule: body.schedule === 'manual' ? 'manual' : 'daily',
      unpublishMissing: body.unpublishMissing !== false,
      webhookUrl, webhookSecret,
    });
    return NextResponse.json({ id });
  } catch (e) {
    const err = e as { code?: string; message?: string };
    if (err.code === '23505') return NextResponse.json({ error: 'This feed is already connected' }, { status: 409 });
    if (err.code === '42P01' || err.code === 'PGRST205') return NextResponse.json({ error: NO_MIGRATION }, { status: 501 });
    return NextResponse.json({ error: err.message ?? 'Could not connect the feed' }, { status: 400 });
  }
}
