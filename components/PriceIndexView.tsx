import Link from 'next/link';
import CopyBox from '@/components/CopyBox';
import PressSubscribe from '@/components/PressSubscribe';
import { USD_MONEY } from '@/lib/currency';
import { fmtNumber } from '@/lib/format';
import { intlLocale, makeT, type Lang, type T } from '@/lib/i18n';
import { getLp } from '@/lib/i18n/server';
import { priceIndexFindings, type IndexValue, type PriceIndex } from '@/lib/priceIndex';
import { SITE_URL } from '@/lib/site';

const usd = USD_MONEY.amount;
export const INDEX_PATH = '/market/price-index';
export const indexMonthLabel = (iso: string, lang: Lang) =>
  new Date(iso).toLocaleDateString(intlLocale(lang), { month: 'long', year: 'numeric', timeZone: 'UTC' });

function Change({ v, t }: { v: IndexValue | null; t: T }) {
  if (!v || v.change === null) return <span className="muted tiny">{t('no history yet')}</span>;
  return (
    <span className={`pstat-badge ${v.change < 0 ? 'is-down' : 'is-up'}`}>
      {v.change > 0 ? '+' : ''}{v.change.toFixed(1).replace('-', '−')}%
    </span>
  );
}

/** Розмітка Dataset для пошуковиків і AI: однакова для живого індексу й випуску за місяць */
export function indexDatasetLd(ix: PriceIndex, path: string) {
  return {
    '@type': 'Dataset',
    name: `Hogarli Price Index, ${indexMonthLabel(ix.month, 'en')}`,
    description: 'Monthly median asking prices per square metre, median rents and gross rental yields for homes and condos in Roatán, San Pedro Sula and Tegucigalpa, Honduras, calculated from open listings on Hogarli.',
    url: `${SITE_URL}${path}`,
    temporalCoverage: ix.month.slice(0, 7),
    spatialCoverage: ix.cities.map((c) => ({ '@type': 'Place', name: `${c.name}, Honduras` })),
    creator: { '@id': `${SITE_URL}/#organization` },
    isAccessibleForFree: true,
    license: 'https://creativecommons.org/licenses/by/4.0/',
    distribution: { '@type': 'DataDownload', encodingFormat: 'text/csv', contentUrl: `${SITE_URL}${path}/data.csv` },
    variableMeasured: ix.cities.filter((c) => c.perM2).map((c) => ({
      '@type': 'PropertyValue', name: `Median asking price per m², ${c.name}`, value: c.perM2!.value, unitText: 'USD/m²',
    })),
  };
}

/**
 * Тіло «Індексу Hogarli»: живий індекс (/market/price-index) і заморожений випуск за місяць
 * (/market/price-index/2026-11) показуються однаково; різниться лише підпис під заголовком і CSV.
 */
export default async function PriceIndexView({ ix, lang, path, frozen, months }: {
  ix: PriceIndex; lang: Lang; path: string; frozen: boolean; months: string[];
}) {
  const lp = await getLp();
  const t = makeT(lang);
  const PATH = path;
  const month = indexMonthLabel(ix.month, lang);
  const facts = priceIndexFindings(ix.cities, t, usd);
  const cite = t('Source: Hogarli Price Index, {month} ({url}).', { month, url: `${SITE_URL.replace(/^https?:\/\//, '')}${PATH}` });
  const press = [t('Hogarli Price Index, {month}', { month }), '', ...facts.map((f) => `• ${f}`), '', cite].join('\n');
  const earlier = months.filter((m) => m !== ix.month.slice(0, 10));

  return (
    <>
      <h1>{t('Hogarli Price Index, {month}', { month })}</h1>
      <p className="prose__meta tiny muted">
        {frozen
          ? t('Final edition, calculated from {n} open home and condo listings', { n: fmtNumber(ix.total) })
          : t('Calculated live from {n} open home and condo listings', { n: fmtNumber(ix.total) })} · {t('Prices in US dollars')}
      </p>

      {facts.length > 0 && (
        <section className="answer" aria-label={t('Key findings')}>
          <span className="answer__k">{t('Key findings this month')}</span>
          <ul className="index-facts">{facts.map((f) => <li key={f}>{f}</li>)}</ul>
        </section>
      )}

      <section className="section">
        <div className="section__head"><h2>{t('Price per m² by city')}</h2></div>
        <div className="prose__table">
          <table className="table">
            <thead><tr>
              <th>{t('City')}</th><th>{t('Price per m²')}</th><th>{t('In a year')}</th>
              <th>{t('Median sale price')}</th><th>{t('Median rent')}</th><th>{t('Listings')}</th>
            </tr></thead>
            <tbody>
              {ix.cities.map((c) => (
                <tr key={c.slug}>
                  <td><Link className="link-accent" href={lp(`/listings?deal=sale&island=${encodeURIComponent(c.name)}`)}>{c.name}</Link></td>
                  <td><b>{c.perM2 ? usd(c.perM2.value) : '—'}</b></td>
                  <td><Change v={c.perM2} t={t} /></td>
                  <td>{c.saleMedian ? usd(c.saleMedian.value) : '—'}</td>
                  <td>{c.rentMedian ? `${usd(c.rentMedian.value)}${t('/mo')}` : '—'}</td>
                  <td className="muted">{fmtNumber(c.saleCount + c.rentCount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="section" style={{ paddingTop: 0 }}>
        <div className="section__head">
          <h2>{t('Rent or buy: gross rental yield')}</h2>
          <p>{t('A year of median rent divided by the median sale price for homes of the same size. Before taxes, fees and empty months.')}</p>
        </div>
        <div className="prose__table">
          <table className="table">
            <thead><tr><th>{t('City')}</th><th>{t('Bedrooms')}</th><th>{t('Median sale price')}</th><th>{t('Median rent')}</th><th>{t('Gross yield')}</th></tr></thead>
            <tbody>
              {ix.cities.flatMap((c) => c.beds.filter((b) => b.sale || b.rent).map((b) => (
                <tr key={`${c.slug}-${b.beds}`}>
                  <td>{c.name}</td>
                  <td>{b.beds === 3 ? '3+' : b.beds === 0 ? t('Studio') : b.beds}</td>
                  <td>{b.sale ? usd(b.sale.value) : '—'}</td>
                  <td>{b.rent ? `${usd(b.rent.value)}${t('/mo')}` : '—'}</td>
                  <td><b>{b.yieldPct !== null ? `${b.yieldPct.toFixed(1)}%` : '—'}</b></td>
                </tr>
              )))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="section" style={{ paddingTop: 0 }}>
        <div className="section__head"><h2>{t('Areas by price per m²')}</h2></div>
        <div className="index-areas">
          {ix.cities.filter((c) => c.areas.length).map((c) => (
            <div key={c.slug}>
              <h3>{c.name}</h3>
              <ol className="index-areas__list">
                {c.areas.slice(0, 8).map((a) => (
                  <li key={a.name}>
                    <span>{a.name}</span>
                    <b>{usd(a.perM2.value)}</b>
                    <Change v={a.perM2} t={t} />
                  </li>
                ))}
              </ol>
            </div>
          ))}
        </div>
        {ix.rising.length > 0 && (
          <p className="small" style={{ marginTop: 16 }}>
            <b>{t('Fastest rising:')}</b> {ix.rising.map((a) => `${a.name} (${a.city}) +${a.perM2.change!.toFixed(1)}%`).join(', ')}
          </p>
        )}
      </section>

      <section className="section section--soft rounded">
        <div className="section__head">
          <h2>{t('For journalists')}</h2>
          <p>{t('The index is free to quote and republish. Please credit Hogarli and link to this page. The findings below are ready to paste.')}</p>
        </div>
        <CopyBox text={press} rows={Math.min(12, facts.length + 4)} label={t('Copy findings')} done={t('Copied')} />
        <p className="small" style={{ marginTop: 12 }}>
          <a className="link-accent" href={`${PATH}/data.csv`}>{t('Download the data (CSV)')}</a>
          {' · '}{t('Questions and custom data for your story:')} <Link className="link-accent" href={lp('/about')}>{t('contact the Hogarli team')}</Link>
        </p>
        <PressSubscribe />
      </section>

      {earlier.length > 0 && (
        <section className="section" style={{ paddingBottom: 0 }}>
          <div className="section__head"><h2>{t('Earlier editions')}</h2></div>
          <div className="chip-row">
            {earlier.map((m) => (
              <Link key={m} className="chip-btn" href={lp(`${INDEX_PATH}/${m.slice(0, 7)}`)}>{indexMonthLabel(m, lang)}</Link>
            ))}
          </div>
        </section>
      )}

      <section className="prose prose--flush">
        <h2>{t('How the index is calculated')}</h2>
        <ul>
          <li>{t('We take every open listing of a house or condo on Hogarli in the city. Land and commercial property are left out.')}</li>
          <li>{t('Each figure is a median, so a few luxury villas do not pull the number up. A group needs at least 3 listings to be shown.')}</li>
          <li>{t('Price per m² uses the living area given in the listing. Rents are monthly asking rents.')}</li>
          <li>{t('The change in a year compares the same listings’ prices today and twelve months ago, from our price history. It appears once enough history exists.')}</li>
          <li>{t('These are asking prices, not closed sales. Sale prices are rarely published in Honduras, so asking prices are the most current public signal.')}</li>
        </ul>
        <p className="small muted">
          {t('See also the')} <Link className="link-accent" href={lp('/market')}>{t('Roatán market report')}</Link> {t('with sourced figures on sales, closing costs and holiday rentals.')}
        </p>
      </section>
    </>
  );
}
