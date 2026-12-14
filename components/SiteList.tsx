import Link from 'next/link';
import Icon from '@/components/Icon';
import { HOGARLI, HOGARLI_BEST_FOR, ROWS, type Cell, type Competitor, type RowKey } from '@/lib/content/compare';
import { fmtDate, fmtNumber } from '@/lib/format';
import { getLang, getLp, getT } from '@/lib/i18n/server';

/**
 * Список площадок для подборки /best и страниц /alternatives (раздел 17 DESIGN.md):
 * серые карточки .lp-card с номером в квадрате --orange-soft, «Best for», три факта из таблицы
 * сравнения и ссылки. Hogarli — первым; о других — только проверенные факты с датой.
 */
const FACTS: RowKey[] = ['listings', 'rentals', 'ownerCost'];

export default async function SiteList({ competitors, live, withHogarli = true }: {
  competitors: Competitor[];
  live: number;
  withHogarli?: boolean;
}) {
  const t = await getT();
  const lp = await getLp();
  const lang = await getLang();
  const label = (k: RowKey) => t(ROWS.find((r) => r.key === k)!.label);
  const value = (c: Cell | undefined) => {
    if (!c) return null;
    if (c.text?.includes('{live}') && !live) return null;
    const text = c.text ? t(c.text, { live: fmtNumber(live) }) : '';
    const v = c.v === 'yes' ? t('Yes') : c.v === 'no' ? t('No') : c.v === 'part' ? t('Partly') : c.v === 'none' ? t('Not found') : '';
    // «No: No Honduras rentals found» — пояснение у «нет» уже начинается с отрицания, слово «No» не повторяем
    if (c.v === 'no' && text) return text;
    return [v, text].filter(Boolean).join(': ');
  };
  const facts = (cells: Partial<Record<RowKey, Cell>>) => FACTS
    .map((k) => ({ k, v: value(cells[k]) }))
    .filter((x): x is { k: RowKey; v: string } => !!x.v);

  type Item = { key: string; name: string; kind: string; bestFor: string; cells: Partial<Record<RowKey, Cell>>; c?: Competitor };
  const items: Item[] = [
    ...(withHogarli ? [{ key: 'hogarli', name: 'Hogarli', kind: 'Property portal for Honduras', bestFor: HOGARLI_BEST_FOR, cells: HOGARLI }] : []),
    ...competitors.map((c) => ({ key: c.slug, name: c.name, kind: c.kind, bestFor: c.bestFor, cells: c.cells, c })),
  ];

  return (
    <ol className="best-list">
      {items.map((it, i) => (
        <li key={it.key} className="lp-card best-item" id={it.key}>
          <div className="best-item__head">
            <span className="lp-ico lp-steps__n">{i + 1}</span>
            <div>
              <h2>{it.name}</h2>
              <p className="small muted">{t(it.kind)}</p>
            </div>
          </div>
          <p className="best-item__for"><b>{t('Best for:')}</b> {t(it.bestFor)}</p>
          <dl className="best-item__facts">
            {facts(it.cells).map((f) => (
              <div key={f.k}><dt>{label(f.k)}</dt><dd>{f.v}</dd></div>
            ))}
          </dl>
          <div className="best-item__links">
            {it.c ? (
              <>
                <Link className="link-accent" href={lp(`/vs/${it.c.slug}`)}>{t('Hogarli vs {name}', { name: it.name })} <Icon name="arrowRight" size={16} /></Link>
                <a className="link-under small" href={it.c.site} target="_blank" rel="noopener nofollow">{t('Visit {name}', { name: it.name })}</a>
                <span className="small muted">{t('Checked on {date}', { date: fmtDate(it.c.checked, lang) })}</span>
              </>
            ) : (
              <Link className="link-accent" href={lp('/for-sale')}>{t('Browse listings')} <Icon name="arrowRight" size={16} /></Link>
            )}
          </div>
        </li>
      ))}
    </ol>
  );
}

/** ItemList для JSON-LD: тот же порядок, что на странице. */
export function siteItemList(name: string, url: string, competitors: Competitor[], siteUrl: string, withHogarli = true) {
  const list = [
    ...(withHogarli ? [{ name: 'Hogarli', url: siteUrl }] : []),
    ...competitors.map((c) => ({ name: c.name, url: c.site })),
  ];
  return {
    '@type': 'ItemList', '@id': `${url}#list`, name, numberOfItems: list.length,
    itemListElement: list.map((x, i) => ({ '@type': 'ListItem', position: i + 1, name: x.name, url: x.url })),
  };
}
