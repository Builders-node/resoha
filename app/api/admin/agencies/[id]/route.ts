import { NextResponse } from 'next/server';
import { adminLog } from '@/lib/db';
import { currentUser } from '@/lib/session';
import { isAgencyRole } from '@/lib/teamRoles';
import {
  adminAgency, adminRemoveMember, adminSetMember, adminUpdateAgency, cleanAgencyPatch, profileByEmail,
} from '@/lib/adminAgency';

type Ctx = { params: Promise<{ id: string }> };
const UUID = /^[0-9a-f-]{36}$/i;

async function admin() {
  const user = await currentUser();
  return user?.isAdmin ? user : null;
}

/** Усе про агенцію для вікна «Edit agency»: профіль, команда, оголошення, тариф. */
export async function GET(_req: Request, { params }: Ctx) {
  if (!await admin()) return NextResponse.json({ error: 'Admins only' }, { status: 403 });
  const { id } = await params;
  if (!UUID.test(id)) return NextResponse.json({ error: 'Bad id' }, { status: 400 });
  const data = await adminAgency(id);
  if (!data) return NextResponse.json({ error: 'Agency not found' }, { status: 404 });
  return NextResponse.json(data);
}

/** Профіль агенції: назва, контакти, лого, обкладинка, офіси, колір, перевірка. */
export async function PATCH(req: Request, { params }: Ctx) {
  const user = await admin();
  if (!user) return NextResponse.json({ error: 'Admins only' }, { status: 403 });
  const { id } = await params;
  if (!UUID.test(id)) return NextResponse.json({ error: 'Bad id' }, { status: 400 });
  const clean = cleanAgencyPatch(await req.json().catch(() => ({})));
  if ('error' in clean) return NextResponse.json({ error: clean.error }, { status: 400 });
  try {
    const agency = await adminUpdateAgency(id, clean.row);
    if (!agency) return NextResponse.json({ error: 'Agency not found' }, { status: 404 });
    await adminLog(user, { action: 'agency.edit', targetKind: 'agency', targetId: id, targetName: agency.name });
    return NextResponse.json({ agency });
  } catch (e) {
    const msg = (e as { message?: string }).message ?? 'Could not save';
    // до міграції 0103 нових колонок немає
    const status = /column .* does not exist|PGRST204/.test(msg) ? 409 : 400;
    return NextResponse.json({ error: status === 409 ? 'Run migration 0103 to edit logo, cover, website and offices' : msg }, { status });
  }
}

type TeamBody =
  | { action: 'role'; memberId: string; role: string; name?: string }
  | { action: 'add'; email: string; role: string }
  | { action: 'remove'; memberId: string; name?: string };

/** Команда: додати за поштою, змінити роль (зокрема передати власника), прибрати. */
export async function POST(req: Request, { params }: Ctx) {
  const user = await admin();
  if (!user) return NextResponse.json({ error: 'Admins only' }, { status: 403 });
  const { id } = await params;
  if (!UUID.test(id)) return NextResponse.json({ error: 'Bad id' }, { status: 400 });
  const b = await req.json().catch(() => ({})) as TeamBody & { agencyName?: string };
  const log = (action: string, targetName?: string) =>
    adminLog(user, { action, targetKind: 'agency', targetId: id, targetName: [b.agencyName, targetName].filter(Boolean).join(' · ') });

  if (b.action === 'add') {
    if (!isAgencyRole(b.role)) return NextResponse.json({ error: 'Unknown role' }, { status: 400 });
    const email = String(b.email ?? '').trim();
    if (!/^\S+@\S+\.\S+$/.test(email)) return NextResponse.json({ error: 'Enter the person’s email' }, { status: 400 });
    const p = await profileByEmail(email);
    if (!p) return NextResponse.json({ error: 'No account with this email — send them an invitation in Accounts first' }, { status: 404 });
    const error = await adminSetMember(id, p.id, b.role);
    if (error) return NextResponse.json({ error }, { status: 400 });
    await log(`agency.member_add`, `${p.name} as ${b.role}`);
    return NextResponse.json({ ok: true });
  }
  if (b.action === 'role') {
    if (!UUID.test(String(b.memberId)) || !isAgencyRole(b.role)) return NextResponse.json({ error: 'Bad request' }, { status: 400 });
    const error = await adminSetMember(id, b.memberId, b.role);
    if (error) return NextResponse.json({ error }, { status: 400 });
    await log(`agency.member_role`, `${b.name ?? b.memberId} → ${b.role}`);
    return NextResponse.json({ ok: true });
  }
  if (b.action === 'remove') {
    if (!UUID.test(String(b.memberId))) return NextResponse.json({ error: 'Bad request' }, { status: 400 });
    const error = await adminRemoveMember(id, b.memberId);
    if (error) return NextResponse.json({ error }, { status: 400 });
    await log(`agency.member_remove`, b.name);
    return NextResponse.json({ ok: true });
  }
  return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
}
