import type { Metadata } from 'next';
import { localized } from '@/lib/seoMeta';
import Link from 'next/link';
import Crumbs from '@/components/Crumbs';
import Icon from '@/components/Icon';
import JsonLd from '@/components/JsonLd';
import SocialLinks from '@/components/SocialLinks';
import { platformStats } from '@/lib/platformStats';
import { landingPhotos, type LpPhoto as Photo } from '@/lib/landingPhotos';
import { LpMosaic, LpPhoto, LpRail } from '@/components/LpPhotos';
import OptImg from '@/components/OptImg';
import { fmtNumber } from '@/lib/format';
import { getT, getLp } from '@/lib/i18n/server';
import { breadcrumbLd, graph, ORG_DESCRIPTION } from '@/lib/seo';
import { CONTACT_EMAIL, CONTACT_WHATSAPP, OPERATOR, SITE_NAME, SITE_URL } from '@/lib/site';

/**
 * «Кто мы и что делаем» — визитка всей платформы: ссылка из LinkedIn, писем и презентаций.
 * Кто мы → для кого (покупатели, риелторы и агентства, застройщики, владельцы) → живые цифры →
 * принципы → как это работает → компания и контакты → тёмный призыв. Стиль — раздел 17 DESIGN.md.
 */
export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return localized('/about', {
    title: `${t('About Hogarli: who we are and what we do')} | ${SITE_NAME}`,
    description: t(ORG_DESCRIPTION),
  });
}

const AUDIENCES = [
  {
    icon: 'search', photo: 'listing', title: 'Buyers and renters', href: '/listings?deal=sale', link: 'Browse listings',
    text: 'Homes, condos, rentals and land across Honduras on one map, with the facts to check before you pay a deposit.',
    points: ['Free, no sign-up needed to search', 'Contact the agent directly', 'Saved searches and price alerts'],
  },
  {
    icon: 'briefcase', photo: 'listing', title: 'Realtors and agencies', href: '/for-agents', link: 'Hogarli for agents',
    text: 'A dashboard for listings, leads, viewings and the team, and a public page that brings serious buyers.',
    points: ['Listings, CRM and calendar in one place', 'Import from Excel or a feed', 'Monthly analytics per agent'],
  },
  {
    icon: 'crane', photo: 'development', title: 'Developers', href: '/for-developers', link: 'Hogarli for developers',
    text: 'A full project page with live prices and units, construction progress and enquiries straight to sales.',
    points: ['Unit grid with what is still available', 'Construction updates for followers', 'A report every month'],
  },
  {
    icon: 'home', photo: 'listing', title: 'Owners', href: '/for-owners', link: 'Hogarli for owners',
    text: 'Sell or rent out your own home, condo or lot for free, or let us connect you with a local agency.',
    points: ['Free listing, no commission', 'Buyers write to your WhatsApp', 'Land passport for lots'],
  },
];

const PRINCIPLES = [
  { icon: 'link', title: 'Every listing says where it came from', text: 'Each property links back to the agency or agent who holds it. No scraped duplicates, no stock photos, no listings that sold last year.' },
  { icon: 'deed', title: 'Land facts, not adjectives', text: 'Land listings carry a land passport: title, road, power, water, survey, permit, zone and slope, marked confirmed or not, with a date.' },
  { icon: 'chat', title: 'Talk to the agent directly', text: 'Enquiries go straight to the listing agent by WhatsApp, phone or email. Hogarli is not a broker and takes no commission from buyers.' },
];

const STEPS = [
  { title: 'Agencies, agents and developers publish', text: 'They add listings and projects themselves, import a spreadsheet or a feed, or we load them on their behalf.' },
  { title: 'We keep the facts visible', text: 'Each listing keeps a link to its source, land gets a land passport, and sold or stale listings come down.' },
  { title: 'Buyers search and get in touch', text: 'One map for the whole country, saved searches and alerts, and a direct line to the agent.' },
  { title: 'The deal stays between people', text: 'The agent handles the viewing and the sale; the buyer’s own attorney checks the title. We never hold deposits.' },
];

export default async function AboutPage() {
  const lp = await getLp();
  const t = await getT();
  const [stats, photos] = await Promise.all([platformStats(), landingPhotos()]);
  // раскладываем фото по блокам без повторов: мозаика, «кто мы», аудитории, лента, «как это работает», призыв
  const L = photos.listings;
  const D = photos.developments;
  const mosaic = [L[0], D[0], L[1], L[2], D[1]].filter(Boolean) as Photo[];
  const audPhoto = { listing: [L[3], L[4], L[5]], development: [D[2]] };
  const who = [D[3] ?? L[6], L[6] ?? D[4]].filter(Boolean) as Photo[];
  const rail = [...L.slice(7, 15), ...D.slice(5, 9)].sort((a, b) => a.src.localeCompare(b.src));
  const howPhoto = D[4] ?? L[15];
  const ctaPhoto = L[16] ?? L[0];
  let li = 0;
  const crumbs = [{ name: 'Home', path: '/' }, { name: 'About', path: '/about' }];
  const wa = CONTACT_WHATSAPP ? `https://wa.me/${CONTACT_WHATSAPP}` : '';

  return (
    <>
      <div className="wrap page ab">
        <JsonLd data={graph(breadcrumbLd(crumbs), {
          '@type': 'AboutPage',
          url: `${SITE_URL}/about`,
          name: `About ${SITE_NAME}`,
          mainEntity: { '@id': `${SITE_URL}/#organization` },
        })} />

        <section className="hero ab-hero">
          <span className="hero__eyebrow">{t('About Hogarli')}</span>
          <h1>
            <span className="lp-hl">{t('Property in Honduras,')}</span>{' '}
            {t('in one place you can check')}
          </h1>
          <p className="hero__sub">
            {t('Hogarli is the property platform for Honduras. Buyers find homes, rentals and land; realtors, agencies and developers sell them. Every listing links back to the people who hold it.')}
          </p>
          <div className="hero__cta">
            <Link className="btn btn--primary btn--lg" href={lp('/listings?deal=sale')}>
              <span className="lp-ar"><Icon name="arrowRight" size={16} /></span>{t('Browse listings')}
            </Link>
            <Link className="btn btn--ghost btn--lg" href={lp('/for-agents')}>{t('List your properties')}</Link>
          </div>
        </section>

        <LpMosaic photos={mosaic} lp={lp} notes={[
          { icon: 'link', title: t('Every listing links to its agency'), text: t('No scraped duplicates, no stock photos') },
          { icon: 'chat', title: t('Free for buyers'), text: t('Write to the agent directly') },
        ]} />

        <section className="ab-board" aria-label={t('Hogarli today')}>
          <div className="ab-board__glow" aria-hidden="true" />
          <div className="ab-board__head">
            <span className="ab-board__eyebrow">{t('Hogarli today')}</span>
            <p>{t('Roatán and the Bay Islands, San Pedro Sula and Tegucigalpa')}</p>
          </div>
          {stats ? (
            <div className="ab-board__stats">
              <div><b>{fmtNumber(stats.listings)}</b><span>{t('homes, condos and lots listed')}</span></div>
              <div><b>{fmtNumber(stats.agencies + stats.agents)}</b><span>{t('agencies and realtors')}</span></div>
              <div><b>{fmtNumber(stats.developments)}</b><span>{t('new developments')}</span></div>
              <div><b>{fmtNumber(stats.cities)}</b><span>{t('cities and islands')}</span></div>
            </div>
          ) : (
            <div className="ab-board__stats">
              <div><b>3</b><span>{t('markets on one map')}</span></div>
              <div><b>0%</b><span>{t('commission from buyers')}</span></div>
              <div><b>EN · ES</b><span>{t('in English and Spanish')}</span></div>
            </div>
          )}
        </section>

        <section className="section ab-split">
          <h2><span className="lp-hl">{t('Who we are:')}</span> {t('a team that got tired of guessing')}</h2>
          <div className="ab-split__text">
            <p>{t('Roatán has no MLS. Listings are scattered across dozens of agency sites and Facebook groups, prices disagree, sold homes stay online and agents need no licence. Buyers who live thousands of miles away are left to piece it together. Hogarli brings the island’s listings into one place and makes the facts that protect your money visible.')}</p>
            <p>{t('We started on Roatán and now cover the mainland too. We build the tools agencies and developers use every day, so the listings buyers see stay current and honest.')}</p>
            {who.length > 0 && (
              <div className="ab-split__photos">
                {who.map((p) => <LpPhoto key={p.src} photo={p} lp={lp} />)}
              </div>
            )}
          </div>
        </section>

        <section className="section">
          <div className="section__head lp-head2">
            <h2><span className="lp-hl">{t('One platform,')}</span> {t('four sides of the market')}</h2>
          </div>
          <div className="ab-aud">
            {AUDIENCES.map((a) => {
              const ph = a.photo === 'development' ? audPhoto.development[0] : audPhoto.listing[li++];
              return (
              <article key={a.title} className="ab-aud__card lp-card">
                {ph && <span className="ab-aud__img"><OptImg src={ph.src} alt={ph.title} sizes="(max-width:560px) 100vw, (max-width:1080px) 50vw, 300px" /></span>}
                <span className="lp-ico"><Icon name={a.icon} size={20} /></span>
                <h3>{t(a.title)}</h3>
                <p className="ab-aud__text">{t(a.text)}</p>
                <ul className="ab-aud__list">
                  {a.points.map((p) => <li key={p}><Icon name="check" size={16} />{t(p)}</li>)}
                </ul>
                <Link className="link-accent" href={lp(a.href)}>{t(a.link)} <Icon name="arrowRight" size={16} /></Link>
              </article>
              );
            })}
          </div>
        </section>

        {rail.length > 0 && (
          <section className="section">
            <div className="section__head lp-head2 lp-head2--row">
              <h2><span className="lp-hl">{t('Live on Hogarli')}</span> {t('right now')}</h2>
              <Link className="btn btn--ghost" href={lp('/listings?deal=sale')}>{t('See all listings')}</Link>
            </div>
            <LpRail photos={rail} lp={lp} />
          </section>
        )}

        <section className="section">
          <div className="section__head lp-head2 lp-head2--center">
            <h2>{t('Built on three rules,')} <span className="lp-hl">{t('not on adjectives')}</span></h2>
          </div>
          <div className="ab-rules">
            {PRINCIPLES.map((p) => (
              <div key={p.title} className="lp-card">
                <span className="lp-ico"><Icon name={p.icon} size={20} /></span>
                <h3>{t(p.title)}</h3>
                <p className="small muted">{t(p.text)}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="section section--soft rounded ab-how">
          <div className="ab-how__head">
            <h2>{t('How Hogarli works,')} <span className="lp-hl">{t('step by step')}</span></h2>
            <p className="muted">{t('{site} is a listing platform, not a real-estate broker. We never handle deposits or purchase funds.', { site: SITE_NAME })}</p>
            <LpPhoto photo={howPhoto} lp={lp} className="ab-how__photo" />
          </div>
          <ol className="ab-steps">
            {STEPS.map((s, i) => (
              <li key={s.title}>
                <span className="ab-steps__n">{String(i + 1).padStart(2, '0')}</span>
                <div>
                  <b>{t(s.title)}</b>
                  <p className="small muted">{t(s.text)}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section className="section ab-co">
          <div>
            <h2><span className="lp-hl">{t('The company')}</span></h2>
            <p>{t('{site} is operated by {operator}. Listing details are published by the agency holding each property.', { site: SITE_NAME, operator: OPERATOR })}</p>
            <p className="small muted">
              <Link className="link-accent" href={lp('/press')}>{t('Press kit and data')}</Link>
              {' · '}<Link className="link-accent" href="/privacy">{t('Privacy policy')}</Link>
              {' · '}<Link className="link-accent" href="/terms">{t('Terms of use')}</Link>
            </p>
          </div>
          <div className="ab-co__card lp-card">
            <span className="ab-co__label">{t('Contacts')}</span>
            {CONTACT_EMAIL
              ? <a className="ab-co__mail" href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
              : <p className="small">{t('Use the enquiry form on any listing and mention “Hogarli support”.')}</p>}
            {wa && <a className="btn btn--wa" href={wa} target="_blank" rel="noreferrer"><Icon name="chat" size={18} />{t('Support on WhatsApp')}</a>}
            <SocialLinks />
          </div>
        </section>

        <Crumbs items={crumbs.map((c) => ({ ...c, name: t(c.name) }))} />
      </div>

      <section className={`lp-cta${ctaPhoto ? ' lp-cta--photo' : ''}`}>
        {ctaPhoto && <span className="lp-cta__bg" aria-hidden="true"><OptImg src={ctaPhoto.src} alt="" sizes="100vw" /></span>}
        <div className="lp-wrap lp-cta__in">
          <div>
            <h2>{t('Ready to find your place in Honduras?')}</h2>
            <p>{t('Search every listing for free, or bring your own listings to buyers already looking.')}</p>
          </div>
          <div className="lp-cta__btns">
            <Link className="btn btn--orange btn--lg" href={lp('/listings?deal=sale')}>
              <span className="lp-ar"><Icon name="arrowRight" size={16} /></span>{t('Browse listings')}
            </Link>
            <Link className="btn btn--lg lp-cta__ghost" href={lp('/for-agents')}>{t('For agents')}</Link>
          </div>
        </div>
      </section>
    </>
  );
}
