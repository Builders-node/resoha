import type { Metadata } from 'next';
import { localized } from '@/lib/seoMeta';
import Link from 'next/link';
import Crumbs from '@/components/Crumbs';
import JsonLd from '@/components/JsonLd';
import { GUIDES } from '@/lib/content/guides';
import { fmtDate } from '@/lib/format';
import { makeT } from '@/lib/i18n';
import { getLang, getLp, getT } from '@/lib/i18n/server';
import { breadcrumbLd, graph } from '@/lib/seo';
import { SITE_NAME, SITE_URL } from '@/lib/site';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return localized('/guides', {
    title: `${t('Honduras property buying guides')} | ${SITE_NAME}`,
    description: t('Plain-language guides to buying property in Honduras: Roatán for foreigners, buying from the USA, home loans for Hondurans abroad, San Pedro Sula, Tegucigalpa and how to avoid scams.'),
  });
}

export default async function GuidesPage() {
  const lp = await getLp();
  const lang = await getLang();
  const t = makeT(lang);
  const crumbs = [{ name: 'Home', path: '/' }, { name: 'Guides', path: '/guides' }];
  return (
    <div className="wrap page">
      <JsonLd data={graph(breadcrumbLd(crumbs), {
        '@type': 'CollectionPage',
        name: 'Honduras property buying guides',
        url: `${SITE_URL}/guides`,
        hasPart: GUIDES.map((g) => ({ '@type': 'Article', headline: g.title, url: `${SITE_URL}/guides/${g.slug}` })),
      })} />
      <h1>{t('Buying property in Honduras: guides')}</h1>
      <p className="page__lead">
        {t('Straight answers to the questions buyers ask before they fly: who can own land, what it costs, how to check a title and where to live. Every figure links to its source.')}
      </p>
      <div className="guide-list guide-list--wide">
        {GUIDES.map((g) => (
          <Link key={g.slug} className="guide-card" href={lp(`/guides/${g.slug}`)}>
            <h2 className="guide-card__t">{t(g.title)}</h2>
            <span className="small muted">{t(g.description)}</span>
            <span className="tiny muted">{t('Updated')} {fmtDate(g.updated, lang)}</span>
          </Link>
        ))}
      </div>
      <Crumbs items={crumbs.map((c) => ({ ...c, name: t(c.name) }))} />
    </div>
  );
}
