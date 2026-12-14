import type { Metadata } from 'next';
import Link from 'next/link';
import Crumbs from '@/components/Crumbs';
import Faq from '@/components/Faq';
import Icon from '@/components/Icon';
import JsonLd from '@/components/JsonLd';
import VsTable from '@/components/VsTable';
import { LpCta } from '@/components/LpLive';
import { COMPETITORS, HUB_FAQ } from '@/lib/content/compare';
import { fmtDate } from '@/lib/format';
import { makeT } from '@/lib/i18n';
import { getLang, getLp } from '@/lib/i18n/server';
import { openListings } from '@/lib/lpLive';
import { breadcrumbLd, faqLd, graph } from '@/lib/seo';
import { localized } from '@/lib/seoMeta';
import { SITE_NAME, SITE_URL } from '@/lib/site';

export async function generateMetadata(): Promise<Metadata> {
  const t = makeT(await getLang());
  const title = t('Property websites in Honduras compared');
  const description = t('Hogarli vs Omni MLS, Encuentra24, Facebook Marketplace and JamesEdition: listings, rentals, new developments and costs side by side, with sources.');
  return localized('/vs', { title: `${title} | ${SITE_NAME}`, description, openGraph: { title, description } });
}

/** Хаб сравнений: короткая таблица по всем площадкам и карточки на каждую страницу «Hogarli vs …». */
export default async function VsHub() {
  const lang = await getLang();
  const t = makeT(lang);
  const lp = await getLp();
  const live = (await openListings()).filter((l) => l.deal === 'sale').length;
  const faq = HUB_FAQ.map((f) => ({ q: t(f.q), a: t(f.a) }));
  const crumbs = [{ name: t('Home'), path: '/' }, { name: t('Comparisons'), path: '/vs' }];
  const url = `${SITE_URL}${lp('/vs')}`;

  return (
    <>
    <div className="wrap page">
      <JsonLd data={graph(
        {
          '@type': 'CollectionPage', '@id': `${url}#page`, url, inLanguage: lang,
          name: t('Property websites in Honduras compared'),
          hasPart: COMPETITORS.map((c) => ({ '@type': 'WebPage', name: t('Hogarli vs {name}', { name: c.name }), url: `${SITE_URL}${lp(`/vs/${c.slug}`)}` })),
        },
        breadcrumbLd(crumbs.map((x) => ({ ...x, path: lp(x.path) }))),
        faqLd(faq),
      )} />

      <header className="lp-hero ix-hero">
        <span className="hero__eyebrow">{t('Comparisons')}</span>
        <h1>{t('Property websites in Honduras compared')}</h1>
        <p className="lp-hero__lead">{t('Where to search, and where to list, a home, condo or lot in Honduras. Facts from each site’s public pages, with the date we checked them.')}</p>
        <div className="hero__cta">
          <Link className="btn btn--primary btn--lg" href={lp('/for-sale')}><span className="lp-ar"><Icon name="arrowRight" size={16} /></span>{t('Browse listings')}</Link>
          <Link className="btn btn--ghost btn--lg" href={lp('/for-owners')}>{t('List my property for free')}</Link>
        </div>
      </header>

      <section className="section">
        <div className="biz-topics vs-hub">
          {COMPETITORS.map((c) => (
            <Link key={c.slug} className="biz-topic" href={lp(`/vs/${c.slug}`)}>
              <b>{t('Hogarli vs {name}', { name: c.name })}</b>
              <p className="small muted">{t(c.kind)}</p>
              <span className="small muted">{t('Checked on {date}', { date: fmtDate(c.checked, lang) })}</span>
              <span className="link-accent small">{t('Read the comparison')} <Icon name="arrowRight" size={16} /></span>
            </Link>
          ))}
          <Link className="biz-topic" href={lp('/best/property-websites-in-honduras')}>
            <b>{t('The best property websites in Honduras')}</b>
            <p className="small muted">{t('All five sites in one list')}</p>
            <span className="link-accent small">{t('See the list')} <Icon name="arrowRight" size={16} /></span>
          </Link>
        </div>
      </section>

      <section className="section">
        <div className="section__head lp-head2">
          <h2>{t('All sites at a glance')}</h2>
          <p>{t('The main differences in one table. Each comparison page has the full list, the dates and the sources.')}</p>
        </div>
        <VsTable competitors={COMPETITORS} live={live} rows={['what', 'listings', 'mainland', 'rentals', 'newBuilds', 'languages', 'ownerCost']} />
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
      secondary={{ href: '/market', label: t('Read the market report') }}
      photo={2}
    />
    </>
  );
}
