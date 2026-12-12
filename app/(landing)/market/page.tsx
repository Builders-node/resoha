import type { Metadata } from 'next';
import { localized } from '@/lib/seoMeta';
import Link from 'next/link';
import Crumbs from '@/components/Crumbs';
import JsonLd from '@/components/JsonLd';
import SourceList from '@/components/SourceList';
import { areaForNeighborhood } from '@/lib/content/areas';
import { DIRECT_FLIGHTS, MARKET_FACTS, MARKET_UPDATED } from '@/lib/content/market';
import { queryListings, ALL_LISTINGS } from '@/lib/db';
import { fmtDate, fmtNumber } from '@/lib/format';
import { makeT } from '@/lib/i18n';
import { getLang, getLp, getT } from '@/lib/i18n/server';
import { breadcrumbLd, graph } from '@/lib/seo';
import { SITE_NAME, SITE_URL } from '@/lib/site';
import { getMoney } from '@/lib/currencyServer';
import Icon from '@/components/Icon';
import OptImg from '@/components/OptImg';
import { LpMosaic, LpRail } from '@/components/LpPhotos';
import { landingPhotos, type LpPhoto as Photo } from '@/lib/landingPhotos';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return localized('/market', {
    title: `${t('Roatán real-estate market 2026: prices, sales and rentals')} | ${SITE_NAME}`,
    description: t('Roatán property market in numbers: about 340 homes for sale, a median sold price near $354K, ten months to sell, 3–7% closing costs and 43% holiday-rental occupancy. Sourced and updated.'),
  });
}

const median = (xs: number[]) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
};

export default async function MarketPage() {
  const lp = await getLp();
  const lang = await getLang();
  const t = makeT(lang);
  const money = await getMoney();
  const [all, photos] = await Promise.all([queryListings({}, ALL_LISTINGS), landingPhotos()]);
  const sale = all.filter((l) => l.deal === 'sale');
  // «On Hogarli right now» — только Роатан: страница про остров, а каталог теперь вся Гондурас (импорт RE/MAX).
  const roatan = all.filter((l) => l.island === 'Roatán');
  const roatanSaleAll = roatan.filter((l) => l.deal === 'sale');
  const roatanHomes = roatanSaleAll.filter((l) => l.type !== 'land');
  const byArea = new Map<string, number>();
  roatan.forEach((l) => { if (l.neighborhood) byArea.set(l.neighborhood, (byArea.get(l.neighborhood) ?? 0) + 1); });
  // Фото — только настоящие: объявления и ЖК Роатана (страница про Роатан), остальное — запасом.
  const isRoatan = (p: string) => p.includes('Roatán');
  const devs = [...photos.developments.filter((p) => isRoatan(p.place)), ...photos.developments.filter((p) => !isRoatan(p.place))];
  const toPhoto = (l: (typeof all)[number]): Photo | null => (l.photos?.[0]
    ? { src: l.photos[0], title: l.title, place: [l.neighborhood, l.island].filter(Boolean).join(', '), href: `/listings/${l.id}` }
    : null);
  // Разнообразие: по одному объявлению на ЖК (квартиры одного проекта — почти одинаковые фото), районы по кругу.
  const diverse = (rows: typeof all, skip: string[] = []) => {
    const seen = new Set<string>(skip.map((x) => x.toLowerCase()));
    const groups = new Map<string, typeof all>();
    rows.forEach((l) => {
      if (!l.photos?.[0]) return;
      // ключи проекта: ЖК и название до « · » («Duna Tower · Unit 603»); у квартир одного проекта почти одинаковые фото
      const keys = [l.developmentId, l.title.includes(' · ') ? l.title.split(' · ')[0].trim().toLowerCase() : null].filter(Boolean) as string[];
      if (keys.some((k) => seen.has(k))) return;
      keys.forEach((k) => seen.add(k));
      groups.set(l.neighborhood, [...(groups.get(l.neighborhood) ?? []), l]);
    });
    const out: typeof all = [];
    const lists = [...groups.values()];
    for (let i = 0; lists.some((g) => g.length > i); i++) lists.forEach((g) => { if (g[i]) out.push(g[i]); });
    return out;
  };
  const roatanSale = diverse(sale.filter((l) => l.island === 'Roatán' && l.type !== 'land'), devs.slice(0, 3).map((d) => d.title)).map(toPhoto).filter((p): p is Photo => !!p);
  const mosaic = [devs[0] ?? roatanSale[3], roatanSale[0], devs[1] ?? roatanSale[4], roatanSale[1], devs[2] ?? roatanSale[2]].filter(Boolean) as Photo[];
  const used = new Set(mosaic.map((p) => p.src));
  const forSale = roatanSale.filter((p) => !used.has(p.src)).slice(0, 10);
  forSale.forEach((p) => used.add(p.src));
  // Районы: одно фото на район (первое объявление с фото), подпись — число объявлений.
  const areaCover = new Map<string, string>();
  // Сначала фото из нашего хранилища: чужие хотлинки (encuentra24) иногда не отдаются, и плитка остаётся тёмной.
  const ownHosted = (src: string) => src.includes('/storage/v1/object/public/');
  const areaPool = diverse(roatan);
  [...areaPool.filter((l) => ownHosted(l.photos[0])), ...areaPool.filter((l) => !ownHosted(l.photos[0]))]
    .forEach((l) => { if (!areaCover.has(l.neighborhood) && !used.has(l.photos[0])) areaCover.set(l.neighborhood, l.photos[0]); });
  const areaHref = (name: string) => {
    const area = areaForNeighborhood(name);
    return area ? `/areas/${area.slug}` : `/listings?neighborhoods=${encodeURIComponent(name)}`;
  };
  // Коротко: до 6 районов с фото и хотя бы 2 объявлениями; районы без фото — чипами, но только от 3 объявлений и не больше 6.
  const areasSorted = [...byArea.entries()].sort((a, b) => b[1] - a[1]);
  const areaCards: Photo[] = areasSorted.filter(([name, n]) => n >= 2 && areaCover.has(name)).slice(0, 6).map(([name, n]) => ({
    src: areaCover.get(name)!, title: name, place: t('{n} listings', { n: fmtNumber(n) }), href: areaHref(name),
  }));
  const carded = new Set(areaCards.map((a) => a.title));
  const areaRest = areasSorted.filter(([name, n]) => n >= 3 && !carded.has(name)).slice(0, 6);
  // Фото к «What this means for buyers» и к призыву — сначала Роатан (страница про него), потом остальное.
  const spare = [...devs.filter((p) => isRoatan(p.place)), ...roatanSale, ...devs, ...photos.listings]
    .filter((p, i, xs) => !used.has(p.src) && xs.findIndex((x) => x.src === p.src) === i);
  const ctaPhoto = spare[0];
  const crumbs = [{ name: 'Home', path: '/' }, { name: 'Market report', path: '/market' }];

  return (
    <>
    <div className="wrap page">
      <JsonLd data={graph(breadcrumbLd(crumbs), {
        '@type': 'Dataset',
        name: 'Roatán real-estate market key figures',
        description: 'Key figures on Roatán’s property market: inventory, sales, prices, closing costs, taxes and short-term rentals, each with its source.',
        url: `${SITE_URL}/market`,
        dateModified: MARKET_UPDATED,
        spatialCoverage: { '@type': 'Place', name: 'Roatán, Islas de la Bahía, Honduras' },
        creator: { '@id': `${SITE_URL}/#organization` },
        isAccessibleForFree: true,
        variableMeasured: MARKET_FACTS.map((f) => ({ '@type': 'PropertyValue', name: f.label, value: f.value, description: f.note })),
        citation: [...new Set(MARKET_FACTS.map((f) => f.source.url))],
      })} />

      <header className="lp-hero ix-hero">
        <span className="hero__eyebrow">{t('Market report')}</span>
        <h1>{t('Roatán real-estate market report')}</h1>
        <p className="lp-hero__lead">{t('How many homes are for sale, what they sell for, how long it takes and what buying costs, with a source for every number.')}</p>
        <p className="ix-hero__status"><Icon name="calendar" size={16} />{t('Figures checked')} <time dateTime={MARKET_UPDATED}>{fmtDate(MARKET_UPDATED, lang)}</time> · {t('Hogarli catalogue counts update live')}</p>
        <div className="hero__cta">
          <Link className="btn btn--primary btn--lg" href={lp('/listings?deal=sale&island=Roat%C3%A1n')}><span className="lp-ar"><Icon name="arrowRight" size={16} /></span>{t('See homes for sale')}</Link>
          <Link className="btn btn--ghost btn--lg" href={lp('/market/price-index')}>{t('Hogarli Price Index')}</Link>
        </div>
      </header>

      <LpMosaic photos={mosaic} lp={lp} notes={[
        { icon: 'home', title: t('About 340 homes for sale'), text: t('Roatán, May 2026') },
        { icon: 'clock', title: t('About ten months to sell'), text: t('Median sold price near $354K') },
      ]} />

      <section className="ix-kpis" aria-label={t('Key figures')}>
        {[
          { l: t('Homes for sale'), v: '≈ 340', n: t('May 2026'), s: MARKET_FACTS[0].source },
          { l: t('Time to sell'), v: t('≈ 10 months'), n: t('9 sales closed in May 2026'), s: MARKET_FACTS[2].source },
          { l: t('Median sold price'), v: '≈ $354K', n: t('Asking ≈ $475K · buyers negotiate 5–9%'), s: MARKET_FACTS[3].source },
          { l: t('Holiday-rental occupancy'), v: '43%', n: t('$209 a night on average'), s: MARKET_FACTS[11].source },
        ].map((k) => (
          <div key={k.l} className="ix-kpi">
            <span className="ix-kpi__l">{k.l}</span>
            <b>{k.v}</b>
            <span className="ix-kpi__n">{k.n}</span>
            <a className="ix-kpi__src" href={k.s.url} target="_blank" rel="noopener">{t('Source: {name}', { name: k.s.name })}</a>
          </div>
        ))}
      </section>

      <section className="answer ix-facts" aria-label={t('Summary')}>
        <span className="answer__k">{t('The market in one paragraph')}</span>
        <p>
          {t('Roatán is a slow buyer’s market. About 340 homes were for sale in May 2026 and only 9 sold that month, with homes taking around ten months to sell. The median asking price was about $475,000 against a median sold price near $354,000, and buyers typically negotiate 5–9% off. Prices are rising about 6% a year in US dollars. Holiday rentals are consolidating: listings fell by half in a year while occupancy held at 43%.')}
        </p>
      </section>

      <section className="section">
        <div className="section__head lp-head2">
          <h2>{t('Key figures')}</h2>
          <p>{t('Every number with the source it comes from. Click a source to check it.')}</p>
        </div>
        <div className="ix-card">
          <table className="table ix-table mkt-table">
            <thead><tr><th>{t('Metric')}</th><th>{t('Value')}</th><th>{t('Source')}</th></tr></thead>
            <tbody>
              {MARKET_FACTS.map((f) => (
                <tr key={f.label}>
                  <td>{t(f.label)}{f.note && <span className="ix-muted"> · {t(f.note)}</span>}</td>
                  <td data-label={t('Value')}><b>{t(f.value)}</b></td>
                  <td data-label={t('Source')}><a className="link-under" href={f.source.url} target="_blank" rel="noopener">{f.source.name}</a></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="ix-note"><Icon name="plane" size={16} />{t('Direct flights to Roatán (RTB):')} {DIRECT_FLIGHTS.join(', ')}.</p>
      </section>

      <section className="section section--soft rounded mkt-live">
        <div className="section__head lp-head2 lp-head2--row">
          <div>
            <h2>{t('On Hogarli right now')}</h2>
            <p>{t('Live counts of Roatán listings in our own catalogue. They grow as island agencies join.')}</p>
          </div>
          <Link className="btn btn--ghost" href={lp('/market/price-index')}>{t('Prices by month')}</Link>
        </div>
        <div className="ix-kpis">
          <div className="ix-kpi"><span className="ix-kpi__l">{t('Active listings')}</span><b>{fmtNumber(roatan.length)}</b></div>
          <div className="ix-kpi"><span className="ix-kpi__l">{t('For sale')}</span><b>{fmtNumber(roatanSaleAll.length)}</b></div>
          <div className="ix-kpi"><span className="ix-kpi__l">{t('For rent')}</span><b>{fmtNumber(roatan.length - roatanSaleAll.length)}</b></div>
          <div className="ix-kpi"><span className="ix-kpi__l">{t('Median home asking price')}</span>
            <b>{median(roatanHomes.map((l) => l.price)) !== null ? money.amount(median(roatanHomes.map((l) => l.price))!) : '—'}</b></div>
        </div>
        {areaCards.length > 0 && (
          <>
            <h3 className="mkt-sub">{t('Areas on Hogarli')}</h3>
            <LpRail photos={areaCards} lp={lp} />
          </>
        )}
        {areaRest.length > 0 && (
          <div className="chip-row">
            {areaRest.map(([name, n]) => (
              <Link key={name} className="chip-btn" href={areaHref(name)}>{name} · {n}</Link>
            ))}
            <Link className="chip-btn" href={lp('/areas')}>{t('All areas')} <Icon name="arrowRight" size={16} /></Link>
          </div>
        )}
      </section>

      {forSale.length > 0 && (
        <section className="section">
          <div className="section__head lp-head2 lp-head2--row">
            <h2>{t('Homes for sale in Roatán')} <span className="lp-hl">{t('right now')}</span></h2>
            <Link className="btn btn--ghost" href={lp('/listings?deal=sale&island=Roat%C3%A1n')}>{t('See all listings')}</Link>
          </div>
          <LpRail photos={forSale} lp={lp} />
        </section>
      )}

      <section className="section">
        <div className="section__head lp-head2"><h2>{t('What this means for buyers')}</h2></div>
        <div className="mkt-tips">
          <div className="lp-card ix-method__card">
            <span className="lp-ico"><Icon name="clock" size={20} /></span>
            <h3>{t('You have time and leverage.')}</h3>
            <p>{t('With roughly 340 homes on the market and single-digit monthly sales, there is no need to rush or to pay the asking price.')}</p>
          </div>
          <div className="lp-card ix-method__card">
            <span className="lp-ico"><Icon name="shield" size={20} /></span>
            <h3>{t('Due diligence matters more than speed.')}</h3>
            <p>{t('There is no MLS and agents need no licence, so verify the title and the seller. See')} <Link className="link-under" href={lp('/guides/how-to-check-land-title-in-roatan')}>{t('how to check a land title')}</Link>.</p>
          </div>
          <div className="lp-card ix-method__card">
            <span className="lp-ico"><Icon name="tag" size={20} /></span>
            <h3>{t('Budget beyond the price.')}</h3>
            <p>{t('Add 3–7% for closing costs; see')} <Link className="link-under" href={lp('/guides/roatan-closing-costs')}>{t('Roatán closing costs')}</Link>.</p>
          </div>
          <div className="lp-card ix-method__card">
            <span className="lp-ico"><Icon name="chart" size={20} /></span>
            <h3>{t('Rental numbers need to be real.')}</h3>
            <p>{t('Use island-wide occupancy and rates, not brochure projections; see')} <Link className="link-under" href={lp('/guides/roatan-rental-income')}>{t('Roatán rental income')}</Link>.</p>
          </div>
        </div>
      </section>

      <section className="section mkt-sources">
        <div className="section__head lp-head2">
          <h2>{t('Sources')}</h2>
          <p>{t('Journalists and researchers are welcome to cite this page. Please link to {url}.', { url: `${SITE_URL}/market` })}</p>
        </div>
        <SourceList sources={MARKET_FACTS.map((f) => f.source)} />
        <p className="ix-note">
          <Icon name="info" size={16} /><Link className="link-under" href={lp('/market/price-index')}>{t('Hogarli Price Index')}</Link>: {t('monthly prices per m², rents and yields in Roatán, San Pedro Sula and Tegucigalpa.')}
        </p>
      </section>
      <Crumbs items={crumbs.map((c) => ({ ...c, name: t(c.name) }))} />
    </div>

    <section className={`lp-cta${ctaPhoto ? ' lp-cta--photo' : ''}`}>
      {ctaPhoto && <span className="lp-cta__bg" aria-hidden="true"><OptImg src={ctaPhoto.src} alt="" sizes="100vw" /></span>}
      <div className="lp-wrap lp-cta__in">
        <div>
          <h2>{t('See what is on the market in Roatán')}</h2>
          <p>{t('Every listing on Hogarli links back to the agency that holds it. Search for free and write to the agent directly.')}</p>
        </div>
        <div className="lp-cta__btns">
          <Link className="btn btn--orange btn--lg" href={lp('/listings?deal=sale&island=Roat%C3%A1n')}>
            <span className="lp-ar"><Icon name="arrowRight" size={16} /></span>{t('Browse listings')}
          </Link>
          <Link className="btn btn--lg lp-cta__ghost" href={lp('/market/price-index')}>{t('Hogarli Price Index')}</Link>
        </div>
      </div>
    </section>
    </>
  );
}
