import { NextResponse } from 'next/server';
import { buildAdminAnalytics } from '@/lib/adminAnalytics';
import { adminReport, REPORT_NOTE } from '@/lib/analyticsReport';
import { adminAnalyticsRaw } from '@/lib/db';
import { currentUser } from '@/lib/session';

/** PDF-звіт аналітики платформи (?days=7|30|90): лише зведені цифри, див. lib/analyticsReport.ts. Лише для адміна. */
export async function GET(req: Request) {
  const user = await currentUser();
  if (!user?.isAdmin) return NextResponse.json({ error: 'Admins only' }, { status: 403 });
  const d = Number(new URL(req.url).searchParams.get('days'));
  const days = [7, 30, 90].includes(d) ? d : 30;
  const b = await adminReport(buildAdminAnalytics({ days, ...(await adminAnalyticsRaw(days)) }));
  const stamp = new Date().toISOString().slice(0, 10);
  return b.response(`hogarli-report-${stamp}-${days}d.pdf`, `${REPORT_NOTE} Generated ${stamp}.`, { download: true });
}
