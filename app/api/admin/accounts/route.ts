import { NextResponse } from 'next/server';
import { adminLog } from '@/lib/db';
import { kickNotifications } from '@/lib/notify';
import { currentUser } from '@/lib/session';
import {
  adminAccountInvites, adminCreateInvite, adminRevokeInvite, adminSendInvite, adminUpdateInvite, type InviteInput,
} from '@/lib/accountInvites';

/** Розділ Accounts в адмінці. Права ще раз перевіряють функції в базі (is_admin). */
export async function GET() {
  const user = await currentUser();
  if (!user?.isAdmin) return NextResponse.json({ error: 'Admins only' }, { status: 403 });
  return NextResponse.json(await adminAccountInvites());
}

type Body =
  | ({ action: 'create' } & InviteInput)
  | ({ action: 'update'; id: string; name?: string } & Partial<InviteInput>)
  | { action: 'send' | 'revoke'; id: string; name?: string; reason?: string };

const TARGET = { agent: 'profile', agency: 'agency', developer: 'developer' } as const;

export async function POST(req: Request) {
  const user = await currentUser();
  if (!user?.isAdmin) return NextResponse.json({ error: 'Admins only' }, { status: 403 });
  const body = (await req.json().catch(() => ({}))) as Body;
  const actor = { id: user.id, name: user.name };

  if (body.action === 'create') {
    if (!['agent', 'agency', 'developer'].includes(body.kind)) {
      return NextResponse.json({ error: 'Pick the account type' }, { status: 400 });
    }
    const res = await adminCreateInvite(body);
    if ('error' in res) return NextResponse.json({ error: res.error }, { status: 400 });
    const name = String(body.company?.name ?? '') || String(body.profile?.name ?? '') || body.email;
    await adminLog(actor, {
      action: `account.invite_${body.send === false ? 'create' : 'send'}`, targetKind: TARGET[body.kind],
      targetId: res.invite.id, targetName: `${name} · ${body.email}`,
    });
    if (body.send !== false) kickNotifications();
    return NextResponse.json(res);
  }

  if (!('id' in body) || !body.id) return NextResponse.json({ error: 'id is required' }, { status: 400 });

  if (body.action === 'update') {
    const res = await adminUpdateInvite(body.id, body);
    if ('error' in res) return NextResponse.json({ error: res.error }, { status: 400 });
    await adminLog(actor, {
      action: res.invite.resent ? 'account.invite_email' : 'account.invite_edit', targetKind: 'profile',
      targetId: body.id, targetName: `${body.name ?? ''} · ${body.email ?? ''}`,
    });
    if (res.invite.resent) kickNotifications();
    return NextResponse.json(res);
  }
  if (body.action === 'send') {
    const res = await adminSendInvite(body.id);
    if ('error' in res) return NextResponse.json({ error: res.error }, { status: 400 });
    await adminLog(actor, { action: 'account.invite_resend', targetKind: 'profile', targetId: body.id, targetName: body.name ?? '' });
    kickNotifications();
    return NextResponse.json(res);
  }
  if (body.action === 'revoke') {
    const res = await adminRevokeInvite(body.id);
    if ('error' in res) return NextResponse.json({ error: res.error }, { status: 400 });
    await adminLog(actor, {
      action: 'account.invite_revoke', targetKind: 'profile', targetId: body.id, targetName: body.name ?? '', reason: body.reason,
    });
    return NextResponse.json(res);
  }
  return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
}
