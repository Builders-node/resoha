import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import Crumbs from '@/components/Crumbs';
import Faq from '@/components/Faq';
import Icon from '@/components/Icon';
import JsonLd from '@/components/JsonLd';
import SiteList, { siteItemList } from '@/components/SiteList';
import VsTable from '@/components/VsTable';
import { LpCta } from '@/components/LpLive';
import { COMPETITORS, competitorBySlug } from '@/lib/content/compare';
import { fmtDate } from '@/lib/format';
import { makeT } from '@/lib/i18n';
import { getLang, getLp } from '@/lib/i18n/server';
import { openListings } from '@/lib/lpLive';
import { breadcrumbLd, faqLd, graph } from '@/lib/seo';
import { localized, titleWithYear } from '@/lib/seoMeta';
import { SITE_NAME, SITE_URL } from '@/lib/site';

export const dynamicParams = false;
export const generateStaticParams = () => COMPETITORS.map((c) => ({ slug: c.slug }));

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const c = competitorBySlug((await params).slug);
  if (!c) return {};
  const t = makeT(await getLang());
  const title = titleWithYear(t('{name} alternatives in Honduras', { name: c.name }), c.checked);
  const description = t('Looking for an alternative to {name} for property in Honduras? {n} sites compared, with what each is best for and the date we checked.', { name: c.name, n: COMPETITORS.length });
  return localized(`/alternatives/${c.slug}`, { title: `${title} | ${SITE_NAME}`, description, openGraph: { title, description, type: 'article' } });
}

/** «X alternatives» по образцу Papermark: те же факты, что на /vs, но список без самого X и с ним в таблице. */
export default async function AlternativesPage({ params }: { params: Promise<{ slug: string }> }) {
  const c = competitorBySlug((await params).slug);
  if (!c) notFound();
  const lang = await getLang();
  const t = makeT(lang);
  const lp = await getLp();
  const live = (await openListings()).filter((l) => l.deal === 'sale').length;
  const others = COMPETITORS.filter((o) => o.slug !== c.slug);
  const name = t('{name} alternatives in Honduras', { name: c.name });
  const path = `/alternatives/${c.slug}`;
  const crumbs = [{ name: t('Home'), path: '/' }, { name: t('Comparisons'), path: '/vs' }, { name, path }];
  const url = `${SITE_URL}${lp(path)}`;
  const faq = [
    { q: t('What is the best alternative to {name}?', { name: c.name }), a: t('For property in Honduras, Hogarli: homes, land, rentals and new developments on Roatán and the mainland, in English and Spanish, free for buyers and owners. The full side-by-side is on [Hogarli vs {name}](/vs/{slug}).', { name: c.name, slug: c.slug }) },
    { q: t('When is {name} still the better choice?', { name: c.name }), a: t('{name} is best for: {bestFor}.', { name: c.name, bestFor: t(c.bestFor).replace(/^./, (x) => x.toLowerCase()) }) },
    { q: t('Can I use more than one site?', { name: c.name }), a: t('Yes. Many buyers search two or three sites. Agents import their listings to Hogarli from a file or a feed, and owners share their Hogarli link anywhere.') },
  ];

  return (
    <>
    <div className="wrap page">
      <JsonLd data={graph(
        siteItemList(name, url, others, SITE_URL),
        breadcrumbLd(crumbs.map((x) => ({ ...x, path: lp(x.path) }))),
        faqLd(faq),
      )} />

      <header className="lp-hero ix-hero">
        <span className="hero__eyebrow">{t('Alternatives')}</span>
        <h1>{name}</h1>
        <p className="lp-hero__lead">{t('Other places to search, buy, rent and list property in Honduras, and what each one is best for.')}</p>
        <p className="ix-hero__status"><Icon name="calendar" size={16} />{t('Facts checked on {date}', { date: fmtDate(c.checked, lang) })}</p>
        <div className="hero__cta">
          <Link className="btn btn--primary btn--lg" href={lp('/for-sale')}><span className="lp-ar"><Icon name="arrowRight" size={16} /></span>{t('Browse listings')}</Link>
          <Link className="btn btn--ghost btn--lg" href={lp(`/vs/${c.slug}`)}>{t('Hogarli vs {name}', { name: c.name })}</Link>
        </div>
      </header>

      <div className="answer">
        <b>{t('The short answer')}</b>
        <p>{t(c.answer)}</p>
      </div>

      <section className="section">
        <SiteList competitors={others} live={live} />
      </section>

      <section className="section">
        <div className="section__head lp-head2">
          <h2>{t('{name} and the alternatives side by side', { name: c.name })}</h2>
          <p>{t('The main differences in one table. Each comparison page has the full list, the dates and the sources.')}</p>
        </div>
        <VsTable competitors={[c, ...others]} live={live} rows={['listings', 'mainland', 'rentals', 'newBuilds', 'languages', 'ownerCost']} />
      </section>

      <section className="section prose prose--flush lp-faq">
        <h2>{t('Questions about {name} alternatives', { name: c.name })}</h2>
        <Faq items={faq} open={2} />
      </section>

      <section className="section">
        <div className="section__head lp-head2"><h2>{t('More alternatives')}</h2></div>
        <div className="biz-topics vs-hub">
          {others.map((o) => (
            <Link key={o.slug} className="biz-topic" href={lp(`/alternatives/${o.slug}`)}>
              <b>{t('{name} alternatives in Honduras', { name: o.name })}</b>
              <p className="small muted">{t(o.kind)}</p>
            </Link>
          ))}
          <Link className="biz-topic" href={lp('/best/property-websites-in-honduras')}>
            <b>{t('The best property websites in Honduras')}</b>
            <p className="small muted">{t('All five sites in one list')}</p>
          </Link>
        </div>
      </section>
      <Crumbs items={crumbs} />
    </div>
    <LpCta
      title={t('Search the whole Honduran market')}
      text={t('Homes, condos, land, rentals and new developments, in English and Spanish, free for buyers and owners.')}
      primary={{ href: '/for-sale', label: t('Browse listings') }}
      secondary={{ href: '/for-owners', label: t('List my property for free') }}
      photo={4}
    />
    </>
  );
}
