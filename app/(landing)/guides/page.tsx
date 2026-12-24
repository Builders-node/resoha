import type { Metadata } from 'next';
import { localized } from '@/lib/seoMeta';
import Link from 'next/link';
import BlogCover from '@/components/BlogCover';
import Crumbs from '@/components/Crumbs';
import Faq from '@/components/Faq';
import Icon from '@/components/Icon';
import JsonLd from '@/components/JsonLd';
import { LpMosaic } from '@/components/LpPhotos';
import { LpCta, LpLive, LpSteps } from '@/components/LpLive';
import type { Guide } from '@/lib/content/guides';
import { localizeContent } from '@/lib/content/localize';
import { textCovers } from '@/lib/content/covers';
import { getGuides } from '@/lib/content/store';
import { landingPhotos } from '@/lib/landingPhotos';
import { fmtDate, fmtNumber } from '@/lib/format';
import { makeT } from '@/lib/i18n';
import { getLang, getLp, getT } from '@/lib/i18n/server';
import { breadcrumbLd, faqLd, graph } from '@/lib/seo';
import { SITE_NAME, SITE_URL } from '@/lib/site';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return localized('/guides', {
    title: `${t('Honduras property buying guides')} | ${SITE_NAME}`,
    description: t('Plain-language guides to buying property in Honduras: Roatán for foreigners, buying from the USA, home loans for Hondurans abroad, San Pedro Sula, Tegucigalpa and how to avoid scams.'),
  });
}

/** Группы гайдов по задаче покупателя; гайд, не попавший ни в одну, уходит в последнюю. */
const GROUPS: { title: string; lead: string; slugs: string[] }[] = [
  {
    title: 'Before you buy',
    lead: 'Who can own property, how a purchase works, what it costs and how to check the title and the seller.',
    slugs: ['can-foreigners-buy-property-in-roatan', 'how-to-buy-property-in-roatan', 'roatan-closing-costs', 'how-to-check-land-title-in-roatan', 'honduras-real-estate-scams', 'buying-property-in-honduras-from-the-us'],
  },
  {
    title: 'Where to live',
    lead: 'Areas compared side by side, safety, the cost of living and the choice between a condo and a house.',
    slugs: ['best-areas-to-live-in-roatan', 'west-end-vs-west-bay', 'sandy-bay-vs-french-harbour', 'is-roatan-safe', 'cost-of-living-in-roatan', 'condo-vs-house-in-roatan', 'roatan-vs-costa-rica-panama-belize-mexico'],
  },
  {
    title: 'Mainland Honduras, loans and income',
    lead: 'Buying in San Pedro Sula and Tegucigalpa, home loans for Hondurans abroad and what a rental really earns.',
    slugs: ['buying-property-in-san-pedro-sula', 'buying-property-in-tegucigalpa', 'honduras-home-loans-for-hondurans-abroad', 'roatan-rental-income'],
  },
];

const PATH = [
  { slug: 'can-foreigners-buy-property-in-roatan', text: 'Foreign ownership, the 3,000 m² rule and when you need a company.' },
  { slug: 'how-to-buy-property-in-roatan', text: 'Offer, deposit, due diligence, notary and registry, in order.' },
  { slug: 'roatan-closing-costs', text: 'Transfer tax, notary, registry and lawyer: what to add to the price.' },
  { slug: 'how-to-check-land-title-in-roatan', text: 'How you and your lawyer confirm the seller really owns it.' },
];

const FAQ = [
  { q: 'Are these guides free?', a: 'Yes. Every guide is free to read and share, with no sign-up. Journalists are welcome to quote them with a link.' },
  { q: 'Who writes the guides?', a: 'Taras Chaus, CBDO at Hogarli, from official sources, Honduran law and conversations with local attorneys and agents. Every figure links to the source it comes from.' },
  { q: 'How often are they updated?', a: 'We check the figures in each guide at least twice a year and whenever a law or fee changes. The date of the last update is on every card and at the top of every guide.' },
  { q: 'Are the guides legal advice?', a: 'No. They are general information to help you ask the right questions. Always confirm each step with a Honduran attorney before you pay a deposit.' },
  { q: 'Where do I start?', a: 'Read [can foreigners buy property](/guides/can-foreigners-buy-property-in-roatan) first, then [how to buy, step by step](/guides/how-to-buy-property-in-roatan) and [closing costs](/guides/roatan-closing-costs).' },
  { q: 'Are the guides available in Spanish?', a: 'Yes. Switch the language at the top of the page, or open the same address under /es/.' },
];

export default async function GuidesPage() {
  const lp = await getLp();
  const lang = await getLang();
  const t = makeT(lang);
  const photos = await landingPhotos();
  const covers = await textCovers();
  const crumbs = [{ name: 'Home', path: '/' }, { name: 'Guides', path: '/guides' }];
  const GUIDES = await getGuides();
  const bySlug = new Map(GUIDES.map((g) => [g.slug, g]));
  // видимий текст — мовою відвідувача; розмітка нижче — з англійського оригіналу
  const loc = (g: Guide) => localizeContent(g, t);
  const grouped = new Set(GROUPS.flatMap((g) => g.slugs));
  const groups = GROUPS.map((g, i) => ({
    ...g,
    guides: [...g.slugs.map((s) => bySlug.get(s)).filter((x): x is Guide => !!x), ...(i === GROUPS.length - 1 ? GUIDES.filter((x) => !grouped.has(x.slug)) : [])],
  }));
  const sources = new Set(GUIDES.flatMap((g) => g.sources.map((s) => s.url))).size;
  const questions = GUIDES.reduce((n, g) => n + g.faq.length, 0);
  const updated = GUIDES.map((g) => g.updated).sort().at(-1)!;

  return (
    <>
    <div className="wrap page">
      <JsonLd data={graph(breadcrumbLd(crumbs), faqLd(FAQ), {
        '@type': 'CollectionPage',
        name: 'Honduras property buying guides',
        url: `${SITE_URL}/guides`,
        hasPart: GUIDES.map((g) => ({ '@type': 'Article', headline: g.title, url: `${SITE_URL}/guides/${g.slug}` })),
      })} />

      <header className="lp-hero ix-hero">
        <span className="hero__eyebrow">{t('Guides')}</span>
        <h1>{t('Buying property in Honduras: guides')}</h1>
        <p className="lp-hero__lead">
          {t('Straight answers to the questions buyers ask before they fly: who can own land, what it costs, how to check a title and where to live. Every figure links to its source.')}
        </p>
        <p className="ix-hero__status"><Icon name="calendar" size={16} />{t('Last updated')} <time dateTime={updated}>{fmtDate(updated, lang)}</time></p>
        <div className="hero__cta">
          <Link className="btn btn--primary btn--lg" href={lp('/guides/how-to-buy-property-in-roatan')}><span className="lp-ar"><Icon name="arrowRight" size={16} /></span>{t('Start with the basics')}</Link>
          <Link className="btn btn--ghost btn--lg" href={lp('/faq')}>{t('Questions and answers')}</Link>
        </div>
      </header>

      <LpMosaic photos={photos.listings.slice(10)} lp={lp} notes={[
        { icon: 'newspaper', title: t('{n} free guides', { n: GUIDES.length }), text: t('In English and Spanish') },
        { icon: 'link', title: t('{n} sources cited', { n: sources }), text: t('Every figure links to its source') },
      ]} />

      <section className="ix-kpis" aria-label={t('Key figures')}>
        {[
          { l: t('Guides'), v: fmtNumber(GUIDES.length), n: t('Roatán and mainland Honduras') },
          { l: t('Sources cited'), v: fmtNumber(sources), n: t('Laws, registries, banks and market data') },
          { l: t('Questions answered'), v: fmtNumber(questions), n: t('In the FAQ of each guide') },
          { l: t('Languages'), v: 'EN · ES', n: t('Same guide in both languages') },
        ].map((k) => (
          <div key={k.l} className="ix-kpi">
            <span className="ix-kpi__l">{k.l}</span>
            <b>{k.v}</b>
            <span className="ix-kpi__n">{k.n}</span>
          </div>
        ))}
      </section>

      <section className="section">
        <div className="section__head lp-head2">
          <h2>{t('New to buying in Honduras? Read these four first')}</h2>
          <p>{t('The shortest path from “can I buy?” to a safe purchase. About an hour of reading in total.')}</p>
        </div>
        <LpSteps steps={PATH.filter((p) => bySlug.has(p.slug)).map((p) => {
          const g = bySlug.get(p.slug)!;
          return { title: loc(g).short, text: <>{t(p.text)} <Link className="link-under" href={lp(`/guides/${g.slug}`)}>{t('Read the guide')}</Link></> };
        })} />
      </section>

      {groups.map((g) => (
        <section key={g.title} className="section">
          <div className="section__head lp-head2">
            <h2>{t(g.title)}</h2>
            <p>{t(g.lead)}</p>
          </div>
          <div className="guide-list guide-list--wide">
            {g.guides.map(loc).map((x) => (
              <Link key={x.slug} className="guide-card author-text" href={lp(`/guides/${x.slug}`)}>
                <BlogCover topic="buying" label={t('Guide')} icon="deed" size="card" photo={covers.get(`guide:${x.slug}`)} />
                <h3 className="guide-card__t">{x.title}</h3>
                <span className="small muted">{x.description}</span>
                <span className="tiny muted">{t('Updated')} {fmtDate(x.updated, lang)}</span>
              </Link>
            ))}
          </div>
        </section>
      ))}

      <LpLive
        title={t('Put the guides to work')}
        lead={t('What is listed on Hogarli right now, live from our catalogue.')}
        more={{ href: '/for-sale', label: t('See all listings') }}
        cities
      />

      <section className="section prose prose--flush lp-faq">
        <h2>{t('About these guides')}</h2>
        <Faq items={FAQ} open={2} />
      </section>
      <Crumbs items={crumbs.map((c) => ({ ...c, name: t(c.name) }))} />
    </div>
    <LpCta
      title={t('Ready to look at real homes?')}
      text={t('Every listing on Hogarli links back to the agency that holds it. Search for free and write to the agent directly.')}
      primary={{ href: '/for-sale', label: t('Browse listings') }}
      secondary={{ href: '/market', label: t('Read the market report') }}
      photo={5}
    />
    </>
  );
}
