import type { Metadata } from 'next';
import { localized } from '@/lib/seoMeta';
import Link from 'next/link';
import Crumbs from '@/components/Crumbs';
import Icon from '@/components/Icon';
import { LpCta, LpLive } from '@/components/LpLive';
import { LpMosaic } from '@/components/LpPhotos';
import { landingPhotos } from '@/lib/landingPhotos';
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
  { href: '/agents/top/agencies', icon: 'users', title: 'Top agencies of the month', text: 'A monthly ranking of real-estate agencies on Hogarli, with past months in the archive.' },
  { href: '/agents/top/developers', icon: 'building', title: 'Top developers of the month', text: 'A monthly ranking of developers and their projects on Hogarli, with past months in the archive.', extra: { href: '/agents/top/archive', label: 'Archive' } },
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

const KIT = '/brand/kit';
/** Пресс-кіт: файли лежать у public/brand/kit, архив — public/brand/hogarli-press-kit.zip (перезбирається разом із файлами). */
const LOGOS: { name: string; note: string; img: string; dark?: boolean; files: [string, string][] }[] = [
  { name: 'Logo', note: 'For light backgrounds', img: `${KIT}/hogarli-logo-orange.png`, files: [['PNG', `${KIT}/hogarli-logo-orange.png`]] },
  { name: 'Logo, white', note: 'For dark backgrounds and photos', img: `${KIT}/hogarli-logo-white.png`, dark: true, files: [['PNG', `${KIT}/hogarli-logo-white.png`]] },
  { name: 'Logo, one colour', note: 'For print and monochrome layouts', img: `${KIT}/hogarli-logo-dark.png`, files: [['PNG', `${KIT}/hogarli-logo-dark.png`]] },
  { name: 'Symbol', note: 'Where space is tight', img: `${KIT}/hogarli-symbol-orange.svg`, files: [['SVG', `${KIT}/hogarli-symbol-orange.svg`], ['PNG', `${KIT}/hogarli-symbol-orange.png`]] },
  { name: 'Symbol, light', note: 'For dark backgrounds', img: `${KIT}/hogarli-symbol-light.svg`, dark: true, files: [['SVG', `${KIT}/hogarli-symbol-light.svg`], ['PNG', `${KIT}/hogarli-symbol-light.png`]] },
  { name: 'Symbol, dark', note: 'One colour', img: `${KIT}/hogarli-symbol-dark.svg`, files: [['SVG', `${KIT}/hogarli-symbol-dark.svg`], ['PNG', `${KIT}/hogarli-symbol-dark.png`]] },
];

const COLOURS: { name: string; token: string; hex: string; rgb: string }[] = [
  { name: 'Hogarli orange', token: '--orange', hex: '#FF4800', rgb: '255 72 0' },
  { name: 'Ink', token: '--ink', hex: '#0F0F10', rgb: '15 15 16' },
  { name: 'Soft grey', token: '--panel', hex: '#F4F4F2', rgb: '244 244 242' },
  { name: 'White', token: '--bg', hex: '#FFFFFF', rgb: '255 255 255' },
];

const DOS = [
  'Use the orange logo on white or light backgrounds, and the white logo on dark backgrounds or photos.',
  'Leave clear space around the logo at least the height of the symbol’s door.',
  'Write the name as Hogarli: capital H, the rest lowercase.',
];
const DONTS = [
  'Stretch, rotate, recolour or outline the logo, or add a shadow to it.',
  'Rebuild the wordmark in another font or put the symbol inside another shape.',
  'Write HOGARLI or Hogarlí, or use the logo to suggest Hogarli endorses a property.',
];


export default async function PressPage() {
  const lp = await getLp();
  const t = await getT();
  const photos = await landingPhotos();
  const lang = await getLang();
  const stats = await platformStats();
  const month = new Date().toLocaleDateString(intlLocale(lang), { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const mail = CONTACT_EMAIL ? `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent('Press enquiry')}` : '';
  const wa = CONTACT_WHATSAPP ? `https://wa.me/${CONTACT_WHATSAPP}?text=${encodeURIComponent('Press enquiry')}` : '';
  const crumbs = [{ name: 'Home', path: '/' }, { name: 'Press', path: PATH }];

  return (
    <>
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
          <a className="btn btn--lg hero__ghost" href="#press-kit">{t('Press kit')}</a>
          {wa && <a className="btn btn--lg hero__ghost" href={wa} target="_blank" rel="noopener">WhatsApp</a>}
        </div>
        {CONTACT_EMAIL && <p className="hero__note small">{CONTACT_EMAIL} · {t('English and Spanish. Tell us your deadline.')}</p>}
      </section>

      <LpMosaic photos={[photos.listings[0], photos.developments[0], photos.listings[1], photos.developments[1], photos.listings[2]].filter(Boolean)} lp={lp} notes={[
          { icon: 'chart', title: t('Hogarli Price Index'), text: t('Monthly, by city') },
          { icon: 'newspaper', title: t('Free to cite'), text: t('Name the source and link back') },
        ]} />

      {stats && (
        <section className="b2b-stats" aria-label={t('Hogarli in numbers')}>
          <div className="stat"><b>{fmtNumber(stats.listings)}</b><span>{t('homes, condos and lots listed')}</span></div>
          <div className="stat"><b>{fmtNumber(stats.developments)}</b><span>{t('new developments')}</span></div>
          <div className="stat"><b>{fmtNumber(stats.developers)}</b><span>{t('developer companies')}</span></div>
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
                {d.extra && (d.extra.href.endsWith('.csv')
                  ? <a className="link-under" href={d.extra.href} download>{t(d.extra.label)}</a>
                  : <Link className="link-under" href={lp(d.extra.href)}>{t(d.extra.label)}</Link>)}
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
            <h3>{t('Quick facts')}</h3>
            <dl className="b2b-facts">
              <div><dt>{t('Name')}</dt><dd>Hogarli</dd></div>
              <div><dt>{t('Markets')}</dt><dd>{t('Roatán and the Bay Islands, San Pedro Sula, Tegucigalpa')}</dd></div>
              <div><dt>{t('Languages')}</dt><dd>{t('English and Spanish')}</dd></div>
              <div><dt>{t('Operator')}</dt><dd>{OPERATOR}</dd></div>
              <div><dt>{t('Website')}</dt><dd>hogarli.com</dd></div>
            </dl>
          </div>
        </div>
      </section>

      <section className="section" id="press-kit">
        <div className="section__head b2b-head">
          <h2>{t('Press kit')}</h2>
          <p className="b2b-head__sub">{t('Logos, colours and type for articles, slides and partner pages. Everything in one archive, or file by file below.')}</p>
          <a className="btn btn--primary" href="/brand/hogarli-press-kit.zip" download><Icon name="download" size={18} />{t('Download the press kit (ZIP)')}</a>
        </div>
        <div className="b2b-kit">
          {LOGOS.map((l) => (
            <figure key={l.img} className="b2b-kit__item">
              <div className={`b2b-kit__view${l.dark ? ' b2b-kit__view--dark' : ''}`}>
                {/* eslint-disable-next-line @next/next/no-img-element -- файл показуємо як є, без оптимізації */}
                <img src={l.img} alt={`Hogarli ${t(l.name).toLowerCase()}`} loading="lazy" />
              </div>
              <figcaption>
                <b>{t(l.name)}</b>
                <span className="small muted">{t(l.note)}</span>
                <span className="b2b-kit__files">
                  {l.files.map(([kind, href]) => <a key={href} className="link-under" href={href} download>{kind}</a>)}
                </span>
              </figcaption>
            </figure>
          ))}
        </div>

        <h3 className="b2b-kit__h">{t('Colours')}</h3>
        <div className="b2b-swatches">
          {COLOURS.map((c) => (
            <div key={c.hex} className="b2b-swatch">
              <span className="b2b-swatch__chip" style={{ background: `var(${c.token})` }} />
              <b>{t(c.name)}</b>
              <span className="small muted">{c.hex} · RGB {c.rgb}</span>
            </div>
          ))}
        </div>

        <div className="b2b-rules">
          <div className="panel">
            <h3>{t('Typeface')}</h3>
            <p className="b2b-type">Inter</p>
            <p className="small muted">{t('Inter is free on Google Fonts. The wordmark is Inter Black; headings are Inter Semibold and text is Inter Regular.')}</p>
          </div>
          <div className="panel">
            <h3>{t('Please do')}</h3>
            <ul className="b2b-list b2b-list--do">{DOS.map((x) => <li key={x}><Icon name="check" size={16} />{t(x)}</li>)}</ul>
          </div>
          <div className="panel">
            <h3>{t('Please don’t')}</h3>
            <ul className="b2b-list b2b-list--dont">{DONTS.map((x) => <li key={x}><Icon name="close" size={16} />{t(x)}</li>)}</ul>
          </div>
        </div>
      </section>

      <LpLive
        title={t('Live numbers you can quote')}
        lead={t('Counts and median asking prices from the Hogarli catalogue, updated every day. Please cite “Hogarli” with a link.')}
        more={{ href: '/market/price-index', label: t('Hogarli Price Index') }}
        cities
      />
      <Crumbs items={crumbs.map((c) => ({ ...c, name: t(c.name) }))} />
    </div>
    <LpCta
      title={t('Need a number or a comment?')}
      text={t('Write to the Hogarli team for data, photos and interviews about property in Honduras.')}
      primary={mail ? { href: mail, label: t('Email the press team') } : { href: '/market/price-index', label: t('Hogarli Price Index') }}
      secondary={{ href: '/market', label: t('Read the market report') }}
      photo={17}
    />
    </>
  );
}
