import type { Metadata } from 'next';
import Link from 'next/link';
import Crumbs from '@/components/Crumbs';
import Faq from '@/components/Faq';
import Icon from '@/components/Icon';
import JsonLd from '@/components/JsonLd';
import SiteList, { siteItemList } from '@/components/SiteList';
import VsTable from '@/components/VsTable';
import { LpCta } from '@/components/LpLive';
import { COMPETITORS } from '@/lib/content/compare';
import { fmtDate } from '@/lib/format';
import { makeT } from '@/lib/i18n';
import { getLang, getLp } from '@/lib/i18n/server';
import { openListings } from '@/lib/lpLive';
import { breadcrumbLd, faqLd, graph } from '@/lib/seo';
import { localized, titleWithYear } from '@/lib/seoMeta';
import { SITE_NAME, SITE_URL } from '@/lib/site';

const PATH = '/best/property-websites-in-honduras';
/** дата последней проверки фактов — самая свежая из сравнений */
const CHECKED = COMPETITORS.map((c) => c.checked).sort().at(-1)!;

const FAQ = [
  { q: 'Which property website in Honduras has the most listings?', a: 'Among the sites we checked, Encuentra24 had the biggest property catalogue, most of it on the mainland. Facebook Marketplace has a large audience too, but its posts are not a searchable catalogue. Hogarli shows its live count on the [market report](/market).' },
  { q: 'Which site is best for buying on Roatán?', a: 'Hogarli and Omni MLS both cover Roatán. Hogarli adds rentals, land with a land passport, new developments with price lists and a monthly price index, and is free for buyers and owners.' },
  { q: 'Is there an MLS in Honduras?', a: 'There is no national MLS. Omni MLS is a private subscription MLS for agents in Latin America; buyers usually search portals and classifieds instead.' },
  { q: 'Where can I list my property for free?', a: 'Owners can list for free on Hogarli, with no commission, and on Facebook Marketplace. See [for owners](/for-owners) for how it works.' },
  { q: 'How did you choose and check these sites?', a: 'We picked the sites people in Honduras use most to search for property, read each site’s public pages and wrote down the date. Each site has a full comparison page with sources.' },
];

export async function generateMetadata(): Promise<Metadata> {
  const t = makeT(await getLang());
  const title = titleWithYear(t('The best property websites in Honduras'), CHECKED);
  const description = t('Hogarli, Encuentra24, Facebook Marketplace, Omni MLS and JamesEdition: what each property site is best for, with facts and the date we checked them.');
  return localized(PATH, { title: `${title} | ${SITE_NAME}`, description, openGraph: { title, description, type: 'article' } });
}

/** Подборка «лучшие …» по образцу Papermark: короткий ответ, нумерованный список с «Best for», таблица, FAQ, ItemList. */
export default async function BestSitesPage() {
  const lang = await getLang();
  const t = makeT(lang);
  const lp = await getLp();
  const live = (await openListings()).filter((l) => l.deal === 'sale').length;
  const faq = FAQ.map((f) => ({ q: t(f.q), a: t(f.a) }));
  const name = t('The best property websites in Honduras');
  const crumbs = [{ name: t('Home'), path: '/' }, { name: t('Comparisons'), path: '/vs' }, { name, path: PATH }];
  const url = `${SITE_URL}${lp(PATH)}`;

  return (
    <>
    <div className="wrap page">
      <JsonLd data={graph(
        siteItemList(name, url, COMPETITORS, SITE_URL),
        breadcrumbLd(crumbs.map((x) => ({ ...x, path: lp(x.path) }))),
        faqLd(faq),
      )} />

      <header className="lp-hero ix-hero">
        <span className="hero__eyebrow">{t('Comparisons')}</span>
        <h1>{name}</h1>
        <p className="lp-hero__lead">{t('Five sites people use to buy, rent and sell property in Honduras, and what each one is best for.')}</p>
        <p className="ix-hero__status"><Icon name="calendar" size={16} />{t('Facts checked on {date}', { date: fmtDate(CHECKED, lang) })}</p>
        <div className="hero__cta">
          <Link className="btn btn--primary btn--lg" href={lp('/for-sale')}><span className="lp-ar"><Icon name="arrowRight" size={16} /></span>{t('Browse listings')}</Link>
          <Link className="btn btn--ghost btn--lg" href={lp('/vs')}>{t('All comparisons')}</Link>
        </div>
      </header>

      <div className="answer">
        <b>{t('The short answer')}</b>
        <p>{t('For a search across all of Honduras, with rentals, land and new developments, use Hogarli. For the biggest number of mainland listings, add Encuentra24 and Facebook Marketplace. Agents who want an MLS look at Omni MLS, and luxury sellers at JamesEdition.')}</p>
      </div>

      <section className="section">
        <SiteList competitors={COMPETITORS} live={live} />
      </section>

      <section className="section">
        <div className="section__head lp-head2">
          <h2>{t('All sites at a glance')}</h2>
          <p>{t('The main differences in one table. Each comparison page has the full list, the dates and the sources.')}</p>
        </div>
        <VsTable competitors={COMPETITORS} live={live} rows={['listings', 'mainland', 'rentals', 'newBuilds', 'languages', 'buyerCost', 'ownerCost']} />
      </section>

      <section className="section prose prose--flush lp-faq">
        <h2>{t('Questions about choosing a property site')}</h2>
        <Faq items={faq} open={2} />
      </section>
      <Crumbs items={crumbs} />
    </div>
    <LpCta
      title={t('Search the whole Honduran market')}
      text={t('Homes, condos, land, rentals and new developments, in English and Spanish, free for buyers and owners.')}
      primary={{ href: '/for-sale', label: t('Browse listings') }}
      secondary={{ href: '/for-owners', label: t('List my property for free') }}
      photo={3}
    />
    </>
  );
}
