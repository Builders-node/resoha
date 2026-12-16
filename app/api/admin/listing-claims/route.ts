import { NextResponse } from 'next/server';
import { adminLog } from '@/lib/db';
import { kickNotifications } from '@/lib/notify';
import { currentUser } from '@/lib/session';
import { adminClaimSend, adminClaims } from '@/lib/listingClaims';

/** Admin → Claims: контакты импортированных агенций и рассылка «заберите свои объявления». */
export async function GET() {
  const user = await currentUser();
  if (!user?.isAdmin) return NextResponse.json({ error: 'Admins only' }, { status: 403 });
  return NextResponse.json(await adminClaims());
}

type Item = { agencyId: string; email: string; agency?: string };
type Body = { action: 'send'; items: Item[]; lang?: 'en' | 'es' };

export async function POST(req: Request) {
  const user = await currentUser();
  if (!user?.isAdmin) return NextResponse.json({ error: 'Admins only' }, { status: 403 });
  const b = (await req.json().catch(() => ({}))) as Body;
  if (b.action !== 'send' || !Array.isArray(b.items) || b.items.length === 0) {
    return NextResponse.json({ error: 'Pick who to email' }, { status: 400 });
  }
  const lang = b.lang === 'en' ? 'en' : 'es';
  const sent: Item[] = [];
  const failed: { email: string; error: string }[] = [];
  for (const it of b.items.slice(0, 100)) {
    const res = await adminClaimSend(String(it.agencyId), String(it.email), lang);
    if ('error' in res) failed.push({ email: it.email, error: res.error });
    else {
      sent.push(it);
      await adminLog({ id: user.id, name: user.name }, {
        action: 'listing.claim_invite', targetKind: 'agency', targetId: it.agencyId, targetName: `${it.agency ?? ''} · ${it.email}`,
      });
    }
  }
  if (sent.length) kickNotifications();
  return NextResponse.json({ sent: sent.length, failed });
}
