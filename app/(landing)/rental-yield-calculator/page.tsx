import type { Metadata } from 'next';
import Link from 'next/link';
import Crumbs from '@/components/Crumbs';
import Faq from '@/components/Faq';
import Icon from '@/components/Icon';
import JsonLd from '@/components/JsonLd';
import RentalYieldCalculator from '@/components/RentalYieldCalculator';
import { LpCta, LpLive, LpTips } from '@/components/LpLive';
import { localized } from '@/lib/seoMeta';
import { getLp, getT } from '@/lib/i18n/server';
import { breadcrumbLd, faqLd, graph } from '@/lib/seo';
import { SITE_NAME, SITE_URL } from '@/lib/site';
import { AIRDNA, RENTAL_GUIDE, defaultInputs } from '@/lib/rentalYield';
import { SOURCES } from '@/lib/content/sources';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return localized('/rental-yield-calculator', {
    title: `${t('Roatán rental yield calculator')} | ${SITE_NAME}`,
    description: t('Work out the rental income and net yield of a Roatán or Honduras property: nightly rate, occupancy, management, HOA, insurance and taxes.'),
  });
}

const FAQ = [
  { q: 'What is a good rental yield in Roatán?', a: 'After all costs, a net yield of 5–7% a year is a solid result for a holiday rental on Roatán; many properties earn less once management, HOA and empty months are counted. Brochures often quote the gross yield, which is always higher.' },
  { q: 'What is the difference between gross and net yield?', a: 'Gross yield is the rent for a year divided by the price. Net yield first takes off management, platform fees, HOA, upkeep, insurance, property tax and income tax, which is what you actually keep.' },
  { q: 'Where do the starting numbers come from?', a: 'Occupancy and the nightly rate are island-wide averages from AirDNA for Roatán. Management, platform and running costs are typical values from local managers. Change any of them to match the property.' },
  { q: 'Holiday rental or long-term rental?', a: 'Holiday rentals earn more per night but fill only part of the year and cost more to run. A long-term tenant pays less but every month. Switch the calculator between the two to compare.' },
  { q: 'Does the calculator include the purchase costs?', a: 'No. It looks at the yearly income against the price. Add 3–7% for closing costs when you work out your total investment; see [Roatán closing costs](/guides/roatan-closing-costs).' },
  { q: 'Can I use it for a property in San Pedro Sula or Tegucigalpa?', a: 'Yes. On the mainland holiday rentals are rare, so start from the long-term mode and enter a monthly rent from similar listings in the area.' },
];

/** Отдельная страница калькулятора: цену вписывает человек; на странице объявления он берёт цену и HOA из объекта. */
export default async function RentalYieldPage() {
  const t = await getT();
  const lp = await getLp();
  const crumbs = [{ name: 'Home', path: '/' }, { name: 'Rental yield calculator', path: '/rental-yield-calculator' }];
  const d = defaultInputs(300000, 350);
  const usd = (n: number) => `$${n}`;
  const rows = [
    { k: t('Occupancy'), v: `${AIRDNA.occupancy}%`, n: t('Share of nights booked in a year, Roatán average'), src: true },
    { k: t('Nightly rate'), v: usd(AIRDNA.nightly), n: t('Average rate per booked night'), src: true },
    { k: t('Management'), v: `${d.management}%`, n: t('Of revenue; local managers charge 20–30%') },
    { k: t('Platform fee'), v: `${d.platform}%`, n: t('Host fee on Airbnb-style platforms') },
    { k: t('Upkeep'), v: usd(d.upkeep), n: t('A month for a condo; houses start at $400') },
    { k: t('Insurance'), v: `${d.insurance}%`, n: t('Of the price, a year') },
    { k: t('Property tax'), v: `${d.propertyTax}%`, n: t('Of the cadastral value, a year') },
    { k: t('Income tax'), v: `${d.incomeTax}%`, n: t('Example rate on rental profit; ask your accountant') },
  ];
  return (
    <>
    <div className="wrap page">
      <JsonLd data={graph(breadcrumbLd(crumbs), faqLd(FAQ), {
        '@type': 'WebApplication',
        name: 'Roatán rental yield calculator',
        url: `${SITE_URL}/rental-yield-calculator`,
        applicationCategory: 'FinanceApplication',
        operatingSystem: 'Any',
        offers: { '@type': 'Offer', price: 0, priceCurrency: 'USD' },
      })} />
      <header className="lp-hero ix-hero">
        <span className="hero__eyebrow">{t('Free calculator')}</span>
        <h1>{t('Rental yield calculator')}</h1>
        <p className="lp-hero__lead">
          {t('Enter the price and your rental assumptions. The starting numbers are Roatán averages; change any of them to match the property you are looking at.')}
        </p>
      </header>

      <RentalYieldCalculator price={300000} hoa={350} editablePrice />

      <section className="section">
        <div className="section__head lp-head2">
          <h2>{t('The starting numbers, explained')}</h2>
          <p>{t('What the calculator assumes before you change anything, and where each number comes from.')}</p>
        </div>
        <div className="ix-card">
          <table className="table ix-table mkt-table">
            <thead><tr><th>{t('Assumption')}</th><th>{t('Starting value')}</th><th>{t('What it means')}</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.k}>
                  <td><b>{r.k}</b></td>
                  <td data-label={t('Starting value')}><b>{r.v}</b></td>
                  <td data-label={t('What it means')}>{r.n}{r.src && <> · <a className="link-under" href={SOURCES.airdna.url} target="_blank" rel="noopener">{SOURCES.airdna.name}</a></>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="section">
        <div className="section__head lp-head2"><h2>{t('How to read the result')}</h2></div>
        <LpTips tips={[
          { icon: 'chart', title: t('Net yield is what you keep'), text: t('Compare properties by net yield, after every cost. A gross yield of 10% can turn into 4% net.') },
          { icon: 'calendar', title: t('Occupancy decides everything'), text: t('Ten points of occupancy move the yield more than any fee. Ask the seller for real booking history, not projections.') },
          { icon: 'clock', title: t('Payback is the long view'), text: t('Years to earn back the price from net income alone, before any change in the property’s value.') },
          { icon: 'wallet', title: t('Keep a cash buffer'), text: t('Hurricane season, repairs and empty months happen. Plan for a year that earns less than the average.') },
        ]} />
        <p className="ix-note">
          <Icon name="info" size={16} />{t('Read more in the')} <Link className="link-under" href={lp(RENTAL_GUIDE)}>{t('Roatán rental income guide')}</Link>
          {' · '}<Link className="link-under" href={lp('/market/price-index')}>{t('Rents and yields by city')}</Link>
        </p>
      </section>

      <LpLive
        title={t('Rentals and investment homes on Roatán')}
        lead={t('Live from the Hogarli catalogue: what homes ask and what rentals cost on the island right now.')}
        filter={{ island: 'Roatán' }}
        more={{ href: '/listings?deal=sale&tags=Rental%20income', label: t('Listings with rental income') }}
      />

      <section className="section prose prose--flush lp-faq">
        <h2>{t('Rental yield: questions')}</h2>
        <Faq items={FAQ} open={2} />
      </section>
      <Crumbs items={crumbs.map((c) => ({ ...c, name: t(c.name) }))} />
    </div>
    <LpCta
      title={t('Run the numbers on a real home')}
      text={t('Every home and condo for sale on Hogarli has this calculator built in, with the price and HOA already filled in.')}
      primary={{ href: '/listings?deal=sale&island=Roat%C3%A1n', label: t('Browse Roatán listings') }}
      secondary={{ href: RENTAL_GUIDE, label: t('Roatán rental income guide') }}
      photo={9}
    />
    </>
  );
}
