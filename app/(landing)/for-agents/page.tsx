import type { Metadata } from 'next';
import { localized } from '@/lib/seoMeta';
import Link from 'next/link';
import Crumbs from '@/components/Crumbs';
import Faq from '@/components/Faq';
import CardShowcase from '@/components/CardShowcase';
import { LpCta, LpLive } from '@/components/LpLive';
import Icon from '@/components/Icon';
import { LpMosaic } from '@/components/LpPhotos';
import { landingPhotos } from '@/lib/landingPhotos';
import JsonLd from '@/components/JsonLd';
import PromoCapture from '@/components/PromoCapture';
import PeriodToggle from '@/components/PeriodToggle';
import { ADDON_SLOT_CENTS, listPlans, perMonth, periodCents, planHasApi, yearSavingPct, type Plan, type PlanCredit } from '@/lib/billing';
import { listPackages, PROMO_PRODUCTS, fmtMoney, type PromoProduct } from '@/lib/promo';
import { getT, getLp } from '@/lib/i18n/server';
import { breadcrumbLd, faqLd, graph } from '@/lib/seo';
import { CONTACT_EMAIL, SITE_NAME, SITE_URL } from '@/lib/site';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return localized('/for-agents', {
    title: `${t('List your Roatán properties for free')} | ${SITE_NAME} ${t('for agents')}`,
    description: t('Island agencies and agents list on Hogarli for free. We load your listings for you, enquiries go straight to your WhatsApp, and your agency gets its own page.'),
  });
}

const OFFER = [
  { icon: 'plus', title: 'Free for founding partners', text: 'No listing fees and no commission for the first 3 months for agencies that join early.' },
  { icon: 'inbox', title: 'Leads straight to you', text: 'Buyers contact the listing agent by WhatsApp, phone or the enquiry form. We never sit between you and your client.' },
  { icon: 'list', title: 'We load your listings', text: 'Send us your current stock and we publish it for you, linked back to your own site.' },
  { icon: 'building', title: 'Your agency page', text: 'A public profile with your team, every listing you hold and buyer reviews.' },
];

/** Без бази тарифи все одно показуємо: ті самі ціни й ліміти, що в billing_plans на проді (11.12.2026). */
const FALLBACK: Plan[] = [
  { id: 'free', audience: 'free', name: 'Free', blurb: 'Get started: a few listings and one project.', priceMonthCents: 0, priceYearCents: 0, currency: 'usd', maxListings: 10, maxDevelopments: 1, maxSeats: 2, credits: [], trialDays: 0, sort: 0, active: true, perDevelopment: false },
  { id: 'agency_pro', audience: 'agency', name: 'Pro', blurb: 'For a growing agency.', priceMonthCents: 4900, priceYearCents: 49000, currency: 'usd', maxListings: 60, maxDevelopments: 2, maxSeats: 6, credits: [{ product: 'featured', kind: 'listing', days: 7, count: 1 }, { product: 'bump', kind: 'listing', days: 1, count: 4 }], trialDays: 90, sort: 10, active: true, perDevelopment: false },
  { id: 'agency_business', audience: 'agency', name: 'Business', blurb: 'No limits, more promotion every month.', priceMonthCents: 12900, priceYearCents: 129000, currency: 'usd', maxListings: null, maxDevelopments: null, maxSeats: null, credits: [{ product: 'featured', kind: 'listing', days: 7, count: 3 }, { product: 'bump', kind: 'listing', days: 1, count: 15 }], trialDays: 90, sort: 20, active: true, perDevelopment: false },
];

/** Просування, яке має сенс для агента: окремі оголошення. */
const PROMOS: PromoProduct[] = ['featured', 'top', 'homepage', 'highlight', 'premium_agent', 'bump'];
/** Найдешевший пакет кожного формату на проді (promo_packages, 11.12.2026) — якщо база недоступна. */
const PROMO_FALLBACK: Partial<Record<PromoProduct, { cents: number; days: number }>> = {
  featured: { cents: 1500, days: 7 }, top: { cents: 2000, days: 7 }, homepage: { cents: 2500, days: 7 },
  highlight: { cents: 800, days: 7 }, premium_agent: { cents: 1500, days: 7 }, bump: { cents: 500, days: 1 },
};

const FAQ = [
  { q: 'What does it cost to list on Hogarli?', a: 'The Free plan costs nothing and keeps up to 10 listings published. Pro and Business start with 90 days free; after that you pay for 3 months or for a year. Hogarli does not take a share of your sales commission.' },
  { q: 'What happens if I go over my plan’s limit?', a: 'Nothing you have published is taken down. New listings are saved and wait until you switch to a bigger plan or add a single extra listing.' },
  { q: 'I have a promo code. Where do I enter it?', a: 'On the Plan tab of your agent dashboard. If you came from an invite link, the code is already filled in for you.' },
  { q: 'Do I get a digital business card?', a: 'Yes, on every plan, including Free. Your card page has a branded QR code, a “Save contact” button that adds you to the buyer’s phone, and buttons for WhatsApp, calls and Telegram. In your profile you can download the QR as PNG or SVG and a print-ready business card PDF.' },
  { q: 'Do buyers contact me or Hogarli?', a: 'You. WhatsApp messages and calls go straight to your phone. Enquiry forms and visit bookings arrive by email and, if you connect it, in Telegram the moment they are sent, and appear in your agent dashboard.' },
  { q: 'Can my whole team join?', a: 'Yes. The agency owner creates the agency and shares an invite code; each agent then publishes and manages their own listings, and the owner sees the whole agency’s enquiries.' },
  { q: 'Can I import my listings instead of typing them?', a: 'Yes. Upload an Excel or CSV file, connect an XML feed that syncs every night, or use the API on the Business plan. See [API & integrations](/docs/api).' },
  { q: 'Do buyers find my listings on Google?', a: 'Yes. Every listing, agency and agent profile has its own page in English and Spanish, with structured data that search engines read, and it appears in saved-search alerts that buyers receive by email.' },
  { q: 'Will my listings be duplicated or out of date?', a: 'Each listing keeps a link to its source and the agent who holds it. You can edit, pause or remove listings at any time from your dashboard.' },
];

export default async function ForAgentsPage() {
  const lp = await getLp();
  const t = await getT();
  const photos = await landingPhotos();
  const [plans, packages] = await Promise.all([
    listPlans().then((ps) => ps.filter((p) => p.audience === 'free' || p.audience === 'agency')).catch(() => [] as Plan[]),
    listPackages().catch(() => []),
  ]);
  const shown = (plans.length ? plans : FALLBACK).sort((a, b) => a.sort - b.sort);
  const paid = shown.filter((p) => p.priceMonthCents > 0);
  const best = paid.at(-1)?.id;
  const trial = Math.max(0, ...paid.map((p) => p.trialDays));
  const fromPrice = (product: PromoProduct) => {
    const ps = packages.filter((p) => p.product === product && p.kind === 'listing');
    if (!ps.length) {
      const f = packages.length ? null : PROMO_FALLBACK[product];
      return f ? { price: fmtMoney(f.cents, 'usd'), days: f.days } : null;
    }
    const min = ps.reduce((a, b) => (b.priceCents < a.priceCents ? b : a));
    return { price: fmtMoney(min.priceCents, min.currency), days: min.days };
  };
  const limit = (n: number | null, one: string, many: string, none: string) =>
    n == null ? t(none) : t(n === 1 ? one : many, { n });
  const credit = (c: PlanCredit) => {
    const what = t(PROMO_PRODUCTS[c.product]?.label ?? c.product);
    if (PROMO_PRODUCTS[c.product]?.once) return t('{n} × {what} every month', { n: c.count, what });
    return c.count > 1
      ? t('{n} × {what} for {days} days every month', { n: c.count, what, days: c.days })
      : t('{what} for {days} days every month', { what, days: c.days });
  };
  const crumbs = [{ name: 'Home', path: '/' }, { name: 'For agents', path: '/for-agents' }];
  return (
    <>
    <div className="wrap page">
      <JsonLd data={graph(breadcrumbLd(crumbs), faqLd(FAQ), {
        '@type': 'Service',
        name: `${SITE_NAME} for agents`,
        url: `${SITE_URL}/for-agents`,
        provider: { '@id': `${SITE_URL}/#organization` },
        areaServed: { '@type': 'Country', name: 'Honduras' },
        offers: shown.map((p) => ({
          '@type': 'Offer', name: p.name, price: (periodCents(p, 'quarter') / 100).toFixed(0), priceCurrency: p.currency.toUpperCase(),
        })),
      })} />

      <section className="hero hero--dark">
        <span className="hero__eyebrow">{t('For agencies and agents on Roatán')}</span>
        <h1>{t('Put your listings where Roatán buyers search')}</h1>
        <p className="hero__sub">
          {t('Buyers start in Google and AI assistants, and they want the whole island in one place. Hogarli gives them that, and sends every enquiry straight to the agent who holds the property.')}
        </p>
        <div className="hero__cta">
          <Link className="btn btn--orange btn--lg" href="/signup?as=agent">{t('Create a free agent account')} <Icon name="arrowRight" size={18} /></Link>
          {CONTACT_EMAIL && <a className="btn btn--lg hero__ghost" href={`mailto:${CONTACT_EMAIL}?subject=Founding%20partner`}>{t('Talk to us')}</a>}
        </div>
      </section>

      <LpMosaic photos={photos.listings} lp={lp} notes={[
          { icon: 'inbox', title: t('Leads straight to you'), text: t('WhatsApp, calls and forms') },
          { icon: 'chart', title: t('Analytics every month'), text: t('Views, contacts and leads') },
        ]} />

      <PromoCapture />

      <section className="section">
        <div className="section__head"><h2>{t('What you get')}</h2></div>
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

      <CardShowcase t={t} lp={lp} variant="agents" />

      <section className="section section--soft rounded">
        <div className="cta">
          <div>
            <h2>{t('Sell land faster with a land passport')}</h2>
            <p className="muted" style={{ fontSize: 16, margin: '12px 0 20px' }}>
              {t('Answer the eight questions every land buyer asks (title, road, power, water, survey, permit, zone, slope) once, on the listing. Complete lots get a readiness badge, their own filter and a PDF report buyers forward to their lawyers.')}
            </p>
            <Link className="btn btn--primary" href={lp('/land-passport')}>{t('How the land passport works')}</Link>
          </div>
          <div className="panel">
            <h3>{t('Getting started')}</h3>
            <ol className="steps-list">
              <li>{t('Create an agent account, or join your agency with its invite code.')}</li>
              <li>{t('Publish listings from your dashboard, or send us your stock to load.')}</li>
              <li>{t('Answer enquiries on WhatsApp and track views and leads in one place.')}</li>
            </ol>
          </div>
        </div>
      </section>

      <section className="section b2b-period" id="plans" data-period="quarter">
        <div className="section__head b2b-head">
          <h2>{t('Plans for agents and agencies')}</h2>
          <p className="b2b-head__sub">
            {trial > 0
              ? t('Start free and stay free for up to {n} listings. Paid plans begin with {days} days free, then you pay for 3 months or for a year.', { n: shown.find((p) => p.priceMonthCents === 0)?.maxListings ?? 10, days: trial })
              : t('Pay for 3 months or for a year.')}
          </p>
          <PeriodToggle saving={Math.max(0, ...paid.map(yearSavingPct))} />
        </div>
        <div className="b2b-plans">
          {shown.map((p) => {
            const saving = yearSavingPct(p);
            const free = p.priceMonthCents === 0;
            return (
              <article key={p.id} className={`b2b-plan${p.id === best ? ' b2b-plan--best' : ''}`}>
                <div className="b2b-plan__top">
                  <h3>{t(p.name)}</h3>
                  {p.id === best && <span className="b2b-plan__tag">{t('Most reach')}</span>}
                </div>
                {free ? (
                  <div>
                    <div className="b2b-plan__price"><b>{fmtMoney(0, p.currency)}</b><span>{t('forever')}</span></div>
                    <p className="b2b-plan__year small">{t('No card needed')}</p>
                  </div>
                ) : (['quarter', 'year'] as const).map((iv) => (
                  <div key={iv} data-show={iv}>
                    <div className="b2b-plan__price">
                      <b>{fmtMoney(perMonth(p, iv), p.currency)}</b>
                      <span>{t('a month')}</span>
                    </div>
                    <p className="b2b-plan__year small">
                      {t(iv === 'year' ? '{sum} a year' : '{sum} for 3 months', { sum: fmtMoney(periodCents(p, iv), p.currency) })}
                      {iv === 'year' && saving ? ` · ${t('save {n}%', { n: saving })}` : ''}
                    </p>
                  </div>
                ))}
                <p className="b2b-plan__blurb">{t(p.blurb)}</p>
                <ul className="b2b-plan__list">
                  <li><Icon name="check" size={16} />{limit(p.maxListings, 'Up to {n} published listing', 'Up to {n} published listings', 'Unlimited listings')}</li>
                  <li><Icon name="check" size={16} />{limit(p.maxDevelopments, '{n} new development', '{n} new developments', 'Unlimited new developments')}</li>
                  <li><Icon name="check" size={16} />{limit(p.maxSeats, 'Up to {n} team member', 'Up to {n} team members', 'Unlimited team members')}</li>
                  {p.credits.map((c) => <li key={`${c.product}-${c.kind}`}><Icon name="check" size={16} />{credit(c)}</li>)}
                  {planHasApi(p) && <li><Icon name="check" size={16} />{t('API for your PMS or CRM')}</li>}
                  {p.trialDays > 0 && <li><Icon name="check" size={16} />{t('{n} days free to start', { n: p.trialDays })}</li>}
                </ul>
                <Link className={`btn btn--block ${p.id === best ? 'btn--primary' : 'btn--ghost'}`} href="/signup?as=agent">
                  {t(free ? 'Create a free account' : 'Start free trial')}
                </Link>
              </article>
            );
          })}
        </div>
        <p className="small muted b2b-note">
          {t('Over the limit? Nothing gets taken down: switch plans or add one more listing for {price}. No commission on your sales, and promo codes go in on the Plan tab of your dashboard.', { price: fmtMoney(ADDON_SLOT_CENTS, 'usd') })}
        </p>
      </section>

      <section className="section section--soft rounded">
        <div className="section__head b2b-head">
          <h2>{t('Extra reach when you need it')}</h2>
          <p className="b2b-head__sub">{t('Promote a single listing for a day, a week or a month, on any plan. Paid with PayPal in your dashboard.')}</p>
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
                  {from && <p className="b2b-promo__price">{p.once ? t('{price} each time', { price: from.price }) : t('from {price} for {days} days', { price: from.price, days: from.days })}</p>}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <LpLive
        title={t('The market your listings join')}
        lead={t('Live numbers from the Hogarli catalogue: how many homes are listed, what they ask and where.')}
        more={{ href: '/market/price-index', label: t('Hogarli Price Index') }}
        cities
      />

      <section className="section prose prose--flush lp-faq">
        <h2>{t('Questions from agents')}</h2>
        <Faq items={FAQ} open={2} />
      </section>
      <Crumbs items={crumbs.map((c) => ({ ...c, name: t(c.name) }))} />
    </div>
    <LpCta
      title={t('Start with the Free plan')}
      text={t('Publish up to 10 listings for free, answer buyers on your own WhatsApp and upgrade when you need more.')}
      primary={{ href: '/signup?as=agent', label: t('Create a free account') }}
      secondary={{ href: '/docs/api', label: t('API & integrations') }}
      photo={15}
    />
    </>
  );
}
