import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import Crumbs from '@/components/Crumbs';
import Icon from '@/components/Icon';
import JsonLd from '@/components/JsonLd';
import Rich from '@/components/Rich';
import { LpCta, LpTips } from '@/components/LpLive';
import { localizeContent } from '@/lib/content/localize';
import { getAuthor, getAuthors, getGuidesByAuthor, getPostsByAuthor } from '@/lib/content/store';
import { fmtDate } from '@/lib/format';
import { makeT } from '@/lib/i18n';
import { getLang, getLp } from '@/lib/i18n/server';
import { authorLd, breadcrumbLd, graph } from '@/lib/seo';
import { localized } from '@/lib/seoMeta';
import { SITE_NAME } from '@/lib/site';

// автори з бази: новий автор отримує сторінку без нової збірки
export const generateStaticParams = async () => (await getAuthors()).map((a) => ({ slug: a.slug }));

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const a = await getAuthor((await params).slug);
  if (!a) return {};
  const t = makeT(await getLang());
  const title = t('{name}, {role}', { name: a.name, role: localizeContent(a, t).role });
  const description = t('Guides by {name} on buying and living in Honduras, with sources and the date each was checked.', { name: a.name });
  return localized(`/authors/${a.slug}`, {
    title: `${title} | ${SITE_NAME}`,
    description,
    openGraph: { title, description, type: 'profile', url: `/authors/${a.slug}` },
  });
}

/** Як пишемо гайди — лише те, що справді видно на кожній сторінці гайду. */
const STANDARDS = [
  { icon: 'link', title: 'Every figure has a source', text: 'Laws, registries, banks and market data are listed and linked at the end of each guide.' },
  { icon: 'calendar', title: 'Dated, not timeless', text: 'Each guide shows when it was last updated and when its sources were checked.' },
  { icon: 'deed', title: 'Information, not legal advice', text: 'Guides help you ask the right questions. Confirm each step with a Honduran attorney before you pay.' },
];

/**
 * Сторінка автора гайдів: хто пише, роль, усі тексти й як ми пишемо. Розмітка ProfilePage + Person
 * з тим самим @id, що й у author кожної статті (lib/seo.ts → articleLd).
 */
export default async function AuthorPage({ params }: { params: Promise<{ slug: string }> }) {
  const a = await getAuthor((await params).slug);
  if (!a) notFound();
  const lp = await getLp();
  const lang = await getLang();
  const t = makeT(lang);
  const guides = await getGuidesByAuthor(a.slug);
  const posts = (await getPostsByAuthor(a.slug)).map((p) => localizeContent(p, t));
  const la = localizeContent(a, t);
  const lguides = guides.map((g) => localizeContent(g, t));
  const crumbs = [{ name: 'Home', path: '/' }, { name: 'Guides', path: '/guides' }, { name: a.name, path: `/authors/${a.slug}` }];

  return (
    <>
      <div className="wrap page">
        <JsonLd data={graph(authorLd(a, guides), breadcrumbLd(crumbs))} />

        <header className="lp-hero ix-hero">
          {/* лише справжнє фото людини (content_authors.photo) */}
          {a.photo && <img className="author-ava" src={a.photo} alt={a.name} width={120} height={120} />}
          <span className="hero__eyebrow">{t('Author')}</span>
          <h1>{a.name}</h1>
          <p className="lp-hero__lead">{la.role}</p>
          <p className="ix-hero__status"><Icon name="newspaper" size={16} />{t(guides.length === 1 ? '1 guide on Hogarli' : '{n} guides on Hogarli', { n: guides.length })}</p>
        </header>

        <section className="section prose prose--flush">
          {la.about.map((p) => <p key={p}><Rich text={p} /></p>)}
          {a.sameAs.length > 0 && (
            <p className="small">
              {a.sameAs.map((u, i) => <span key={u}>{i > 0 && ' · '}<a className="link-under" href={u} rel="me noopener">{new URL(u).hostname.replace(/^www\./, '')}</a></span>)}
            </p>
          )}
        </section>

        {guides.length > 0 && (
          <section className="section">
            <div className="section__head lp-head2">
              <h2>{t('Guides by {name}', { name: a.name })}</h2>
            </div>
            <div className="guide-list guide-list--wide">
              {lguides.map((g) => (
                <Link key={g.slug} className="guide-card" href={lp(`/guides/${g.slug}`)}>
                  <h3 className="guide-card__t">{g.title}</h3>
                  <span className="small muted">{g.description}</span>
                  <span className="tiny muted">{t('Updated')} {fmtDate(g.updated, lang)}</span>
                </Link>
              ))}
            </div>
          </section>
        )}

        {posts.length > 0 && (
          <section className="section">
            <div className="section__head lp-head2">
              <h2>{t('Articles by {name}', { name: a.name })}</h2>
            </div>
            <div className="guide-list guide-list--wide">
              {posts.map((p) => (
                <Link key={p.slug} className="guide-card" href={lp(`/blog/${p.slug}`)}>
                  <h3 className="guide-card__t">{p.title}</h3>
                  <span className="small muted">{p.description}</span>
                  <span className="tiny muted">{fmtDate(p.published, lang)}</span>
                </Link>
              ))}
            </div>
          </section>
        )}

        <section className="section">
          <div className="section__head lp-head2">
            <h2>{t('How we write our guides')}</h2>
          </div>
          <LpTips tips={STANDARDS.map((s) => ({ icon: s.icon, title: t(s.title), text: t(s.text) }))} />
        </section>

        <Crumbs items={crumbs.map((c) => ({ ...c, name: t(c.name) }))} />
      </div>
      <LpCta
        title={t('Ready to look at real homes?')}
        text={t('Every listing on Hogarli links back to the agency that holds it. Search for free and write to the agent directly.')}
        primary={{ href: '/for-sale', label: t('Browse listings') }}
        secondary={{ href: '/guides', label: t('All guides') }}
        photo={6}
      />
    </>
  );
}
