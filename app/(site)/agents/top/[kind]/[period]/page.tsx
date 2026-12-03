import { notFound, permanentRedirect } from 'next/navigation';
import RankingPage, { currentView, rankingMetadata, rankPath, type RankView } from '@/components/RankingPage';
import { getLp } from '@/lib/i18n/server';
import { kindFromSlug, parsePeriod } from '@/lib/rankings';

type Props = { params: Promise<{ kind: string; period: string }> };

async function resolve(params: Props['params']) {
  const p = await params;
  const kind = kindFromSlug(p.kind);
  const period = parsePeriod(p.period);
  if (!kind || !period) return null;
  const view: RankView = period.type === 'year' ? { type: 'year', year: period.year } : { type: 'month', month: period.month };
  return { kind, view };
}

export async function generateMetadata({ params }: Props) {
  const r = await resolve(params);
  return r ? rankingMetadata(r.kind, r.view) : {};
}

/** Архів: рейтинг за місяць (/agents/top/agencies/2026-11) або рік (/agents/top/developers/2026) */
export default async function RankingArchivePage({ params }: Props) {
  const r = await resolve(params);
  if (!r) notFound();
  // минулий місяць має основну адресу без періоду — одна сторінка, а не дві
  const cur = currentView();
  if (r.view.type === 'month' && cur.type === 'month' && r.view.month === cur.month) permanentRedirect((await getLp())(rankPath(r.kind, cur)));
  return <RankingPage kind={r.kind} view={r.view} />;
}
