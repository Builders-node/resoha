import type { Metadata } from 'next';
import { localized } from '@/lib/seoMeta';
import Link from 'next/link';
import Crumbs from '@/components/Crumbs';
import Icon from '@/components/Icon';
import JsonLd from '@/components/JsonLd';
import { platformStats } from '@/lib/platformStats';
import { fmtNumber } from '@/lib/format';
import { intlLocale } from '@/lib/i18n';
import { getT, getLp, getLang } from '@/lib/i18n/server';
import { breadcrumbLd, graph } from '@/lib/seo';
import { CONTACT_EMAIL, CONTACT_WHATSAPP, OPERATOR, SITE_NAME, SITE_URL } from '@/lib/site';

const PATH = '/press';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return localized(PATH, {
    title: `${t('Press: data and comment on property in Honduras')} | ${SITE_NAME}`,
    description: t('Press contact, citable figures and logos. Prices per m², rents and yields in Roatán, San Pedro Sula and Tegucigalpa, the market report and monthly rankings.'),
  });
}

/**
 * Дані, які журналісти можуть цитувати. Нові публічні рейтинги (агентства, забудовники) додаються сюди ж —
 * картка з адресою, назвою й одним реченням про те, що в ній.
 */
const PRESS_DATA: { href: string; icon: string; title: string; text: string; extra?: { href: string; label: string } }[] = [
  { href: '/market/price-index', icon: 'chart', title: 'Hogarli Price Index', text: 'Monthly asking price per m², rents and gross yields in Roatán, San Pedro Sula and Tegucigalpa, with the number of listings behind each figure.', extra: { href: '/market/price-index/data.csv', label: 'Download CSV' } },
  { href: '/market', icon: 'trendUp', title: 'Roatán market report', text: 'Inventory, sales, asking and sold prices, closing costs, taxes and holiday-rental occupancy, every figure with its source.' },
  { href: '/agents/top', icon: 'star', title: 'Top agents of the month', text: 'A monthly ranking of agents by listing quality, how fast they answer buyers and buyer reviews. The method is on the page.' },
  { href: '/rental-yield-calculator', icon: 'calc', title: 'Rental yield calculator', text: 'What a holiday or long-term rental earns in Honduras once costs are paid.' },
  { href: '/land-passport', icon: 'deed', title: 'Land passport', text: 'The eight checks every land buyer should make, from title to slope, and how listings show them.' },
];

const TOPICS = [
  'Foreign buyers and the Roatán market',
  'Land titles, surveys and buying safely from abroad',
  'New developments and buying off-plan',
  'Holiday and long-term rental yields',
  'Hondurans abroad buying a home at home',
  'Prices in San Pedro Sula and Tegucigalpa',
];

const LOGOS = [
  { href: '/brand/hogarli-symbol-orange.svg', label: 'Symbol, orange (SVG)' },
  { href: '/brand/hogarli-symbol-dark.svg', label: 'Symbol, dark (SVG)' },
  { href: '/icon-512.png', label: 'App icon (PNG, 512 px)' },
];

export default async function PressPage() {
  const lp = await getLp();
  const t = await getT();
  const lang = await getLang();
  const stats = await platformStats();
  const month = new Date().toLocaleDateString(intlLocale(lang), { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const mail = CONTACT_EMAIL ? `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent('Press enquiry')}` : '';
  const wa = CONTACT_WHATSAPP ? `https://wa.me/${CONTACT_WHATSAPP}?text=${encodeURIComponent('Press enquiry')}` : '';
  const crumbs = [{ name: 'Home', path: '/' }, { name: 'Press', path: PATH }];

  return (
    <div className="wrap page">
      <JsonLd data={graph(breadcrumbLd(crumbs), {
        '@type': 'WebPage',
        url: `${SITE_URL}${PATH}`,
        name: `${SITE_NAME} press`,
        about: { '@id': `${SITE_URL}/#organization` },
        ...(CONTACT_EMAIL ? { mainEntity: { '@type': 'ContactPoint', contactType: 'press', email: CONTACT_EMAIL, availableLanguage: ['English', 'Spanish'] } } : {}),
      })} />

      <section className="hero hero--dark">
        <span className="hero__eyebrow">{t('For press')}</span>
        <h1>{t('Data and comment on property in Honduras')}</h1>
        <p className="hero__sub">
          {t('Hogarli tracks listings, prices and rents in Roatán, San Pedro Sula and Tegucigalpa. Cite our figures with a link, ask us for a comment or request a dataset for your story.')}
        </p>
        <div className="hero__cta">
          {mail && <a className="btn btn--orange btn--lg" href={mail}>{t('Email the press team')} <Icon name="arrowRight" size={18} /></a>}
          {wa && <a className="btn btn--lg hero__ghost" href={wa} target="_blank" rel="noopener">WhatsApp</a>}
        </div>
        {CONTACT_EMAIL && <p className="hero__note small">{CONTACT_EMAIL} · {t('English and Spanish. Tell us your deadline.')}</p>}
      </section>

      {stats && (
        <section className="b2b-stats" aria-label={t('Hogarli in numbers')}>
          <div className="stat"><b>{fmtNumber(stats.listings)}</b><span>{t('homes, condos and lots listed')}</span></div>
          <div className="stat"><b>{fmtNumber(stats.developments)}</b><span>{t('new developments')}</span></div>
          <div className="stat"><b>{fmtNumber(stats.agents)}</b><span>{t('agents with live listings')}</span></div>
          <div className="stat"><b>{fmtNumber(stats.cities)}</b><span>{t('cities and islands')}</span></div>
        </section>
      )}

      <section className="section">
        <div className="section__head"><h2>{t('Data you can cite')}</h2></div>
        <div className="guide-list guide-list--wide b2b-data">
          {PRESS_DATA.map((d) => (
            <div key={d.href} className="guide-card">
              <span className="fact__ico"><Icon name={d.icon} size={20} /></span>
              <b>{t(d.title)}</b>
              <p className="small muted">{t(d.text)}</p>
              <span className="b2b-data__links">
                <Link className="link-under" href={lp(d.href)}>{t('Open')}</Link>
                {d.extra && <a className="link-under" href={d.extra.href} download>{t(d.extra.label)}</a>}
              </span>
            </div>
          ))}
        </div>
      </section>

      <section className="section section--soft rounded">
        <div className="cta">
          <div className="prose prose--flush">
            <h2>{t('What we can comment on')}</h2>
            <ul>
              {TOPICS.map((x) => <li key={x}>{t(x)}</li>)}
            </ul>
          </div>
          <div className="panel">
            <h3>{t('How to cite Hogarli')}</h3>
            <p className="small muted">{t('Our figures are free to quote. Name the source as “Hogarli” with a link to the page you used, and give the month: prices and counts change as listings come and go.')}</p>
            <p className="b2b-cite">{t('Source: Hogarli, hogarli.com, {month}', { month })}</p>
            <p className="small muted">{t('Need a cut we do not publish, such as one area, one property type or a longer period? Ask, and we will tell you what the data can and cannot show.')}</p>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="cta">
          <div className="prose prose--flush">
            <h2>{t('About Hogarli')}</h2>
            <p>
              {t('{site} is a property marketplace for Honduras: Roatán and the Bay Islands, San Pedro Sula and Tegucigalpa. Agencies, agents and developers publish their listings, and every listing links back to whoever holds it. Hogarli is a listing platform, not a broker, and is operated by {operator}.', { site: SITE_NAME, operator: OPERATOR })}
            </p>
            <p><Link className="link-accent" href={lp('/about')}>{t('More about Hogarli')}</Link></p>
          </div>
          <div className="panel">
            <h3>{t('Logos')}</h3>
            <p className="small muted">{t('Use the logo as it is, on a light background, with enough space around it.')}</p>
            <ul className="b2b-files">
              {LOGOS.map((l) => (
                <li key={l.href}>
                  <a className="with-ico" href={l.href} download><Icon name="download" size={16} />{t(l.label)}</a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>
      <Crumbs items={crumbs.map((c) => ({ ...c, name: t(c.name) }))} />
    </div>
  );
}
