import { NextResponse } from 'next/server';
import { adminLog, getSiteSettings, updateSiteSettings } from '@/lib/db';
import type { SiteSettings } from '@/lib/types';
import { currentUser } from '@/lib/session';
import { SITE_CATEGORIES, SITE_KEYS } from '@/lib/notifyCategories';

const LABELS: Record<'showPurchaseCosts' | 'showFinancing', string> = {
  showPurchaseCosts: 'purchase costs block',
  showFinancing: 'financing block',
};

/** Налаштування сайту: читає й міняє лише адмін (і ще раз — RLS). */
export async function GET() {
  const user = await currentUser();
  if (!user?.isAdmin) return NextResponse.json({ error: 'Admins only' }, { status: 403 });
  return NextResponse.json({ settings: await getSiteSettings() });
}

export async function PATCH(req: Request) {
  const user = await currentUser();
  if (!user?.isAdmin) return NextResponse.json({ error: 'Admins only' }, { status: 403 });
  const body = (await req.json().catch(() => ({}))) as Partial<SiteSettings>;
  try {
    // види сповіщень, вимкнені для всього сайту: лише відомі ключі
    const before = Array.isArray(body.notifyOff) ? (await getSiteSettings()).notifyOff : null;
    if (Array.isArray(body.notifyOff)) body.notifyOff = [...new Set(body.notifyOff.filter((k) => typeof k === 'string' && SITE_KEYS.has(k)))];
    const settings = await updateSiteSettings(body);
    if (before && body.notifyOff) {
      for (const c of SITE_CATEGORIES) {
        const was = before.includes(c.key), now = body.notifyOff.includes(c.key);
        if (was === now) continue;
        await adminLog({ id: user.id, name: user.name }, {
          action: now ? 'settings.off' : 'settings.on', targetKind: 'site', targetId: null, targetName: `emails: ${c.label}`,
        });
      }
    }
    for (const k of Object.keys(LABELS) as (keyof typeof LABELS)[]) {
      if (typeof body[k] !== 'boolean') continue;
      await adminLog({ id: user.id, name: user.name }, {
        action: body[k] ? 'settings.on' : 'settings.off', targetKind: 'site', targetId: null, targetName: LABELS[k],
      });
    }
    return NextResponse.json({ settings });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}
