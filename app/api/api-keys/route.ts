import { NextResponse } from 'next/server';
import { KeyLimitError, apiAccess, badWebhookUrl, createApiKey, listApiKeys } from '@/lib/apiKeys';
import { currentUser, currentUserWithAgency } from '@/lib/session';
import { agencyCan } from '@/lib/teamRoles';

const NO_MIGRATION = 'The API is not set up yet: run database migration 0100 first.';

/** Мої ключі й ключі команди (якщо веду її оголошення); адмін з ?all=1 — усі */
export async function GET(req: Request) {
  const { user, agency } = await currentUserWithAgency();
  if (!user || (user.role !== 'agent' && !user.isAdmin)) return NextResponse.json({ error: 'Sign in first' }, { status: 401 });
  const all = Boolean(user.isAdmin) && new URL(req.url).searchParams.get('all') === '1';
  const team = agencyCan(user, 'listings') ? user.agencyId : null;
  const [items, access] = await Promise.all([listApiKeys(user.id, all, team), apiAccess()]);
  if (!items) return NextResponse.json({ error: NO_MIGRATION }, { status: 501 });
  return NextResponse.json({ items, access, team: team ? { id: team, name: agency?.name ?? '' } : null });
}

/** Новий ключ — повертаємо його повністю один раз. { name, team: true } — ключ активної команди. */
export async function POST(req: Request) {
  const user = await currentUser();
  if (!user || user.role !== 'agent') return NextResponse.json({ error: 'Agent sign-in required' }, { status: 401 });
  const access = await apiAccess();
  if (!access.ok) {
    return NextResponse.json({ error: 'The API is included in the Business plan and in developer plans.', code: 'plan_required' }, { status: 402 });
  }
  const body = await req.json().catch(() => ({}));
  let agencyId: string | null = null;
  if (body.team === true) {
    if (!agencyCan(user, 'listings')) {
      return NextResponse.json({ error: 'Only the team owner, a manager or a listing editor can create a team key' }, { status: 403 });
    }
    agencyId = user.agencyId;
  }
  const webhookUrl = String(body.webhookUrl ?? '').trim();
  const webhookSecret = String(body.webhookSecret ?? '').trim().slice(0, 200);
  const bad = badWebhookUrl(webhookUrl);
  if (bad) return NextResponse.json({ error: bad }, { status: 400 });
  if (webhookUrl && !webhookSecret) return NextResponse.json({ error: 'Add a signing secret for the enquiries link' }, { status: 400 });
  try {
    const created = await createApiKey(user.id, {
      name: String(body.name ?? '').trim().slice(0, 80), agencyId, webhookUrl, webhookSecret,
    });
    return NextResponse.json(created);
  } catch (e) {
    if (e instanceof KeyLimitError) return NextResponse.json({ error: e.message }, { status: 409 });
    const err = e as { code?: string; message?: string };
    if (err.code === '42P01' || err.code === 'PGRST205') return NextResponse.json({ error: NO_MIGRATION }, { status: 501 });
    if (err.code === '42703' || err.code === 'PGRST204') return NextResponse.json({ error: 'Team keys and enquiries need database migration 0101.' }, { status: 501 });
    return NextResponse.json({ error: err.message ?? 'Could not create the key' }, { status: 400 });
  }
}
