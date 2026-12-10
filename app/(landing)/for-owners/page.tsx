import type { Metadata } from 'next';
import Link from 'next/link';
import { localized } from '@/lib/seoMeta';
import Crumbs from '@/components/Crumbs';
import Faq from '@/components/Faq';
import Icon from '@/components/Icon';
import { LpMosaic } from '@/components/LpPhotos';
import { landingPhotos } from '@/lib/landingPhotos';
import JsonLd from '@/components/JsonLd';
import { getT, getLp } from '@/lib/i18n/server';
import { breadcrumbLd, faqLd, graph } from '@/lib/seo';
import { CONTACT_EMAIL, CONTACT_WHATSAPP, SITE_NAME } from '@/lib/site';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return localized('/for-owners', {
    title: `${t('Sell or rent out your property in Honduras')} | ${SITE_NAME} ${t('for owners')}`,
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
];

export default async function ForOwnersPage() {
  const lp = await getLp();
  const t = await getT();
  const photos = await landingPhotos();
  const crumbs = [{ name: 'Home', path: '/' }, { name: 'For owners', path: '/for-owners' }];
  const agency = CONTACT_WHATSAPP
    ? `https://wa.me/${CONTACT_WHATSAPP}?text=${encodeURIComponent('Hi Hogarli, I would like to sell my property with an agency.')}`
    : CONTACT_EMAIL ? `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent('Sell my property with an agency')}` : '';

  return (
    <div className="wrap page">
      <JsonLd data={graph(breadcrumbLd(crumbs), faqLd(FAQ))} />

      <section className="hero hero--dark">
        <span className="hero__eyebrow">{t('For owners')}</span>
        <h1>{t('Sell or rent out your property in Honduras')}</h1>
        <p className="hero__sub">
          {t('Buyers from abroad and from Honduras search Hogarli first. Publish your home, condo or lot yourself for free, or let a local agency sell it for you.')}
        </p>
        <div className="hero__cta">
          <Link className="btn btn--orange btn--lg" href="/signup?as=agent">{t('List my property')} <Icon name="arrowRight" size={18} /></Link>
          {agency && <a className="btn btn--lg hero__ghost" href={agency} target="_blank" rel="noreferrer">{t('Find me an agency')}</a>}
        </div>
      </section>

      <LpMosaic photos={photos.listings.slice(5)} lp={lp} notes={[
          { icon: 'plus', title: t('List it for free'), text: t('No fees, no commission') },
          { icon: 'chat', title: t('Buyers write to you'), text: t('On your own WhatsApp') },
        ]} />

      <section className="section">
        <div className="section__head"><h2>{t('Two ways to sell')}</h2></div>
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

      <section className="section">
        <div className="section__head"><h2>{t('Before you publish')}</h2></div>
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

      <section className="prose prose--flush">
        <h2>{t('Questions from owners')}</h2>
        <Faq items={FAQ} open={FAQ.length} />
      </section>
      <Crumbs items={crumbs.map((c) => ({ ...c, name: t(c.name) }))} />
    </div>
  );
}
