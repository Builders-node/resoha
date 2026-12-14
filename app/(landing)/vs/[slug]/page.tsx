import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import Crumbs from '@/components/Crumbs';
import Faq from '@/components/Faq';
import Icon from '@/components/Icon';
import JsonLd from '@/components/JsonLd';
import SourceList from '@/components/SourceList';
import VsTable from '@/components/VsTable';
import { LpCta, LpLive, LpTips } from '@/components/LpLive';
import { COMPETITORS, competitorBySlug } from '@/lib/content/compare';
import { fmtDate } from '@/lib/format';
import { makeT } from '@/lib/i18n';
import { getLang, getLp } from '@/lib/i18n/server';
import { openListings } from '@/lib/lpLive';
import { breadcrumbLd, faqLd, graph } from '@/lib/seo';
import { localized } from '@/lib/seoMeta';
import { CONTACT_EMAIL, SITE_NAME, SITE_URL } from '@/lib/site';

export const dynamicParams = false;
export const generateStaticParams = () => COMPETITORS.map((c) => ({ slug: c.slug }));

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const c = competitorBySlug((await params).slug);
  if (!c) return {};
  const t = makeT(await getLang());
  const title = t('Hogarli vs {name} for Honduras property', { name: c.name });
  const description = t(c.description);
  return localized(`/vs/${c.slug}`, {
    title: `${title} | ${SITE_NAME}`,
    description,
    openGraph: { title: t('Hogarli vs {name}', { name: c.name }), description, type: 'article' },
  });
}

/**
 * «Hogarli vs …»: честное сравнение для поиска «hogarli vs omni», «encuentra24 alternative».
 * Порядок — как у наполненного лендинга (раздел 17): герой → ответ → таблица → кому что →
 * отличия → живой блок → FAQ → другие сравнения → источники → призыв.
 */
export default async function VsPage({ params }: { params: Promise<{ slug: string }> }) {
  const c = competitorBySlug((await params).slug);
  if (!c) notFound();
  const lang = await getLang();
  const t = makeT(lang);
  const lp = await getLp();
  const live = (await openListings()).filter((l) => l.deal === 'sale').length;
  const checked = fmtDate(c.checked, lang);
  const faq = c.faq.map((f) => ({ q: t(f.q), a: t(f.a) }));
  const crumbs = [
    { name: t('Home'), path: '/' },
    { name: t('Comparisons'), path: '/vs' },
    { name: t('Hogarli vs {name}', { name: c.name }), path: `/vs/${c.slug}` },
  ];
  const others = COMPETITORS.filter((o) => o.slug !== c.slug);
  const url = `${SITE_URL}${lp(`/vs/${c.slug}`)}`;

  return (
    <>
    <div className="wrap page">
      <JsonLd data={graph(
        {
          '@type': 'WebPage', '@id': `${url}#page`, url, inLanguage: lang,
          name: t('Hogarli vs {name}', { name: c.name }), description: t(c.description),
          dateModified: c.checked,
          about: [{ '@type': 'Organization', name: SITE_NAME, url: SITE_URL }, { '@type': 'Organization', name: c.name, url: c.site }],
        },
        breadcrumbLd(crumbs.map((x) => ({ ...x, path: lp(x.path) }))),
        faqLd(faq),
      )} />

      <header className="lp-hero ix-hero">
        <span className="hero__eyebrow">{t('Comparison')}</span>
        <h1>{t('Hogarli vs {name}', { name: c.name })}</h1>
        <p className="lp-hero__lead">{t(c.lead)}</p>
        <p className="ix-hero__status"><Icon name="calendar" size={16} />{t('Facts checked on {date}', { date: checked })} · {t('Sources at the end of the page')}</p>
        <div className="hero__cta">
          <Link className="btn btn--primary btn--lg" href={lp('/for-sale')}><span className="lp-ar"><Icon name="arrowRight" size={16} /></span>{t('Browse listings')}</Link>
          <Link className="btn btn--ghost btn--lg" href={lp('/vs')}>{t('All comparisons')}</Link>
        </div>
      </header>

      <div className="answer">
        <b>{t('The short answer')}</b>
        <p>{t(c.answer)}</p>
      </div>

      <section className="section">
        <div className="section__head lp-head2">
          <h2>{t('Side by side')}</h2>
          <p>{t('“Not found” means we did not find the feature on their public site on {date}, not that it can never exist.', { date: checked })}</p>
        </div>
        <VsTable competitors={[c]} live={live} />
      </section>

      <section className="section">
        <div className="section__head lp-head2"><h2>{t('Which one is for you')}</h2></div>
        <div className="vs-pick">
          {[
            { title: t('Choose Hogarli if…'), points: c.chooseHogarli, icon: 'home' },
            { title: t('Choose {name} if…', { name: c.name }), points: c.chooseThem, icon: 'compare' },
          ].map((col) => (
            <article key={col.title} className="lp-card">
              <span className="lp-ico"><Icon name={col.icon} size={20} /></span>
              <h3>{col.title}</h3>
              <ul className="ab-aud__list">
                {col.points.map((p) => <li key={p}><Icon name="check" size={16} />{t(p)}</li>)}
              </ul>
            </article>
          ))}
        </div>
      </section>

      <section className="section">
        <div className="section__head lp-head2"><h2>{t('What Hogarli does differently')}</h2></div>
        <LpTips tips={c.diffs.map((d) => ({ icon: d.icon, title: t(d.title), text: t(d.text) }))} />
      </section>

      <LpLive
        title={t('On Hogarli right now')}
        lead={t('Live numbers from the Hogarli catalogue, so you can judge the size for yourself.')}
        more={{ href: '/market', label: t('Read the market report') }}
        cities
      />

      <section className="section prose prose--flush lp-faq">
        <h2>{t('Questions about Hogarli and {name}', { name: c.name })}</h2>
        <Faq items={faq} open={2} />
      </section>

      <section className="section">
        <div className="section__head lp-head2"><h2>{t('More comparisons')}</h2></div>
        <div className="biz-topics">
          {others.map((o) => (
            <Link key={o.slug} className="biz-topic" href={lp(`/vs/${o.slug}`)}>
              <b>{t('Hogarli vs {name}', { name: o.name })}</b>
              <p className="small muted">{t(o.kind)}</p>
              <span className="link-accent small">{t('Compare')} <Icon name="arrowRight" size={16} /></span>
            </Link>
          ))}
          <Link className="biz-topic" href={lp(`/alternatives/${c.slug}`)}>
            <b>{t('{name} alternatives in Honduras', { name: c.name })}</b>
            <p className="small muted">{t('Other sites and what each one is best for')}</p>
            <span className="link-accent small">{t('See the list')} <Icon name="arrowRight" size={16} /></span>
          </Link>
        </div>
      </section>

      <section className="section prose prose--flush">
        <h2>{t('Sources')}</h2>
        <SourceList sources={c.sources.map((s) => ({ name: t(s.name), url: s.url, title: t('checked {date}', { date: checked }) }))} />
        <p className="small muted vs-note">
          {t('{name} is a trademark of its owner; Hogarli is not affiliated with it. We compare public information only.', { name: c.name })}
          {CONTACT_EMAIL && <> {t('Something out of date?')} <a className="link-under" href={`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(`Hogarli vs ${c.name}`)}`}>{t('Tell us and we will fix it')}</a>.</>}
        </p>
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
