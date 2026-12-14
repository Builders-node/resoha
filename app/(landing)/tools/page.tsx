import type { Metadata } from 'next';
import Link from 'next/link';
import Crumbs from '@/components/Crumbs';
import Faq from '@/components/Faq';
import Icon from '@/components/Icon';
import JsonLd from '@/components/JsonLd';
import { LpCta } from '@/components/LpLive';
import { TOOLS } from '@/lib/content/tools';
import { getLang, getLp, getT } from '@/lib/i18n/server';
import { breadcrumbLd, faqLd, graph } from '@/lib/seo';
import { localized } from '@/lib/seoMeta';
import { SITE_NAME, SITE_URL } from '@/lib/site';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return localized('/tools', {
    title: `${t('Free property tools for Honduras')} | ${SITE_NAME}`,
    description: t('Free calculators and checks for buying property in Honduras: mortgage, closing costs, rental yield, land passport and the price index.'),
  });
}

const FAQ = [
  { q: 'Are the tools free?', a: 'Yes. Every tool works without an account and without leaving your email.' },
  { q: 'Where do the numbers come from?', a: 'From our buying guides and the sources listed in them, such as AirDNA for rentals. Each tool says what it assumes, and you can change every number.' },
  { q: 'Are the results an offer or advice?', a: 'No. They are estimates to help you plan. Check the real numbers with your attorney, your bank or the seller before you sign.' },
];

/** Хаб бесплатных инструментов (SEO-план по образцу Papermark, этап 2). */
export default async function ToolsHub() {
  const [t, lp, lang] = await Promise.all([getT(), getLp(), getLang()]);
  const crumbs = [{ name: t('Home'), path: '/' }, { name: t('Free tools'), path: '/tools' }];
  const faq = FAQ.map((f) => ({ q: t(f.q), a: t(f.a) }));
  const url = `${SITE_URL}${lp('/tools')}`;
  return (
    <>
    <div className="wrap page">
      <JsonLd data={graph(
        {
          '@type': 'CollectionPage', '@id': `${url}#page`, url, inLanguage: lang,
          name: t('Free property tools for Honduras'),
          hasPart: TOOLS.map((x) => ({ '@type': 'WebPage', name: t(x.title), url: `${SITE_URL}${lp(x.href)}` })),
        },
        breadcrumbLd(crumbs.map((c) => ({ ...c, path: lp(c.path) }))),
        faqLd(faq),
      )} />
      <header className="lp-hero ix-hero">
        <span className="hero__eyebrow">{t('Free tools')}</span>
        <h1>{t('Free property tools for Honduras')}</h1>
        <p className="lp-hero__lead">{t('Calculators and checks to plan a purchase: what a home costs to buy, to finance and to rent out. No account needed.')}</p>
        <div className="hero__cta">
          <Link className="btn btn--primary btn--lg" href={lp('/tools/mortgage-calculator')}><span className="lp-ar"><Icon name="arrowRight" size={16} /></span>{t('Mortgage calculator')}</Link>
          <Link className="btn btn--ghost btn--lg" href={lp('/for-sale')}>{t('Browse listings')}</Link>
        </div>
      </header>

      <section className="section">
        <div className="mkt-tips tools-grid">
          {TOOLS.map((x) => (
            <Link key={x.href} className="lp-card ix-method__card tool-card" href={lp(x.href)}>
              <span className="lp-ico"><Icon name={x.icon} size={20} /></span>
              <h2>{t(x.title)}</h2>
              <p>{t(x.text)}</p>
              <span className="link-accent small">{t('Open')} <Icon name="arrowRight" size={16} /></span>
            </Link>
          ))}
        </div>
      </section>

      <section className="section prose prose--flush lp-faq">
        <h2>{t('Free tools: questions')}</h2>
        <Faq items={faq} open={2} />
      </section>
      <Crumbs items={crumbs} />
    </div>
    <LpCta
      title={t('Find your place in Honduras')}
      text={t('Search homes, condos, rentals and land on one map and contact the agent directly. Free for buyers.')}
      primary={{ href: '/for-sale', label: t('Browse listings') }}
      secondary={{ href: '/guides', label: t('Buying guides') }}
      photo={7}
    />
    </>
  );
}
