import type { Metadata } from 'next';
import Link from 'next/link';
import Crumbs from '@/components/Crumbs';
import Faq from '@/components/Faq';
import Icon from '@/components/Icon';
import JsonLd from '@/components/JsonLd';
import PurchaseCalcTool from '@/components/PurchaseCalcTool';
import { LpCta, LpLive, LpTips } from '@/components/LpLive';
import { getLp, getT } from '@/lib/i18n/server';
import { breadcrumbLd, faqLd, graph } from '@/lib/seo';
import { localized } from '@/lib/seoMeta';
import { SITE_NAME, SITE_URL } from '@/lib/site';

const PATH = '/tools/mortgage-calculator';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return localized(PATH, {
    title: `${t('Honduras mortgage calculator')} | ${SITE_NAME}`,
    description: t('Work out the monthly payment, total interest and loan amount for a home in Roatán, San Pedro Sula or Tegucigalpa: bank loan, owner financing or cash.'),
  });
}

const FAQ = [
  { q: 'Can a foreigner get a mortgage in Honduras?', a: 'It is rare. Local banks lend mainly to residents with income in Honduras, so most foreign buyers on Roatán pay cash or agree a payment plan with the seller or developer. Hondurans abroad have their own options; see [home loans for Hondurans abroad](/guides/honduras-home-loans-for-hondurans-abroad).' },
  { q: 'Which banks give mortgages in Honduras?', a: 'Residents usually borrow from local banks such as BAC, Ficohsa, Atlántida or Banpaís. Each sets its own rate, down payment and term; ask two or three before you choose. Read [housing bonus and mortgages in Honduras](/blog/housing-bonus-and-mortgages-in-honduras).' },
  { q: 'What is owner financing?', a: 'The seller lets you pay part of the price over time instead of a bank. Terms are agreed between you and the seller and written into the contract with your attorney. On Hogarli, listings that offer it carry an “Owner financing” tag.' },
  { q: 'Where do the starting numbers come from?', a: 'The calculator starts at 30% down, 8% a year over 15 years. That is an example, not an offer: change the down payment, rate and term to the numbers your bank or seller gives you.' },
  { q: 'Does the payment include HOA, insurance or taxes?', a: 'Add the monthly HOA in the field above and the calculator adds it to the payment. Property tax and insurance are yearly and not included; see the [closing costs calculator](/tools/closing-costs-calculator) for the costs of buying.' },
];

/** Ипотечный калькулятор: тот же расчёт, что на странице объявления, но цену и HOA вписывает человек. */
export default async function MortgageCalculatorPage() {
  const t = await getT();
  const lp = await getLp();
  const crumbs = [{ name: 'Home', path: '/' }, { name: 'Free tools', path: '/tools' }, { name: 'Mortgage calculator', path: PATH }];
  const faq = FAQ.map((f) => ({ q: t(f.q), a: t(f.a) }));
  return (
    <>
    <div className="wrap page">
      <JsonLd data={graph(breadcrumbLd(crumbs.map((c) => ({ name: t(c.name), path: lp(c.path) }))), faqLd(faq), {
        '@type': 'WebApplication',
        name: t('Honduras mortgage calculator'),
        url: `${SITE_URL}${lp(PATH)}`,
        applicationCategory: 'FinanceApplication',
        operatingSystem: 'Any',
        offers: { '@type': 'Offer', price: 0, priceCurrency: 'USD' },
      })} />
      <header className="lp-hero ix-hero">
        <span className="hero__eyebrow">{t('Free calculator')}</span>
        <h1>{t('Mortgage calculator')}</h1>
        <p className="lp-hero__lead">
          {t('Enter the price, the down payment, the rate and the term. See the monthly payment and what the loan costs in total, for a bank loan or owner financing.')}
        </p>
      </header>

      <PurchaseCalcTool mode="mortgage" />

      <section className="section">
        <div className="section__head lp-head2">
          <h2>{t('How buyers pay for a home in Honduras')}</h2>
          <p>{t('Three ways, and who usually uses each.')}</p>
        </div>
        <LpTips tips={[
          { icon: 'wallet', title: t('Cash'), text: t('The usual way for foreign buyers on Roatán and the Bay Islands. No interest, and the deal closes faster.') },
          { icon: 'handshake', title: t('Owner financing'), text: t('The seller or developer takes a down payment and the rest in instalments. Common on new builds; the terms are whatever you agree.') },
          { icon: 'building', title: t('Bank mortgage'), text: t('For residents with income in Honduras. Banks such as BAC, Ficohsa, Atlántida and Banpaís set their own rate and down payment.') },
          { icon: 'info', title: t('Compare the total, not the payment'), text: t('A longer term lowers the payment but raises the interest you pay. Look at the total of payments before you sign.') },
        ]} />
        <p className="ix-note">
          <Icon name="info" size={16} />{t('Read more in the')} <Link className="link-under" href={lp('/guides/how-to-buy-property-in-roatan')}>{t('How to buy property in Roatán')}</Link>
          {' · '}<Link className="link-under" href={lp('/guides/honduras-home-loans-for-hondurans-abroad')}>{t('Home loans for Hondurans abroad')}</Link>
        </p>
      </section>

      <LpLive
        title={t('Homes for sale in Honduras right now')}
        lead={t('Live from the Hogarli catalogue: what homes ask and where.')}
        cities
        more={{ href: '/for-sale?ownerFinancing=1', label: t('Listings with owner financing') }}
      />

      <section className="section prose prose--flush lp-faq">
        <h2>{t('Mortgages in Honduras: questions')}</h2>
        <Faq items={faq} open={2} />
      </section>
      <Crumbs items={crumbs.map((c) => ({ ...c, name: t(c.name) }))} />
    </div>
    <LpCta
      title={t('Run the numbers on a real home')}
      text={t('Every home for sale on Hogarli has this calculator built in, with the price and HOA already filled in.')}
      primary={{ href: '/for-sale', label: t('Browse listings') }}
      secondary={{ href: '/tools', label: t('All free tools') }}
      photo={5}
    />
    </>
  );
}
