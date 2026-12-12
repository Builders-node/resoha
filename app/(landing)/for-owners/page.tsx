import type { Metadata } from 'next';
import Link from 'next/link';
import { localized } from '@/lib/seoMeta';
import Crumbs from '@/components/Crumbs';
import Faq from '@/components/Faq';
import Icon from '@/components/Icon';
import { LpMosaic } from '@/components/LpPhotos';
import { LpCta, LpLive, LpSteps, LpTips } from '@/components/LpLive';
import { MARKET_FACTS } from '@/lib/content/market';
import { landingPhotos } from '@/lib/landingPhotos';
import JsonLd from '@/components/JsonLd';
import { getT, getLp } from '@/lib/i18n/server';
import { breadcrumbLd, faqLd, graph } from '@/lib/seo';
import { CONTACT_EMAIL, CONTACT_WHATSAPP, SITE_NAME } from '@/lib/site';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return localized('/for-owners', {
    title: `${t('Sell or rent out your property in Honduras')} | ${SITE_NAME}`,
    description: t('List your home, condo or lot on Hogarli for free, or let us connect you with a local agency that sells it for you.'),
  });
}

/** Два шляхи власника: сам або через агенцію — без нас посередині угоди. */
const WAYS = [
  {
    icon: 'plus', title: 'List it yourself, for free',
    text: 'Create a free seller account, add photos and the price, and answer buyers on your own WhatsApp. No fees and no commission.',
  },
  {
    icon: 'handshake', title: 'Sell with a local agency',
    text: 'Tell us about the property and we put you in touch with an agency in your area that lists it on Hogarli and handles the sale.',
  },
];

const TIPS = [
  { icon: 'chart', title: 'Price it right', text: 'Compare with the median price per m² in your area before you set the price.', href: '/market/price-index', link: 'Price index' },
  { icon: 'land', title: 'Selling land?', text: 'Fill in the land passport: title, road, power, water and permits. Complete lots get a badge and sell faster.', href: '/land-passport', link: 'Land passport' },
  { icon: 'calc', title: 'Renting it out?', text: 'See what a holiday or long-term rental really earns after fees before you choose.', href: '/rental-yield-calculator', link: 'Rental yield calculator' },
];

const FAQ = [
  { q: 'Is it free for owners?', a: 'Yes. Listing your own property is free and Hogarli takes no commission. Paid promotion is optional.' },
  { q: 'Which account should I create?', a: 'Choose “Realtor” when you sign up. It is the same free account agents use: you publish your own listings and receive enquiries, and you never have to join an agency.' },
  { q: 'Will buyers contact me directly?', a: 'Yes. WhatsApp messages and calls go to your phone, and enquiry forms arrive by email and in your dashboard.' },
  { q: 'Do I need a lawyer to sell?', a: 'In Honduras the sale is signed before a notary and registered at the property registry. Hogarli does not handle deposits or contracts; we recommend a local attorney for every sale.' },
  { q: 'How long does it take to sell?', a: 'On Roatán homes take about ten months to sell on average, and buyers usually negotiate 5–9% off the asking price. A realistic price and good photos are what shorten that time. See the [market report](/market).' },
  { q: 'What does an agency charge?', a: 'On Roatán the usual agent commission is about 10% of the price, paid by the seller. On the mainland it is often lower. Listing the property yourself on Hogarli costs nothing.' },
  { q: 'Can I list a property for rent?', a: 'Yes. Choose “For rent” when you add the listing and give the monthly rent. Holiday rentals can mention the nightly rate in the description; check the numbers with the [rental yield calculator](/rental-yield-calculator).' },
  { q: 'Can I write the listing in Spanish?', a: 'Yes. Write the description in English, Spanish or both: the site is in both languages, and Spanish-speaking buyers see the Spanish text when you add it.' },
  { q: 'How many photos should I add?', a: 'At least 10, and the more the better: the outside, every room, the view, the bathrooms and the kitchen in daylight. Listings with good photos get far more enquiries.' },
  { q: 'Can I take the listing down later?', a: 'Yes. You can hide, edit or delete it from your dashboard at any time, for example once it is sold or rented.' },
];

const STEPS = [
  { title: 'Create a free account', text: 'Sign up as a “Realtor”. It takes two minutes and needs only your name, email and phone.' },
  { title: 'Add the property', text: 'Price, location on the map, rooms and size, 10 or more photos and a short honest description. Land gets a land passport.' },
  { title: 'Publish', text: 'Your listing appears in search, on the map and in saved-search alerts that buyers receive by email and WhatsApp.' },
  { title: 'Answer buyers', text: 'Calls and WhatsApp messages come straight to your phone; enquiry forms arrive by email and in your dashboard.' },
];

const SELL_TIPS = [
  { icon: 'camera', title: 'Photos sell the visit', text: 'Shoot in daylight, tidy every room, add the view and the street. Buyers from abroad decide from photos.' },
  { icon: 'pin', title: 'Put the pin in the right place', text: 'Buyers search on the map. An exact location brings enquiries from people who already like the area.' },
  { icon: 'deed', title: 'Have the papers ready', text: 'Registered title, cadastral key and a recent survey answer the first questions every serious buyer asks.' },
  { icon: 'chat', title: 'Answer fast', text: 'Most buyers write to several sellers at once. The first useful answer usually gets the viewing.' },
];

export default async function ForOwnersPage() {
  const lp = await getLp();
  const t = await getT();
  const photos = await landingPhotos();
  const fact = (label: string) => MARKET_FACTS.find((f) => f.label === label);
  const commission = fact('Agent commission');
  const timeToSell = fact('Typical time to sell');
  const discount = fact('Typical discount from asking price');
  const transfer = fact('Property transfer tax');
  const crumbs = [{ name: 'Home', path: '/' }, { name: 'For owners', path: '/for-owners' }];
  const agency = CONTACT_WHATSAPP
    ? `https://wa.me/${CONTACT_WHATSAPP}?text=${encodeURIComponent('Hi Hogarli, I would like to sell my property with an agency.')}`
    : CONTACT_EMAIL ? `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent('Sell my property with an agency')}` : '';

  return (
    <>
    <div className="wrap page">
      <JsonLd data={graph(breadcrumbLd(crumbs), faqLd(FAQ))} />

      <header className="lp-hero ix-hero">
        <span className="hero__eyebrow">{t('For owners')}</span>
        <h1>{t('Sell or rent out your property in Honduras')}</h1>
        <p className="lp-hero__lead">
          {t('Buyers from abroad and from Honduras search Hogarli first. Publish your home, condo or lot yourself for free, or let a local agency sell it for you.')}
        </p>
        <div className="hero__cta">
          <Link className="btn btn--primary btn--lg" href="/signup?as=agent"><span className="lp-ar"><Icon name="arrowRight" size={16} /></span>{t('List my property')}</Link>
          {agency && <a className="btn btn--ghost btn--lg" href={agency} target="_blank" rel="noreferrer">{t('Find me an agency')}</a>}
        </div>
      </header>

      <LpMosaic photos={photos.listings.slice(5)} lp={lp} notes={[
          { icon: 'plus', title: t('List it for free'), text: t('No fees, no commission') },
          { icon: 'chat', title: t('Buyers write to you'), text: t('On your own WhatsApp') },
        ]} />

      <section className="section">
        <div className="section__head lp-head2"><h2>{t('Two ways to sell')}</h2></div>
        <div className="biz-places">
          {WAYS.map((w) => (
            <div key={w.title} className="biz-place">
              <span className="biz-place__ico"><Icon name={w.icon} size={20} /></span>
              <div>
                <b>{t(w.title)}</b>
                <p className="small">{t(w.text)}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <LpLive
        title={t('What is on the market now')}
        lead={t('Live numbers from the Hogarli catalogue: what buyers see next to your listing, and what similar homes ask.')}
        more={{ href: '/market/price-index', label: t('Prices by month') }}
        cities
      />

      <section className="section">
        <div className="section__head lp-head2">
          <h2>{t('How it works')}</h2>
          <p>{t('From sign-up to the first enquiry in four steps. You stay in charge of the price and the sale.')}</p>
        </div>
        <LpSteps steps={STEPS.map((x) => ({ title: t(x.title), text: t(x.text) }))} />
      </section>

      <section className="section">
        <div className="section__head lp-head2">
          <h2>{t('Selling in Honduras: the numbers to know')}</h2>
          <p>{t('Sourced figures for Roatán, where most foreign buyers look. Mainland cities move faster and commissions are often lower.')}</p>
        </div>
        <section className="ix-kpis" aria-label={t('Key figures')}>
          {[
            { l: t('Time to sell'), v: t('≈ 10 months'), f: timeToSell, n: t('Roatán average') },
            { l: t('Discount from asking'), v: '5–9%', f: discount, n: t('What buyers usually negotiate') },
            { l: t('Agent commission'), v: '≈ 10%', f: commission, n: t('Zero when you list it yourself') },
            { l: t('Transfer tax'), v: '1.5%', f: transfer, n: t('Of the price, part of the buyer’s closing costs') },
          ].filter((k) => k.f).map((k) => (
            <div key={k.l} className="ix-kpi">
              <span className="ix-kpi__l">{k.l}</span>
              <b>{k.v}</b>
              <span className="ix-kpi__n">{k.n}</span>
              <a className="ix-kpi__src" href={k.f!.source.url} target="_blank" rel="noopener">{t('Source: {name}', { name: k.f!.source.name })}</a>
            </div>
          ))}
        </section>
      </section>

      <section className="section">
        <div className="section__head lp-head2"><h2>{t('What makes a listing sell')}</h2></div>
        <LpTips tips={SELL_TIPS.map((x) => ({ icon: x.icon, title: t(x.title), text: t(x.text) }))} />
      </section>

      <section className="section">
        <div className="section__head lp-head2"><h2>{t('Before you publish')}</h2></div>
        <div className="biz-topics">
          {TIPS.map((x) => (
            <Link key={x.href} className="biz-topic" href={lp(x.href)}>
              <span className="biz-place__ico"><Icon name={x.icon} size={20} /></span>
              <b>{t(x.title)}</b>
              <p className="small muted">{t(x.text)}</p>
              <span className="link-accent small">{t(x.link)} <Icon name="arrowRight" size={16} /></span>
            </Link>
          ))}
        </div>
      </section>

      <section className="section prose prose--flush lp-faq">
        <h2>{t('Questions from owners')}</h2>
        <Faq items={FAQ} open={2} />
      </section>
      <Crumbs items={crumbs.map((c) => ({ ...c, name: t(c.name) }))} />
    </div>
    <LpCta
      title={t('Your buyers are already searching')}
      text={t('Publish your home, condo or lot for free and answer buyers on your own WhatsApp.')}
      primary={{ href: '/signup?as=agent', label: t('List my property') }}
      secondary={{ href: '/market', label: t('Read the market report') }}
      photo={3}
    />
    </>
  );
}
