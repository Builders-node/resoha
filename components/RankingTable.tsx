'use client';
import Link from 'next/link';
import { rankHref } from '@/lib/rankHref';
import type { RankKind, RankRow } from '@/lib/rankings';
import { useT } from './LangProvider';
import { useLp } from './useLp';
import { usePaged } from './usePaged';

/** Повна таблиця рейтингу (DESIGN.md §12): пагінація з «Rows per page», на телефоні — картки з data-label. */
export default function RankingTable({ kind, rows, year }: { kind: RankKind; rows: RankRow[]; year?: boolean }) {
  const t = useT();
  const lp = useLp();
  const { rows: page, pager } = usePaged(rows, `${kind}-${year ? 'y' : 'm'}`);
  const none = <span className="muted">—</span>;
  const reply = (v: number | null | undefined) => (v === null || v === undefined
    ? <span className="muted">{t('not enough enquiries')}</span> : `${v}%`);
  const reviews = (r: RankRow) => (r.metrics.reviews ? `${r.metrics.rating} ★ (${r.metrics.reviews})` : none);

  const head = kind === 'agent' ? t('Agent') : kind === 'agency' ? t('Agency') : t('Developer');
  const cols: { label: string; cell: (r: RankRow) => React.ReactNode }[] = year
    ? [
        { label: t('Months in the ranking'), cell: (r) => `${r.metrics.months ?? 0} / ${r.metrics.monthsTotal ?? 0}` },
        { label: t('Months in the top 3'), cell: (r) => r.metrics.inTop || none },
        { label: t('Best place'), cell: (r) => (r.metrics.best ? `#${r.metrics.best}` : none) },
      ]
    : kind === 'agent'
      ? [
          { label: t('Listings'), cell: (r) => r.metrics.listings ?? 0 },
          { label: t('Listing quality'), cell: (r) => `${r.metrics.qualityPct ?? 0}%` },
          { label: t('Replies within 24 h'), cell: (r) => reply(r.metrics.replyPct) },
          { label: t('Reviews'), cell: reviews },
        ]
      : kind === 'agency'
        ? [
            { label: t('Listings'), cell: (r) => r.metrics.listings ?? 0 },
            { label: t('Listing quality'), cell: (r) => `${r.metrics.qualityPct ?? 0}%` },
            { label: t('Replies within 24 h'), cell: (r) => reply(r.metrics.replyPct) },
            { label: t('Reviews'), cell: reviews },
            { label: t('New listings'), cell: (r) => r.metrics.newListings ?? 0 },
          ]
        : [
            { label: t('Developments'), cell: (r) => r.metrics.developments ?? 0 },
            { label: t('Page completeness'), cell: (r) => `${r.metrics.pagePct ?? 0}%` },
            { label: t('Replies within 24 h'), cell: (r) => reply(r.metrics.replyPct) },
            { label: t('Verified documents'), cell: (r) => `${r.metrics.docsPct ?? 0}%` },
            { label: t('Construction updates'), cell: (r) => (r.metrics.building
              ? `${r.metrics.updated ?? 0} / ${r.metrics.building}` : <span className="muted">{t('nothing under construction')}</span>) },
          ];

  return (
    <div className="rank-table">
      <table className="table">
        <thead><tr>
          <th>{head}</th>
          {cols.map((c) => <th key={c.label}>{c.label}</th>)}
          <th>{year ? t('Average points') : t('Points')}</th>
        </tr></thead>
        <tbody>
          {page.map((r) => (
            <tr key={r.id}>
              <td>
                <span className="rank-table__n">{r.rank}</span>
                <Link className="tbl-title" href={lp(rankHref(kind, r.slug))} title={r.name}>{r.name}</Link>
                {kind === 'agent' && <span className="tiny muted"> · {r.subtitle || t('Independent agent')}</span>}
              </td>
              {cols.map((c) => <td key={c.label} data-label={c.label}>{c.cell(r)}</td>)}
              <td data-label={year ? t('Average points') : t('Points')}><b>{r.score}</b></td>
            </tr>
          ))}
        </tbody>
      </table>
      {pager}
    </div>
  );
}
