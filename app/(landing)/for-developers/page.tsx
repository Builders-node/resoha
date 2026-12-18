import type { Metadata } from 'next';
import { localized } from '@/lib/seoMeta';
import Link from 'next/link';
import Crumbs from '@/components/Crumbs';
import Faq from '@/components/Faq';
import CardShowcase from '@/components/CardShowcase';
import Icon from '@/components/Icon';
import { LpMosaic } from '@/components/LpPhotos';
import { landingPhotos } from '@/lib/landingPhotos';
import JsonLd from '@/components/JsonLd';
import { listPlans, perMonth, periodCents, planHasApi, PROJECT_DISCOUNT_PCT, yearSavingPct, type Plan } from '@/lib/billing';
import PeriodToggle from '@/components/PeriodToggle';
import { listPackages, PROMO_PRODUCTS, fmtMoney, type PromoProduct } from '@/lib/promo';
import { platformStats } from '@/lib/platformStats';
import { fmtNumber } from '@/lib/format';
import { getT, getLp } from '@/lib/i18n/server';
import { breadcrumbLd, faqLd, graph } from '@/lib/seo';
import { CONTACT_EMAIL, CONTACT_WHATSAPP, SITE_NAME, SITE_URL } from '@/lib/site';

const PATH = '/for-developers';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return localized(PATH, {
    title: `${t('Sell your project on Hogarli: plans and promotion for developers')} | ${SITE_NAME}`,
    description: t('A full project page with live prices and units, enquiries straight to your sales team and a monthly report. From $149 a month per project, with a 14-day free trial.'),
  });
}

const OFFER = [
  { icon: 'building', title: 'A full project page', text: 'Prices, a unit grid with what is still available, layouts, construction progress, documents and your sales office hours.' },
  { icon: 'chat', title: 'Enquiries straight to sales', text: 'WhatsApp messages, calls and visit bookings reach your team the moment they are sent. Every lead lands in your CRM with its source.' },
  { icon: 'chart', title: 'A report every month', text: 'Views, contacts, leads and units sold for each project, so you see what the page brings in.' },
  { icon: 'bell', title: 'Buyers who follow you', text: 'Buyers follow the project and get your news, new prices and construction updates without you chasing them.' },
];

const STEPS = [
  'Create a free account and add your company.',
  'Add the project: prices, units, layouts and photos. Or import your price list from a spreadsheet.',
  'Start the 14-day trial, answer enquiries and read your report at the end of the month.',
];

/** Без бази тарифи все одно показуємо: ті самі ціни, що в міграції 0076. */
const FALLBACK: Plan[] = [
  { id: 'developer', audience: 'developer', name: 'Proyecto', blurb: 'One project with prices, unit grid and layouts. Enquiries reach your WhatsApp the moment they arrive, plus a monthly report.', priceMonthCents: 14900, priceYearCents: 149000, currency: 'usd', maxListings: null, maxDevelopments: null, maxSeats: 5, credits: [{ product: 'featured', kind: 'development', days: 7, count: 1 }], trialDays: 14, sort: 30, active: true, perDevelopment: true },
  { id: 'developer_plus', audience: 'developer', name: 'Proyecto Pro', blurb: 'Everything in Proyecto, plus a featured project all month, a homepage spot and news to everyone who follows the project.', priceMonthCents: 34900, priceYearCents: 349000, currency: 'usd', maxListings: null, maxDevelopments: null, maxSeats: null, credits: [{ product: 'featured', kind: 'development', days: 30, count: 1 }, { product: 'homepage', kind: 'listing', days: 7, count: 1 }], trialDays: 14, sort: 40, active: true, perDevelopment: true },
  { id: 'developer_ventas', audience: 'developer', name: 'Hogarli Ventas', blurb: 'Hogarli runs sales for the project: lead handling, viewings, reports. Six months minimum, set up by our team.', priceMonthCents: 99000, priceYearCents: 0, currency: 'usd', maxListings: null, maxDevelopments: null, maxSeats: null, credits: [{ product: 'featured', kind: 'development', days: 30, count: 1 }, { product: 'homepage', kind: 'listing', days: 30, count: 1 }], trialDays: 0, sort: 50, active: false, perDevelopment: true },
];

/** Просування, яке має сенс для забудовника: сам ЖК і його квартири (вони — звичайні оголошення). */
// форматы для ЖК (0084) первыми: спецпредложение, рекомендации на чужих ЖК, логотип на карте
const PROMOS: PromoProduct[] = ['featured', 'offer', 'recommend', 'map_logo', 'top', 'homepage'];

const FAQ = [
  { q: 'How is the price counted?', a: 'Per project, paid for 3 months or for a year. Two projects on Proyecto cost $894 for 3 months; from the third project on, each one is 20% off. Paying for a year costs the same as ten months.' },
  { q: 'Is there a free trial?', a: 'Yes. Proyecto and Proyecto Pro start with 14 days free, and you can cancel from your dashboard before the trial ends.' },
  { q: 'Do you take a commission on sales?', a: 'No. On Proyecto and Proyecto Pro you pay the plan and any promotion you choose, nothing on the units you sell. Buyers contact your sales team directly.' },
  { q: 'Can my whole sales team work in one account?', a: 'Yes. Proyecto includes five team members and Proyecto Pro has no limit. Each person signs in with their own account.' },
  { q: 'Can you load our price list for us?', a: 'Import prices and units from a spreadsheet in your dashboard, or send the file to our team and we will load it.' },
];

function contactHref(subject: string) {
  if (CONTACT_WHATSAPP) return `https://wa.me/${CONTACT_WHATSAPP}?text=${encodeURIComponent(subject)}`;
  if (CONTACT_EMAIL) return `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(subject)}`;
  return '';
}

export default async function ForDevelopersPage() {
  const lp = await getLp();
  const t = await getT();
  const photos = await landingPhotos();
  const [stats, plans, packages] = await Promise.all([
    platformStats(),
    listPlans(true).then((ps) => ps.filter((p) => p.audience === 'developer')).catch(() => [] as Plan[]),
    listPackages().catch(() => []),
  ]);
  // тарифи «за проєкт», активні й «Ventas», що вмикається вручну
  const shown = (plans.length ? plans : FALLBACK).filter((p) => p.active || p.id === 'developer_ventas').sort((a, b) => a.sort - b.sort);
  const best = shown.filter((p) => p.active).at(-1)?.id;
  const fromPrice = (product: PromoProduct) => {
    const ps = packages.filter((p) => p.product === product && (PROMO_PRODUCTS[product].kinds.includes('development') ? p.kind === 'development' : p.kind === 'listing'));
    if (!ps.length) return null;
    const min = ps.reduce((a, b) => (b.priceCents < a.priceCents ? b : a));
    return { price: fmtMoney(min.priceCents, min.currency), days: min.days };
  };
  const talk = contactHref('Hogarli for developers');
  const crumbs = [{ name: 'Home', path: '/' }, { name: 'For developers', path: PATH }];

  return (
    <>
    <div className="wrap page">
      <JsonLd data={graph(breadcrumbLd(crumbs), faqLd(FAQ), {
        '@type': 'Service',
        name: `${SITE_NAME} for developers`,
        url: `${SITE_URL}${PATH}`,
        provider: { '@id': `${SITE_URL}/#organization` },
        areaServed: { '@type': 'Country', name: 'Honduras' },
        offers: shown.filter((p) => p.active).map((p) => ({
          '@type': 'Offer', name: p.name, price: (periodCents(p, 'quarter') / 100).toFixed(0), priceCurrency: p.currency.toUpperCase(),
        })),
      })} />

      <section className="hero hero--dark">
        <span className="hero__eyebrow">{t('For developers')}</span>
        <h1>{t('Sell your project to buyers already looking at Honduras')}</h1>
        <p className="hero__sub">
          {t('Buyers from the US, Canada and Honduras compare Roatán, San Pedro Sula and Tegucigalpa on Hogarli. Give your project a page with live prices and units, and get every enquiry the moment it is sent.')}
        </p>
        <div className="hero__cta">
          <Link className="btn btn--orange btn--lg" href="/signup?as=agent">{t('Start a 14-day free trial')} <Icon name="arrowRight" size={18} /></Link>
          {talk && <a className="btn btn--lg hero__ghost" href={talk} target="_blank" rel="noopener">{t('Talk to our team')}</a>}
        </div>
      </section>

      <LpMosaic photos={photos.developments} lp={lp} notes={[
          { icon: 'building', title: t('A full project page'), text: t('Prices and units, always current') },
          { icon: 'bell', title: t('Buyers who follow you'), text: t('News and construction updates') },
        ]} />

      {stats && (
        <section className="b2b-stats" aria-label={t('Hogarli today')}>
          <div className="stat"><b>{fmtNumber(stats.listings)}</b><span>{t('homes, condos and lots listed')}</span></div>
          <div className="stat"><b>{fmtNumber(stats.developments)}</b><span>{t('new developments')}</span></div>
          <div className="stat"><b>{fmtNumber(stats.developers)}</b><span>{t('developer companies')}</span></div>
          <div className="stat"><b>{fmtNumber(stats.cities)}</b><span>{t('cities and islands')}</span></div>
        </section>
      )}

      <section className="section">
        <div className="section__head"><h2>{t('What your project gets')}</h2></div>
        <div className="grid grid--4 facts">
          {OFFER.map((o) => (
            <div key={o.title} className="fact">
              <span className="fact__ico"><Icon name={o.icon} size={22} /></span>
              <h3>{t(o.title)}</h3>
              <p className="small muted">{t(o.text)}</p>
            </div>
          ))}
        </div>
      </section>

      <CardShowcase t={t} lp={lp} variant="business" />

      <section className="section b2b-period" id="plans" data-period="quarter">
        <div className="section__head b2b-head">
          <h2>{t('Plans per project')}</h2>
          <p className="b2b-head__sub">
            {t('Pay for 3 months or for a year. Each project is billed on its own; from the third project, {pct}% off each one.', { pct: PROJECT_DISCOUNT_PCT })}
          </p>
          <PeriodToggle saving={Math.max(0, ...shown.filter((p) => p.active).map(yearSavingPct))} />
        </div>
        <div className="b2b-plans">
          {shown.map((p) => {
            const saving = yearSavingPct(p);
            const seats = p.maxSeats == null ? t('Unlimited team members') : t('Up to {n} team members', { n: p.maxSeats });
            return (
              <article key={p.id} className={`b2b-plan${p.id === best ? ' b2b-plan--best' : ''}`}>
                <div className="b2b-plan__top">
                  <h3>{p.name}</h3>
                  {p.id === best && <span className="b2b-plan__tag">{t('Most reach')}</span>}
                </div>
                {p.active && p.priceYearCents ? (
                  <>
                    {(['quarter', 'year'] as const).map((iv) => (
                      <div key={iv} data-show={iv}>
                        <div className="b2b-plan__price">
                          <b>{fmtMoney(perMonth(p, iv), p.currency)}</b>
                          <span>{t('a month per project')}</span>
                        </div>
                        <p className="b2b-plan__year small">
                          {t(iv === 'year' ? '{sum} a year' : '{sum} for 3 months', { sum: fmtMoney(periodCents(p, iv), p.currency) })}
                          {iv === 'year' && saving ? ` · ${t('save {n}%', { n: saving })}` : ''}
                        </p>
                      </div>
                    ))}
                  </>
                ) : (
                  <>
                    <div className="b2b-plan__price">
                      {!p.active && <span className="b2b-plan__from">{t('from')}</span>}
                      <b>{fmtMoney(p.priceMonthCents, p.currency)}</b>
                      <span>{t('a month per project')}</span>
                    </div>
                    <p className="b2b-plan__year small">{t('Billed monthly, by agreement')}</p>
                  </>
                )}
                <p className="b2b-plan__blurb">{t(p.blurb)}</p>
                <ul className="b2b-plan__list">
                  <li><Icon name="check" size={16} />{seats}</li>
                  {planHasApi(p) && <li><Icon name="check" size={16} />{t('API for your PMS or CRM')}</li>}
                  {p.credits.map((c) => (
                    <li key={`${c.product}-${c.kind}`}>
                      <Icon name="check" size={16} />
                      {t(c.days >= 30 ? '{what} all month' : '{what} for {days} days every month', { what: t(PROMO_PRODUCTS[c.product]?.label ?? c.product), days: c.days })}
                    </li>
                  ))}
                  {p.trialDays > 0 && <li><Icon name="check" size={16} />{t('{n} days free to start', { n: p.trialDays })}</li>}
                </ul>
                {p.active
                  ? <Link className={`btn btn--block ${p.id === best ? 'btn--primary' : 'btn--ghost'}`} href="/signup?as=agent">{t('Start free trial')}</Link>
                  : talk
                    ? <a className="btn btn--block btn--ghost" href={talk} target="_blank" rel="noopener">{t('Talk to our team')}</a>
                    : null}
              </article>
            );
          })}
        </div>
      </section>

      <section className="section section--soft rounded">
        <div className="section__head b2b-head">
          <h2>{t('Extra reach when you need it')}</h2>
          <p className="b2b-head__sub">{t('Promote the project or single units for a week or a month, on any plan. Paid by card in your dashboard.')}</p>
        </div>
        <div className="b2b-promos">
          {PROMOS.map((key) => {
            const p = PROMO_PRODUCTS[key];
            const from = fromPrice(key);
            return (
              <div key={key} className="b2b-promo">
                <span className="fact__ico"><Icon name={p.icon} size={20} /></span>
                <div>
                  <h3>{t(p.label)}</h3>
                  <p className="small muted">{t(p.blurb)}</p>
                  {from && <p className="b2b-promo__price">{t('from {price} for {days} days', { price: from.price, days: from.days })}</p>}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section className="section">
        <div className="cta">
          <div className="prose prose--flush">
            <h2>{t('How to start')}</h2>
            <ol className="steps-list">
              {STEPS.map((s) => <li key={s}>{t(s)}</li>)}
            </ol>
          </div>
          <div className="panel">
            <h3>{t('Already listed on Hogarli?')}</h3>
            <p className="small muted">
              {t('If your project is already on the site, we can hand the company over to you with everything on it: projects, units, photos and price history.')}
            </p>
            {talk
              ? <a className="btn btn--primary" href={talk} target="_blank" rel="noopener">{t('Claim your company')}</a>
              : <Link className="btn btn--primary" href={lp('/developers')}>{t('Find your company')}</Link>}
          </div>
        </div>
      </section>

      <section className="prose prose--flush lp-faq">
        <h2>{t('Questions from developers')}</h2>
        <Faq items={FAQ} open={2} />
      </section>

      <Crumbs items={crumbs.map((c) => ({ ...c, name: t(c.name) }))} />
    </div>
      <section className="lp-cta">
        <div className="lp-wrap lp-cta__in">
          <div>
            <h2>{t('Put your project in front of buyers this week')}</h2>
            <p>{t('Set up takes an afternoon. The first 14 days are on us.')}</p>
          </div>
          <div className="lp-cta__btns">
            <Link className="btn btn--orange btn--lg" href="/signup?as=agent">{t('Start free trial')}</Link>
            {talk && <a className="btn btn--lg lp-cta__ghost" href={talk} target="_blank" rel="noopener">{t('Talk to our team')}</a>}
          </div>
        </div>
      </section>
    </>
  );
}
