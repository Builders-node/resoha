import { HOGARLI, ROWS, type Cell, type Competitor, type RowKey } from '@/lib/content/compare';
import { fmtNumber } from '@/lib/format';
import { getT } from '@/lib/i18n/server';

/**
 * Таблица сравнения «Hogarli vs …» (раздел 17 DESIGN.md): белая карточка .ix-card, на телефоне —
 * карточки строк с data-label. Да / нет / частично — пастельные пилюли; «Not found» — серым.
 */
export default async function VsTable({ competitors, rows, live }: {
  competitors: Competitor[];
  /** какие строки показать; по умолчанию — все, где у кого-то из конкурентов есть значение */
  rows?: RowKey[];
  /** живое число объявлений Hogarli на продажу */
  live: number;
}) {
  const t = await getT();
  const keys = rows ?? ROWS.map((r) => r.key).filter((k) => competitors.some((c) => c.cells[k]));
  const label = (k: RowKey) => t(ROWS.find((r) => r.key === k)!.label);

  const cell = (c: Cell | undefined) => {
    if (!c) return <span className="ix-none">—</span>;
    // без базы живого числа нет — не пишем «0 live now»
    if (c.text?.includes('{live}') && !live) return <span className="ix-none">—</span>;
    const text = c.text ? t(c.text, { live: fmtNumber(live) }) : '';
    if (c.v === 'text') return text;
    if (c.v === 'none') return <span className="ix-none">{t('Not found')}</span>;
    const pill = c.v === 'yes' ? <span className="pill pill--on">{t('Yes')}</span>
      : c.v === 'no' ? <span className="pill pill--off">{t('No')}</span>
      : <span className="pill pill--warn">{t('Partly')}</span>;
    return <span className="vs-cell">{pill}{text && <span className="vs-cell__t">{text}</span>}</span>;
  };

  return (
    <div className="ix-card">
      <table className="table ix-table vs-table">
        <thead>
          <tr>
            <th>{t('Feature')}</th>
            <th>Hogarli</th>
            {competitors.map((c) => <th key={c.slug}>{c.name}</th>)}
          </tr>
        </thead>
        <tbody>
          {keys.map((k) => (
            <tr key={k}>
              <td><b>{label(k)}</b></td>
              <td data-label="Hogarli" className="vs-table__us">{cell(HOGARLI[k])}</td>
              {competitors.map((c) => <td key={c.slug} data-label={c.name}>{cell(c.cells[k])}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
