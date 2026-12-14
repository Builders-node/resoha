import type { Metadata } from 'next';
import Link from 'next/link';
import Crumbs from '@/components/Crumbs';
import Faq from '@/components/Faq';
import Icon from '@/components/Icon';
import JsonLd from '@/components/JsonLd';
import PurchaseCalcTool from '@/components/PurchaseCalcTool';
import { LpCta, LpLive, LpSteps } from '@/components/LpLive';
import { getLp, getT } from '@/lib/i18n/server';
import { CLOSING_GUIDE } from '@/lib/purchaseCosts';
import { breadcrumbLd, faqLd, graph } from '@/lib/seo';
import { localized } from '@/lib/seoMeta';
import { SITE_NAME, SITE_URL } from '@/lib/site';

const PATH = '/tools/closing-costs-calculator';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return localized(PATH, {
    title: `${t('Honduras closing costs calculator')} | ${SITE_NAME}`,
    description: t('How much it costs to buy a home in Roatán or Honduras on top of the price: transfer tax, attorney and notary fees, registration and the cash you need at closing.'),
  });
}

const FAQ = [
  { q: 'How much are closing costs in Honduras?', a: 'Most straightforward deals land at 4–5.5% of the price. Buying through a Honduran company or several parcels can reach 7%. See the [Roatán closing costs guide](/guides/roatan-closing-costs) for each item and its source.' },
  { q: 'Who pays the real estate agent?', a: 'The seller usually pays the agent’s commission, so it is not in the buyer’s closing costs. Confirm it in writing before you make an offer.' },
  { q: 'What is the transfer tax?', a: 'A tax of 1.5% of the price, paid when the property changes hands. The calculator always includes it.' },
  { q: 'How much does an attorney cost?', a: 'Attorney and notary fees run 1–3% of the price, depending on the attorney and how complex the deal is. Change the percentage in the calculator to the quote you get.' },
  { q: 'Is there a yearly property tax?', a: 'Yes, up to 0.25% of the cadastral value a year. The cadastral value is usually lower than the price, so the real tax is often less.' },
];

/** Калькулятор расходов на покупку: цифры — из гайда roatan-closing-costs (lib/purchaseCosts.ts). */
export default async function ClosingCostsPage() {
  const t = await getT();
  const lp = await getLp();
  const crumbs = [{ name: 'Home', path: '/' }, { name: 'Free tools', path: '/tools' }, { name: 'Closing costs calculator', path: PATH }];
  const faq = FAQ.map((f) => ({ q: t(f.q), a: t(f.a) }));
  const rows = [
    { k: t('Transfer tax'), v: '1.5%', n: t('Of the price, paid by the buyer when the title changes hands') },
    { k: t('Attorney and notary fees'), v: '1–3%', n: t('Of the price; the calculator starts at 2%') },
    { k: t('Registration, survey, escrow'), v: '$1,000–3,000', n: t('On a $300,000 home; scaled to the price you enter') },
    { k: t('Agent commission'), v: '—', n: t('Usually paid by the seller') },
    { k: t('Property tax'), v: '0.25%', n: t('Of the cadastral value, a year, after you buy') },
  ];
  return (
    <>
    <div className="wrap page">
      <JsonLd data={graph(breadcrumbLd(crumbs.map((c) => ({ name: t(c.name), path: lp(c.path) }))), faqLd(faq), {
        '@type': 'WebApplication',
        name: t('Honduras closing costs calculator'),
        url: `${SITE_URL}${lp(PATH)}`,
        applicationCategory: 'FinanceApplication',
        operatingSystem: 'Any',
        offers: { '@type': 'Offer', price: 0, priceCurrency: 'USD' },
      })} />
      <header className="lp-hero ix-hero">
        <span className="hero__eyebrow">{t('Free calculator')}</span>
        <h1>{t('Closing costs calculator')}</h1>
        <p className="lp-hero__lead">
          {t('Enter the price to see the taxes and fees on top of it, and how much cash you need on the day you sign.')}
        </p>
      </header>

      <PurchaseCalcTool mode="closing" />

      <section className="section">
        <div className="section__head lp-head2">
          <h2>{t('What the costs are made of')}</h2>
          <p>{t('The same numbers as our closing costs guide, where each one has its source.')}</p>
        </div>
        <div className="ix-card">
          <table className="table ix-table mkt-table">
            <thead><tr><th>{t('Cost')}</th><th>{t('How much')}</th><th>{t('What it means')}</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.k}>
                  <td><b>{r.k}</b></td>
                  <td data-label={t('How much')}><b>{r.v}</b></td>
                  <td data-label={t('What it means')}>{r.n}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="ix-note">
          <Icon name="info" size={16} />{t('Read more in the')} <Link className="link-under" href={lp(CLOSING_GUIDE)}>{t('Roatán closing costs guide')}</Link>
        </p>
      </section>

      <section className="section">
        <div className="section__head lp-head2">
          <h2>{t('From offer to keys')}</h2>
          <p>{t('When each cost is paid.')}</p>
        </div>
        <LpSteps steps={[
          { title: t('Offer and deposit'), text: t('You agree the price and pay a deposit, usually into escrow or to your attorney.') },
          { title: t('Title check'), text: t('Your attorney checks the title and the registry. The survey is done now.') },
          { title: t('Signing'), text: t('You pay the rest of the price, the transfer tax and the attorney and notary fees.') },
          { title: t('Registration'), text: t('The deed is registered in your name. From now on you pay the yearly property tax.') },
        ]} />
      </section>

      <LpLive
        title={t('Homes for sale in Honduras right now')}
        lead={t('Live from the Hogarli catalogue: what homes ask and where.')}
        cities
        more={{ href: '/for-sale', label: t('Browse listings') }}
      />

      <section className="section prose prose--flush lp-faq">
        <h2>{t('Closing costs: questions')}</h2>
        <Faq items={faq} open={2} />
      </section>
      <Crumbs items={crumbs.map((c) => ({ ...c, name: t(c.name) }))} />
    </div>
    <LpCta
      title={t('Run the numbers on a real home')}
      text={t('Every home for sale on Hogarli has this calculator built in, with the price and HOA already filled in.')}
      primary={{ href: '/for-sale', label: t('Browse listings') }}
      secondary={{ href: '/tools', label: t('All free tools') }}
      photo={6}
    />
    </>
  );
}
