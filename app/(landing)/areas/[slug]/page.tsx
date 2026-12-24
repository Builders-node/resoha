import type { Metadata } from 'next';
import { catalogLink } from '@/lib/catalogPaths';
import { TITLE_LIMIT, localized } from '@/lib/seoMeta';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import Crumbs from '@/components/Crumbs';
import EverySubCard from '@/components/EverySubCard';
import LeadMagnetForm from '@/components/LeadMagnetForm';
import Faq from '@/components/Faq';
import { LpCta } from '@/components/LpLive';
import { liveStats } from '@/lib/lpLive';
import Icon from '@/components/Icon';
import JsonLd from '@/components/JsonLd';
import ListingCard from '@/components/ListingCard';
import Rich from '@/components/Rich';
import SourceList from '@/components/SourceList';
import { AREAS, areaBySlug, areaRegion } from '@/lib/content/areas';
import { regionByName } from '@/lib/regions';
import { MARKET_UPDATED } from '@/lib/content/market';
import { queryListings } from '@/lib/db';
import { AREA_CENTRES, fmtDate, nListings } from '@/lib/format';
import { makeT } from '@/lib/i18n';
import { getLang, getLp, getT } from '@/lib/i18n/server';
import { breadcrumbLd, faqLd, graph } from '@/lib/seo';
import { SITE_NAME, SITE_URL } from '@/lib/site';
import { getMoney } from '@/lib/currencyServer';

export const dynamicParams = false;
export const generateStaticParams = () => AREAS.map((a) => ({ slug: a.slug }));

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const a = areaBySlug((await params).slug);
  if (!a) return {};
  const t = await getT();
  const region = areaRegion(a);
  const long = a.name === region
    ? t('{area}: homes, condos & land for sale', { area: t(a.name) })
    : t('{area}, {region}: homes, condos & land for sale', { area: t(a.name), region });
  // «French Harbour & the central coast, Roatán: …» не влазить у сніпет — коротший варіант
  const title = long.length <= TITLE_LIMIT ? long : t('{area}, {region}: property for sale', { area: t(a.name), region });
  const description = `${t(a.summary)}${a.priceRange ? ` ${t('Typical prices: {range}.', { range: a.priceRange })}` : ''}`;
  return localized(`/areas/${a.slug}`, {
    title: `${title} | ${SITE_NAME}`,
    description,
    openGraph: { title, description, url: `/areas/${a.slug}`, type: 'website' },
  });
}

export default async function AreaPage({ params }: { params: Promise<{ slug: string }> }) {
  const lp = await getLp();
  const a = areaBySlug((await params).slug);
  if (!a) notFound();
  const lang = await getLang();
  const t = makeT(lang);
  const money = await getMoney();
  const name = t(a.name);

  const listings = await queryListings({ neighborhoods: a.neighborhoods });
  const sale = listings.filter((l) => l.deal === 'sale');
  const priced = sale.filter((l) => l.price > 0).map((l) => l.price);
  const from = priced.length ? Math.min(...priced) : null;
  const st = liveStats(listings);
  const region = areaRegion(a);
  const isCity = a.name === region;
  const department = regionByName(region)?.department ?? 'Islas de la Bahía';
  const centre = isCity ? regionByName(region)?.centre : AREA_CENTRES[a.neighborhoods[0]];
  const filterHref = `/listings?neighborhoods=${encodeURIComponent(a.neighborhoods.join(','))}`;

  const crumbs = [{ name: 'Home', path: '/' }, { name: 'Areas', path: '/areas' }, { name: a.name, path: `/areas/${a.slug}` }];
  const place = {
    '@type': 'Place',
    '@id': `${SITE_URL}/areas/${a.slug}#place`,
    name: isCity ? a.name : `${a.name}, ${region}`,
    description: a.summary,
    containedInPlace: { '@type': 'Place', name: isCity ? `${department}, Honduras` : `${region}, ${department}, Honduras` },
    ...(centre ? { geo: { '@type': 'GeoCoordinates', latitude: centre[0], longitude: centre[1] } } : {}),
  };
  const list = {
    '@type': 'ItemList',
    name: `Property listed in ${isCity ? a.name : `${a.name}, ${region}`}`,
    numberOfItems: listings.length,
    itemListElement: listings.slice(0, 12).map((l, i) => ({ '@type': 'ListItem', position: i + 1, url: `${SITE_URL}/listings/${l.id}`, name: l.title })),
  };
  // спершу райони того самого міста чи острова, потім інші міста
  const others = AREAS.filter((x) => x.slug !== a.slug)
    .sort((x, y) => Number(areaRegion(y) === region) - Number(areaRegion(x) === region));

  return (
    <>
    <div className="wrap page">
      <JsonLd data={graph(place, list, faqLd(a.faq), breadcrumbLd(crumbs))} />

      <h1>{isCity
        ? t('{area}: property and city guide', { area: name })
        : t('{area}, {region}: property and area guide', { area: name, region })}</h1>
      <section className="answer" aria-label={t('Summary')}>
        <span className="answer__k">{t('In short')}</span>
        <p>{t(a.summary)}</p>
      </section>

      <div className={`stats area-stats${st.medianHome !== null ? ' area-stats--4' : ''}`}>
        <div className="stat">
          <span className="muted small">{t('Typical prices')}</span>
          <b>{a.priceRange ?? t(a.priceNote ?? 'Too few sales')}</b>
          {a.priceSource && <span className="tiny muted">{t('Source:')} {a.priceSource.name}</span>}
        </div>
        <div className="stat">
          <span className="muted small">{t('On Hogarli now')}</span>
          <b>{nListings(listings.length, lang)}</b>
          <span className="tiny muted">{from !== null ? t('For sale from {price}', { price: money.amount(from) }) : t('Live count from our catalogue')}</span>
        </div>
        {st.medianHome !== null && (
          <div className="stat">
            <span className="muted small">{t('Median asking price')}</span>
            <b>{money.amount(st.medianHome)}</b>
            <span className="tiny muted">{t('{sale} for sale · {rent} for rent', { sale: st.sale, rent: st.rent })}</span>
          </div>
        )}
        <div className="stat stat--wide">
          <span className="muted small">{t('Best for')}</span>
          <b className="stat__text">{t(a.bestFor)}</b>
        </div>
      </div>

      <div className="page__cols">
        <div className="prose prose--flush">
          <h2>{t('About {area}', { area: name })}</h2>
          {a.intro.map((p) => <p key={p}><Rich text={t(p)} /></p>)}

          <h2>{t('Why buyers choose {area}', { area: name })}</h2>
          <ul>{a.highlights.map((h) => <li key={h}><Rich text={t(h)} /></li>)}</ul>

          <h2>{t('What to check before buying')}</h2>
          <ul>{a.considerations.map((h) => <li key={h}><Rich text={t(h)} /></li>)}</ul>

          {region === 'Roatán' && <LeadMagnetForm place="area" area={a.name === region ? '' : a.name} />}
          {region === 'Roatán' && <EverySubCard t={t} lang={lang} from={`area-${a.slug}`} />}
        </div>

        <aside className="panel page__aside">
          <h3>{t('Search {area}', { area: name })}</h3>
          <p className="small muted" style={{ margin: '6px 0 14px' }}>
            {t('Every listing on Hogarli links back to the agency that holds it.')}
          </p>
          <div className="page__aside-btns">
            <Link className="btn btn--orange btn--block" href={`${filterHref}&deal=sale`}>{t('Homes for sale')}</Link>
            <Link className="btn btn--ghost btn--block" href={`${filterHref}&deal=rent`}>{t('Rentals')}</Link>
            <Link className="btn btn--ghost btn--block" href={`${filterHref}&type=land`}>{t('Land & lots')}</Link>
          </div>
          {region === 'Roatán' && (
            <p className="tiny muted" style={{ marginTop: 14 }}>
              {t('Read next:')} <Link className="link-accent" href={lp('/guides/best-areas-to-live-in-roatan')}>{t('all areas compared')}</Link>
              {' · '}<Link className="link-accent" href={lp('/guides/is-roatan-safe')}>{t('is Roatán safe?')}</Link>
              {' · '}<Link className="link-accent" href={lp('/guides/cost-of-living-in-roatan')}>{t('cost of living')}</Link>
              {(a.slug === 'west-end' || a.slug === 'west-bay') && (
                <>{' · '}<Link className="link-accent" href={lp('/guides/west-end-vs-west-bay')}>{t('West End vs West Bay')}</Link></>
              )}
              {(a.slug === 'sandy-bay' || a.slug === 'french-harbour') && (
                <>{' · '}<Link className="link-accent" href={lp('/guides/sandy-bay-vs-french-harbour')}>{t('Sandy Bay vs French Harbour')}</Link></>
              )}
            </p>
          )}
        </aside>
      </div>

      <section className="section">
        <div className="section__head">
          <h2>{t('Listed in {area}', { area: name })}</h2>
          {listings.length > 0 && <Link className="btn btn--primary" href={filterHref}>{t('See all on the map')} <Icon name="arrowRight" size={18} /></Link>}
        </div>
        {listings.length > 0 ? (
          <div className="grid grid--4 grid--rail">
            {listings.slice(0, 8).map((l) => <ListingCard key={l.id} listing={l} />)}
          </div>
        ) : (
          <div className="panel empty">
            <p>{t('No listings in {area} yet. We are adding agencies every week.', { area: name })}</p>
            <Link className="btn btn--primary" href={lp(catalogLink({ deal: 'sale', island: region }))}>{t('Browse all of {region}', { region })}</Link>
          </div>
        )}
      </section>

      <section className="prose prose--flush lp-faq">
        <h2>{t('{area}: frequently asked questions', { area: name })}</h2>
        <Faq items={a.faq} open={a.faq.length} />
        {a.priceSource && (
          <>
            <h2>{t('Sources')}</h2>
            <SourceList sources={[a.priceSource]} />
          </>
        )}
        <p className="tiny muted">{t('Area information checked {date}. Listing counts update live.', { date: fmtDate(MARKET_UPDATED, lang) })}</p>
      </section>

      <section className="section">
        <div className="section__head lp-head2"><h2>{t('Other areas and cities')}</h2></div>
        <div className="chip-row">
          {others.map((o) => <Link key={o.slug} className="chip-btn" href={lp(`/areas/${o.slug}`)}>{t(o.name)}</Link>)}
        </div>
      </section>
      <Crumbs items={crumbs.map((c) => ({ ...c, name: t(c.name) }))} />
    </div>
    <LpCta
      title={t('See what is listed in {area}', { area: name })}
      text={t('Every home, condo and lot on the map, with the agency that holds it. Search for free and write to the agent directly.')}
      primary={{ href: `${filterHref}&deal=sale`, label: t('Homes for sale') }}
      secondary={{ href: '/areas', label: t('All areas') }}
      photo={a.slug.length}
    />
    </>
  );
}
