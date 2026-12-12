'use client';
import Link from 'next/link';
import { useT } from './LangProvider';
import { useLp } from './useLp';
import { usePaged } from './usePaged';
import Icon from './Icon';

export type TrackTableRow = {
  id: string; slug: string; name: string; verified: boolean; projects: number;
  items: number; onTime: number; late: number; overdue: number; onTrack: number; moved: number; onTimePct: number | null;
};

/** Таблиця «Developer Track Record» (DESIGN.md §12): пагінація з «Rows per page», на телефоні — картки з data-label. */
export default function TrackRecordTable({ rows }: { rows: TrackTableRow[] }) {
  const t = useT();
  const lp = useLp();
  const { rows: page, pager } = usePaged(rows, 'track');
  const zero = (n: number) => (n ? n : <span className="an-zero">0</span>);
  const cols: { label: string; cell: (r: TrackTableRow) => React.ReactNode }[] = [
    { label: t('Buildings tracked'), cell: (r) => r.items },
    { label: t('Delivered on time'), cell: (r) => zero(r.onTime) },
    { label: t('Delivered late'), cell: (r) => zero(r.late) },
    { label: t('Overdue now'), cell: (r) => (r.overdue ? <span className="pill pill--bad">{r.overdue}</span> : zero(0)) },
    { label: t('Date moved'), cell: (r) => (r.moved ? <span className="pill pill--warn">{r.moved}</span> : zero(0)) },
    { label: t('On time'), cell: (r) => (r.onTimePct === null
      ? <span className="muted">{t('nothing due yet')}</span> : <b>{r.onTimePct}%</b>) },
  ];
  return (
    <div className="rank-table">
      <table className="table">
        <thead><tr>
          <th>{t('Developer')}</th>
          {cols.map((c) => <th key={c.label}>{c.label}</th>)}
        </tr></thead>
        <tbody>
          {page.map((r) => (
            <tr key={r.id}>
              <td>
                <Link className="tbl-title" href={lp(`/developers/${r.slug}`)} title={r.name}>{r.name}</Link>
                {r.verified && <> <Icon name="verified" size={16} className="ico ico--verified" /></>}
                <span className="tiny muted"> · {t(r.projects === 1 ? '1 project' : '{n} projects', { n: r.projects })}</span>
              </td>
              {cols.map((c) => <td key={c.label} data-label={c.label}>{c.cell(r)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
      {pager}
    </div>
  );
}
