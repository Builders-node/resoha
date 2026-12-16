import Link from 'next/link';
import { catalogLink } from '@/lib/catalogPaths';
import CopyBox from '@/components/CopyBox';
import Icon from '@/components/Icon';
import IndexTrendChart, { type TrendSeries } from '@/components/IndexTrendChart';
import { LpMosaic } from '@/components/LpPhotos';
import PressSubscribe from '@/components/PressSubscribe';
import { USD_MONEY } from '@/lib/currency';
import { fmtNumber } from '@/lib/format';
import { intlLocale, makeT, type Lang, type T } from '@/lib/i18n';
import { getLp } from '@/lib/i18n/server';
import type { LpPhoto } from '@/lib/landingPhotos';
import { isMainCity, monthChange, priceIndexFindings, type CityIndex, type IndexValue, type PriceIndex } from '@/lib/priceIndex';
import { SITE_URL } from '@/lib/site';

const usd = USD_MONEY.amount;
export const INDEX_PATH = '/market/price-index';
export const indexMonthLabel = (iso: string, lang: Lang) =>
  new Date(iso).toLocaleDateString(intlLocale(lang), { month: 'long', year: 'numeric', timeZone: 'UTC' });
const shortMonth = (iso: string, lang: Lang) =>
  new Date(iso).toLocaleDateString(intlLocale(lang), { month: 'short', year: 'numeric', timeZone: 'UTC' });
/** Адреса випуску: поточний місяць — сам індекс, минулі — /market/price-index/2026-11 */
export const editionPath = (ix: PriceIndex) => (ix.kind === 'live' ? INDEX_PATH : `${INDEX_PATH}/${ix.month.slice(0, 7)}`);

/** Кольори ліній на графіку — палітра аналітики (DESIGN.md, «Чужие бренды»), у сталому порядку міст */
const SERIES = ['#2a78d6', '#eb6834', '#4a3aa7', '#0ca30c']; // = C.views, C.leads, C.visitors, C.good у AnalyticsPanel

function Pct({ v, title }: { v: number | null; title?: string }) {
  if (v === null) return <span className="ix-none">—</span>;
  const s = `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(1)}%`;
  return <span className={`pill ${v > 0 ? 'pill--on' : v < 0 ? 'pill--bad' : 'pill--off'}`} title={title}>{s}</span>;
}
const yoy = (v: IndexValue | null) => v?.change ?? null;

/** Розмітка Dataset для пошуковиків і AI: однакова для живого індексу й випуску за місяць */
export function indexDatasetLd(ix: PriceIndex, path: string) {
  return {
    '@type': 'Dataset',
    name: `Hogarli Price Index, ${indexMonthLabel(ix.month, 'en')}`,
    description: 'Monthly median asking prices per square metre, median rents and gross rental yields for homes and condos in Honduras (Roatán, San Pedro Sula, Tegucigalpa, La Ceiba and more), calculated from open listings on Hogarli.',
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

function CityTable({ cities, t, lp }: { cities: CityIndex[]; t: T; lp: (h: string) => string }) {
  return (
    <div className="ix-card">
      <table className="table ix-table">
        <thead><tr>
          <th>{t('City')}</th><th>{t('Price per m²')}</th><th>{t('vs last month')}</th><th>{t('In a year')}</th>
          <th>{t('Median sale price')}</th><th>{t('Median rent')}</th><th>{t('Listings')}</th>
        </tr></thead>
        <tbody>
          {cities.map((c) => (
            <tr key={c.slug}>
              <td><Link className="ix-city" href={lp(catalogLink({ deal: 'sale', island: c.name }))}>{c.name}</Link></td>
              <td data-label={t('Price per m²')}><b>{c.perM2 ? usd(c.perM2.value) : '—'}</b></td>
              <td data-label={t('vs last month')}><Pct v={monthChange(c)} /></td>
              <td data-label={t('In a year')}><Pct v={yoy(c.perM2)} /></td>
              <td data-label={t('Median sale price')}>{c.saleMedian ? usd(c.saleMedian.value) : '—'}</td>
              <td data-label={t('Median rent')}>{c.rentMedian ? `${usd(c.rentMedian.value)}${t('/mo')}` : '—'}</td>
              <td data-label={t('Listings')} className="ix-muted">{fmtNumber(c.saleCount + c.rentCount)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * «Індекс Hogarli»: поточний місяць наживо (/market/price-index) і кожен минулий місяць
 * (/market/price-index/2026-11) — одна верстка. `history` — усі випуски від найстаршого, `ix` — показаний.
 */
export default async function PriceIndexView({ ix, history, lang, photos }: {
  ix: PriceIndex; history: PriceIndex[]; lang: Lang; photos: LpPhoto[];
}) {
  const lp = await getLp();
  const t = makeT(lang);
  const PATH = editionPath(ix);
  const month = indexMonthLabel(ix.month, lang);
  const at = history.findIndex((h) => h.month.slice(0, 7) === ix.month.slice(0, 7));
  const prev = at > 0 ? history[at - 1] : null;
  const prevLabel = prev ? indexMonthLabel(prev.month, lang) : undefined;
  const main = ix.cities.filter(isMainCity).sort((a, b) => (b.saleCount + b.rentCount) - (a.saleCount + a.rentCount));
  const small = ix.cities.filter((c) => !isMainCity(c));
  const facts = priceIndexFindings(ix.cities, t, usd, prev, prevLabel);
  const cite = t('Source: Hogarli Price Index, {month} ({url}).', { month, url: `${SITE_URL.replace(/^https?:\/\//, '')}${PATH}` });
  const press = [t('Hogarli Price Index, {month}', { month }), '', ...facts.map((f) => `• ${f}`), '', cite].join('\n');

  // Графік: від найстаршого випуску до показаного, лише головні міста цього місяця
  const span = history.slice(0, at + 1);
  const trend: TrendSeries[] = main.filter((c) => c.perM2).slice(0, SERIES.length).map((c, i) => ({
    name: c.name, color: SERIES[i],
    values: span.map((h) => h.cities.find((x) => x.slug === c.slug)?.perM2?.value ?? null),
  }));
  const rebuilt = span.filter((h) => h.kind === 'rebuilt').map((h) => indexMonthLabel(h.month, lang));

  const next = new Date(ix.month);
  next.setUTCMonth(next.getUTCMonth() + 1);
  const status = ix.kind === 'live'
    ? t('Live edition · {n} open home and condo listings · updated daily', { n: fmtNumber(ix.total) })
    : ix.kind === 'rebuilt'
      ? t('Rebuilt from price history · {n} listings that were on Hogarli at the end of {month}', { n: fmtNumber(ix.total), month })
      : t('Final edition · frozen on {date} from {n} listings', {
        n: fmtNumber(ix.total), date: next.toLocaleDateString(intlLocale(lang), { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }),
      });
  const top = main.find((c) => c.perM2);
  const bestYield = main.flatMap((c) => c.beds.filter((b) => b.yieldPct !== null).map((b) => ({ c, b })))
    .sort((a, b) => b.b.yieldPct! - a.b.yieldPct!)[0];
  const bedLabel = (b: number) => (b === 3 ? t('3+ bedrooms') : b === 0 ? t('Studio') : b === 1 ? t('1 bedroom') : t('{n} bedrooms', { n: b }));

  return (
    <div className="ix">
      <header className="lp-hero ix-hero">
        <span className="hero__eyebrow">{t('Hogarli Price Index')}</span>
        <h1>{t('Property prices in Honduras, {month}', { month })}</h1>
        <p className="lp-hero__lead">{t('Median asking prices per m², rents and rental yields in every city on Hogarli, month by month. Free to quote with a link.')}</p>
        <p className="ix-hero__status"><Icon name={ix.kind === 'live' ? 'refresh' : 'calendar'} size={16} /><span>{status} · {t('Prices in US dollars')}</span></p>
        <div className="hero__cta">
          <a className="btn btn--primary btn--lg" href={`${PATH}/data.csv`}><span className="lp-ar"><Icon name="download" size={16} /></span>{t('Download the data')}</a>
          <a className="btn btn--ghost btn--lg" href="#press">{t('Get it by email')}</a>
        </div>
      </header>

      {history.length > 1 && (
        <nav className="crm-tabs ix-tabs" aria-label={t('Editions')}>
          {[...history].reverse().map((h) => {
            const on = h.month.slice(0, 7) === ix.month.slice(0, 7);
            return (
              <Link key={h.month} className={`crm-tab${on ? ' is-on' : ''}`} aria-current={on ? 'page' : undefined} href={lp(editionPath(h))}>
                {indexMonthLabel(h.month, lang)}{h.kind === 'live' && <span className="crm-tab__n">{t('live')}</span>}
              </Link>
            );
          })}
        </nav>
      )}

      <LpMosaic photos={photos} lp={lp} eager={false} notes={[
        ...(top ? [{ icon: 'area', title: t('{v} per m² in {city}', { v: usd(top.perM2!.value), city: top.name }), text: t('Median asking price, {month}', { month }) }] : []),
        ...(bestYield ? [{ icon: 'trendUp', title: t('{pct}% gross yield', { pct: bestYield.b.yieldPct!.toFixed(1) }), text: `${bedLabel(bestYield.b.beds)} · ${bestYield.c.name}` }] : []),
      ]} />

      {main.length > 0 && (
        <section className="ix-kpis" aria-label={t('Price per m² by city')}>
          {main.filter((c) => c.perM2).slice(0, 4).map((c) => (
            <div key={c.slug} className="ix-kpi">
              <span className="ix-kpi__l">{c.name}</span>
              <b>{usd(c.perM2!.value)}<span className="unit">/m²</span></b>
              <span className="ix-kpi__d">
                <Pct v={monthChange(c)} />
                <span>{prev ? t('same listings vs {month}', { month: shortMonth(prev.month, lang) }) : t('first month on record')}</span>
              </span>
              <span className="ix-kpi__n">{t('{n} listings', { n: fmtNumber(c.saleCount + c.rentCount) })}{c.saleMedian ? ` · ${t('median {v}', { v: usd(c.saleMedian.value) })}` : ''}</span>
            </div>
          ))}
        </section>
      )}

      {facts.length > 0 && (
        <section className="answer ix-facts" aria-label={t('Key findings')}>
          <span className="answer__k">{t('Key findings this month')}</span>
          <ul className="index-facts">{facts.map((f) => <li key={f}>{f}</li>)}</ul>
        </section>
      )}

      {trend.length > 0 && (
        <section className="section">
          <div className="section__head lp-head2">
            <h2>{t('Price per m², month by month')}</h2>
            <p>{t('Median asking price per square metre of all homes and condos open in each main city at the end of every month. When many new listings arrive, the line moves with the mix of homes, not only with prices.')}</p>
          </div>
          <div className="ix-card ix-card--chart">
            {span.length > 1
              ? <IndexTrendChart months={span.map((h) => shortMonth(h.month, lang))} series={trend} locale={intlLocale(lang)}
                label={t('Line chart of the median asking price per m² by city, {from} to {to}', { from: indexMonthLabel(span[0].month, lang), to: month })} />
              : <p className="ix-muted">{t('This is the first month on record. The chart fills in as each month closes.')}</p>}
            {rebuilt.length > 0 && (
              <p className="ix-note"><Icon name="info" size={16} />{t('{months}: rebuilt from our price history, from the listings that were on Hogarli at the end of each month. Listings removed since then are not counted.', { months: rebuilt.join(', ') })}</p>
            )}
            <details className="ix-numbers">
              <summary>{t('Show numbers')}</summary>
              <div className="ix-numbers__wrap">
                <table className="table ix-table">
                  <thead><tr><th>{t('Month')}</th>{trend.map((s) => <th key={s.name}>{s.name}</th>)}</tr></thead>
                  <tbody>
                    {[...span].reverse().map((h) => (
                      <tr key={h.month}>
                        <td><Link className="ix-city" href={lp(editionPath(h))}>{indexMonthLabel(h.month, lang)}</Link></td>
                        {trend.map((s) => {
                          const v = h.cities.find((x) => x.name === s.name)?.perM2?.value;
                          return <td key={s.name} data-label={s.name}>{v ? usd(v) : '—'}</td>;
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          </div>
        </section>
      )}

      <section className="section">
        <div className="section__head lp-head2">
          <h2>{t('Prices by city')}</h2>
          <p>{t('Cities with at least 10 open listings. The change columns compare the same listings then and now, so a wave of new, cheaper homes does not read as a price drop.')}</p>
        </div>
        <CityTable cities={main} t={t} lp={lp} />
        {small.length > 0 && (
          <details className="ix-more">
            <summary>{t('Smaller markets: {n} more cities with fewer than 10 listings', { n: small.length })}</summary>
            <CityTable cities={small} t={t} lp={lp} />
          </details>
        )}
      </section>

      {main.some((c) => c.beds.some((b) => b.yieldPct !== null)) && (
        <section className="section">
          <div className="section__head lp-head2">
            <h2>{t('Rent or buy: gross rental yield')}</h2>
            <p>{t('A year of median rent divided by the median sale price for homes of the same size. Before taxes, fees and empty months.')}</p>
          </div>
          <div className="ix-card">
            <table className="table ix-table ix-yield">
              <thead><tr><th>{t('City')}</th>{[0, 1, 2, 3].map((b) => <th key={b}>{bedLabel(b)}</th>)}</tr></thead>
              <tbody>
                {main.filter((c) => c.beds.some((b) => b.sale || b.rent)).map((c) => (
                  <tr key={c.slug}>
                    <td><b>{c.name}</b></td>
                    {c.beds.map((b) => (
                      <td key={b.beds} data-label={bedLabel(b.beds)}>
                        <b className={b.yieldPct === null ? 'ix-none' : ''}>{b.yieldPct !== null ? `${b.yieldPct.toFixed(1)}%` : '—'}</b>
                        {(b.sale || b.rent) && !(b.sale && b.rent && b.yieldPct === null) && (
                          <span className="ix-yield__sub">
                            {b.rent ? `${usd(b.rent.value)}${t('/mo')}` : t('no rents')} · {b.sale ? usd(b.sale.value) : t('no sales')}
                          </span>
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {main.some((c) => c.areas.length) && (
        <section className="section">
          <div className="section__head lp-head2">
            <h2>{t('Areas by price per m²')}</h2>
            <p>{t('The most expensive areas of each city first. An area needs at least 3 listings with a size.')}</p>
          </div>
          <div className="ix-areas">
            {main.filter((c) => c.areas.length).map((c) => (
              <div key={c.slug} className="ix-area">
                <h3>{c.name}</h3>
                <ol>
                  {c.areas.slice(0, 6).map((a, i) => (
                    <li key={a.name}>
                      <span className="ix-area__n">{i + 1}</span>
                      <span className="ix-area__name">{a.name}</span>
                      <b>{usd(a.perM2.value)}</b>
                    </li>
                  ))}
                </ol>
              </div>
            ))}
          </div>
          {ix.rising.length > 0 && (
            <p className="ix-note"><Icon name="trendUp" size={16} /><b>{t('Fastest rising:')}</b> {ix.rising.map((a) => `${a.name} (${a.city}) +${a.perM2.change!.toFixed(1)}%`).join(', ')}</p>
          )}
        </section>
      )}

      <section id="press" className="section section--soft rounded ix-press">
        <div className="section__head lp-head2">
          <h2>{t('For journalists')}</h2>
          <p>{t('The index is free to quote and republish. Please credit Hogarli and link to this page. The findings below are ready to paste.')}</p>
        </div>
        <div className="ix-press__grid">
          <div>
            <CopyBox text={press} rows={Math.min(12, facts.length + 4)} label={t('Copy findings')} done={t('Copied')} />
            <p className="ix-press__links">
              <a className="link-under" href={`${PATH}/data.csv`}>{t('Download the data (CSV)')}</a>
              <Link className="link-under" href={lp('/press')}>{t('Press kit')}</Link>
              <Link className="link-under" href={lp('/about')}>{t('Contact the Hogarli team')}</Link>
            </p>
          </div>
          <PressSubscribe />
        </div>
      </section>

      <section className="section ix-method">
        <div className="section__head lp-head2"><h2>{t('How the index is calculated')}</h2></div>
        <div className="ix-method__grid">
          {[
            ['home', t('Homes only'), t('Every open listing of a house or condo on Hogarli in the city. Land and commercial property are left out.')],
            ['chart', t('Medians, not averages'), t('A few luxury villas do not pull the number up. A group needs at least 3 listings to be shown.')],
            ['area', t('Per square metre'), t('Price per m² uses the living area given in the listing. Rents are monthly asking rents.')],
            ['calendar', t('Month by month'), t('Each month closes on the 1st and its edition is frozen. Earlier months are rebuilt from our price history.')],
            ['tag', t('Asking prices'), t('These are asking prices, not closed sales. Sale prices are rarely published in Honduras, so asking prices are the most current public signal.')],
            ['trendUp', t('Same-listing changes'), t('Changes over a month and a year compare the prices of the same listings then and now, so new homes coming online do not move them. The year column appears once enough history exists.')],
          ].map(([icon, title, text]) => (
            <div key={title} className="lp-card ix-method__card">
              <span className="lp-ico"><Icon name={icon} size={20} /></span>
              <h3>{title}</h3>
              <p>{text}</p>
            </div>
          ))}
        </div>
        <p className="ix-note">
          <Icon name="info" size={16} />{t('See also the')} <Link className="link-under" href={lp('/market')}>{t('Roatán market report')}</Link> {t('with sourced figures on sales, closing costs and holiday rentals.')}
        </p>
      </section>
    </div>
  );
}
