import { NextResponse } from 'next/server';
import { exportListingRows } from '@/lib/db';
import { LISTING_EXPORT_HEAD, listingExportRow } from '@/lib/listingExport';
import { currentUser } from '@/lib/session';
import { agencyCan } from '@/lib/teamRoles';

export const maxDuration = 60;

/**
 * Оголошення таблицею для експорту: ?scope=own (свої), agency (уся агенція — власник, менеджер, редактор),
 * all (усі на сайті — лише адмін). Файл (CSV / XLSX) складає браузер.
 */
export async function GET(req: Request) {
  const user = await currentUser();
  if (!user || (user.role !== 'agent' && !user.isAdmin)) return NextResponse.json({ error: 'Sign in to export' }, { status: 401 });
  const scope = new URL(req.url).searchParams.get('scope');

  let filter: { agentId?: string; agencyId?: string };
  if (scope === 'all') {
    if (!user.isAdmin) return NextResponse.json({ error: 'Admins only' }, { status: 403 });
    filter = {};
  } else if (scope === 'agency') {
    if (!user.agencyId || !agencyCan(user, 'listings')) return NextResponse.json({ error: 'Only the agency owner, managers and editors can export the whole agency' }, { status: 403 });
    filter = { agencyId: user.agencyId };
  } else filter = { agentId: user.id };

  const rows = await exportListingRows(filter, scope === 'all' ? 20000 : 10000);
  return NextResponse.json({ head: LISTING_EXPORT_HEAD, rows: rows.map(listingExportRow) }, { headers: { 'Cache-Control': 'no-store' } });
}
