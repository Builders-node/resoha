import type { Metadata } from 'next';
import { localized } from '@/lib/seoMeta';
import Link from 'next/link';
import Crumbs from '@/components/Crumbs';
import Icon from '@/components/Icon';
import JsonLd from '@/components/JsonLd';
import { AREAS, areaRegion } from '@/lib/content/areas';
import { REGIONS } from '@/lib/regions';
import Faq from '@/components/Faq';
import { LpMosaic } from '@/components/LpPhotos';
import { LpCta, LpLive } from '@/components/LpLive';
import { getMoney } from '@/lib/currencyServer';
import { fmtNumber, nListings } from '@/lib/format';
import { landingPhotos } from '@/lib/landingPhotos';
import { byCity, liveStats, openListings } from '@/lib/lpLive';
import { makeT } from '@/lib/i18n';
import { getLang, getLp, getT } from '@/lib/i18n/server';
import { breadcrumbLd, faqLd, graph } from '@/lib/seo';
import { SITE_NAME, SITE_URL } from '@/lib/site';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return localized('/areas', {
    title: `${t('Areas of Roatán, San Pedro Sula and Tegucigalpa: where to buy')} | ${SITE_NAME}`,
    description: t('Compare the areas of Roatán, San Pedro Sula and Tegucigalpa: typical prices, who each area suits and the homes, condos and land listed there now.'),
  });
}

const LEAD: Record<string, string> = {
  'Roatán': 'Roatán is about 77 km (48 miles) long and less than 8 km wide, and prices fall from the beaches of the west to the quiet, land-rich east. Pick an area to see typical prices, what it is like to live there and what is listed now.',
  'San Pedro Sula': 'The business capital of Honduras, in the Sula Valley: gated colonias, apartment towers and commercial property near the busiest airport in the country.',
  'Tegucigalpa': 'The capital, in a cool mountain valley: apartment towers in the south-east colonias, family homes in the hills and colonial towns on the road east.',
  'La Ceiba': 'A Caribbean port city at the foot of Pico Bonito: family homes in gated residenciales, an airport with flights to the Bay Islands and ferries to Roatán and Utila.',
};

const FAQ = [
  { q: 'Which area of Roatán is best to buy in?', a: 'It depends on what you want. West Bay and West End have the beaches, restaurants and holiday-rental demand, and the highest prices. Sandy Bay and Flowers Bay are quieter and cheaper. French Harbour and Coxen Hole are where islanders work and shop. The east (Oak Ridge, Punta Gorda, Camp Bay) has the most land and the lowest prices. Compare them in [the best areas to live in Roatán](/guides/best-areas-to-live-in-roatan).' },
  { q: 'Where is property cheapest in Honduras?', a: 'Outside the tourist zones. On Roatán prices fall from west to east; on the mainland, houses in San Pedro Sula and Tegucigalpa cost far less per m² than beachfront on the Bay Islands. See prices by city in the [Hogarli Price Index](/market/price-index).' },
  { q: 'Is San Pedro Sula or Tegucigalpa better for buying?', a: 'San Pedro Sula is the business capital, flat and hot, with gated colonias close to the main airport. Tegucigalpa is the capital, cooler and hilly, with apartment towers in the south-east. Read [buying in San Pedro Sula](/guides/buying-property-in-san-pedro-sula) and [buying in Tegucigalpa](/guides/buying-property-in-tegucigalpa).' },
  { q: 'Where do the prices on this page come from?', a: 'Typical price ranges come from the sources named on each area page. Listing counts and median asking prices are live counts from the Hogarli catalogue; asking prices are not sold prices.' },
  { q: 'Can foreigners buy in every area?', a: 'Yes, with limits: a foreign individual can own up to 3,000 m² in a coastal or border zone such as the Bay Islands; more land needs a Honduran company. See [can foreigners buy property](/guides/can-foreigners-buy-property-in-roatan).' },
];

export default async function AreasPage() {
  const lp = await getLp();
  const lang = await getLang();
  const t = makeT(lang);
  const [all, photos, money] = await Promise.all([openListings(), landingPhotos(), getMoney()]);
  const cities = byCity(all).slice(0, 8).map(([name, rows]) => ({ name, s: liveStats(rows) }));
  const crumbs = [{ name: 'Home', path: '/' }, { name: 'Areas', path: '/areas' }];
  // міста без сторінки району — посиланнями на їхні оголошення, найбільші спершу
  const towns = REGIONS.filter((r) => !AREAS.some((a) => areaRegion(a) === r.name))
    .map((r) => ({ r, n: all.filter((l) => l.island === r.name).length }))
    .sort((a, b) => b.n - a.n || a.r.name.localeCompare(b.r.name));
  return (
    <>
    <div className="wrap page">
      <JsonLd data={graph(breadcrumbLd(crumbs), faqLd(FAQ), {
        '@type': 'ItemList',
        name: 'Areas of Roatán, San Pedro Sula and Tegucigalpa',
        itemListElement: AREAS.map((a, i) => ({ '@type': 'ListItem', position: i + 1, url: `${SITE_URL}/areas/${a.slug}`, name: a.name })),
      })} />
      <header className="lp-hero ix-hero">
        <span className="hero__eyebrow">{t('Area guides')}</span>
        <h1>{t('Areas of Roatán, San Pedro Sula and Tegucigalpa: where to buy')}</h1>
        <p className="lp-hero__lead">{t('Typical prices, who each area suits, what to check before buying and what is listed there now, for {n} areas across Honduras.', { n: AREAS.length })}</p>
        <div className="hero__cta">
          <Link className="btn btn--primary btn--lg" href={lp('/listings?deal=sale')}><span className="lp-ar"><Icon name="arrowRight" size={16} /></span>{t('Search on the map')}</Link>
          <Link className="btn btn--ghost btn--lg" href={lp('/guides/best-areas-to-live-in-roatan')}>{t('Best areas to live in Roatán')}</Link>
        </div>
      </header>

      <LpMosaic photos={photos.developments.slice(0, 2).concat(photos.listings.slice(0, 3))} lp={lp} notes={[
        { icon: 'map', title: t('{n} area guides', { n: AREAS.length }), text: t('Roatán and mainland cities') },
        { icon: 'home', title: t('{n} listings live', { n: fmtNumber(all.length) }), text: t('Counts update every day') },
      ]} />

      {cities.length > 1 && (
        <section className="section">
          <div className="section__head lp-head2">
            <h2>{t('Cities compared')}</h2>
            <p>{t('Live from the Hogarli catalogue: how many homes are listed in each city and what they ask. Asking prices, not sold prices.')}</p>
          </div>
          <div className="ix-card">
            <table className="table ix-table">
              <thead><tr><th>{t('City')}</th><th>{t('Listings')}</th><th>{t('For sale')}</th><th>{t('For rent')}</th><th>{t('Median home price')}</th><th>{t('Median rent')}</th></tr></thead>
              <tbody>
                {cities.map(({ name, s }) => (
                  <tr key={name}>
                    <td><Link className="link-under" href={lp(`/listings?island=${encodeURIComponent(name)}`)}><b>{name}</b></Link></td>
                    <td data-label={t('Listings')}>{fmtNumber(s.total)}</td>
                    <td data-label={t('For sale')}>{fmtNumber(s.sale)}</td>
                    <td data-label={t('For rent')}>{fmtNumber(s.rent)}</td>
                    <td data-label={t('Median home price')}><b>{s.medianHome !== null ? money.amount(s.medianHome) : '—'}</b></td>
                    <td data-label={t('Median rent')}>{s.medianRent !== null ? `${money.amount(s.medianRent)}${t('/mo')}` : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="ix-note"><Icon name="chart" size={16} />{t('Price per m² by month:')} <Link className="link-under" href={lp('/market/price-index')}>{t('Hogarli Price Index')}</Link></p>
        </section>
      )}
      {REGIONS.map((r) => {
        const areas = AREAS.filter((a) => areaRegion(a) === r.name);
        if (!areas.length) return null;
        return (
          <section key={r.slug} className="section">
            <div className="section__head lp-head2">
              <h2>{r.name}</h2>
              {LEAD[r.name] && <p>{t(LEAD[r.name])}</p>}
            </div>
            <div className="grid grid--3">
              {areas.map((a) => {
                const n = all.filter((l) => a.neighborhoods.includes(l.neighborhood)).length;
                return (
                  <Link key={a.slug} className="area-card" href={lp(`/areas/${a.slug}`)}>
                    <span className="area-card__top">
                      <b>{t(a.name)}</b>
                      <Icon name="arrowRight" size={18} />
                    </span>
                    <span className="area-card__price">{a.priceRange ?? t(a.priceNote ?? 'Prices below the west')}</span>
                    <span className="small muted">{t(a.bestFor)}</span>
                    <span className="tiny muted">{t('{n} on Hogarli', { n: nListings(n, lang) })}</span>
                  </Link>
                );
              })}
            </div>
          </section>
        );
      })}
      {towns.length > 0 && (
        <section className="section">
          <div className="section__head lp-head2">
            <h2>{t('Other cities and towns')}</h2>
            <p>{t('No area guide yet for these places, but you can see what is listed in each.')}</p>
          </div>
          <div className="chip-row">
            {towns.map(({ r, n }) => (
              <Link key={r.slug} className="chip-btn" href={lp(`/listings?island=${encodeURIComponent(r.name)}`)}>
                {r.name}{n > 0 && <span className="muted"> · {n}</span>}
              </Link>
            ))}
          </div>
        </section>
      )}
      <p className="ix-note">
        <Icon name="info" size={16} />{t('Not sure yet? Read')} <Link className="link-under" href={lp('/guides/best-areas-to-live-in-roatan')}>{t('the best areas to live in Roatán, compared')}</Link>.
      </p>

      <LpLive
        title={t('Listed across Honduras now')}
        lead={t('A mix of homes, condos and land from every area, one per project.')}
        more={{ href: '/listings', label: t('See all listings') }}
      />

      <section className="section prose prose--flush lp-faq">
        <h2>{t('Choosing an area: questions')}</h2>
        <Faq items={FAQ} open={2} />
      </section>
      <Crumbs items={crumbs.map((c) => ({ ...c, name: t(c.name) }))} />
    </div>
    <LpCta
      title={t('Found your area?')}
      text={t('See every home, condo and lot listed there on the map, and write to the agent directly.')}
      primary={{ href: '/listings?deal=sale', label: t('Browse listings') }}
      secondary={{ href: '/market', label: t('Read the market report') }}
      photo={7}
    />
    </>
  );
}
