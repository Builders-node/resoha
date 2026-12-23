import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import AuthorTexts, { type AuthorText } from '@/components/AuthorTexts';
import Crumbs from '@/components/Crumbs';
import Icon from '@/components/Icon';
import JsonLd from '@/components/JsonLd';
import Rich from '@/components/Rich';
import { LpCta, LpTips } from '@/components/LpLive';
import type { Block, Figure } from '@/lib/content/guides';
import { localizeContent } from '@/lib/content/localize';
import { getAuthor, getAuthors, getGuidesByAuthor, getPostsByAuthor } from '@/lib/content/store';
import { getAgent } from '@/lib/db';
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
  const description = t('Articles and guides by {name} on buying and living in Honduras, with sources and the date each was checked.', { name: a.name });
  // новий автор без жодного опублікованого тексту — сторінка є, але в пошук не йде
  const texts = (await getGuidesByAuthor(a.slug)).length + (await getPostsByAuthor(a.slug)).length;
  return localized(`/authors/${a.slug}`, {
    title: `${title} | ${SITE_NAME}`,
    description,
    openGraph: { title, description, type: 'profile', url: `/authors/${a.slug}` },
    ...(texts ? {} : { robots: { index: false, follow: true } }),
  });
}

/** Як пишемо гайди — лише те, що справді видно на кожній сторінці гайду. */
const STANDARDS = [
  { icon: 'link', title: 'Every figure has a source', text: 'Laws, registries, banks and market data are listed and linked at the end of each guide.' },
  { icon: 'calendar', title: 'Dated, not timeless', text: 'Each guide shows when it was last updated and when its sources were checked.' },
  { icon: 'deed', title: 'Information, not legal advice', text: 'Guides help you ask the right questions. Confirm each step with a Honduran attorney before you pay.' },
];

/** Фото на картку тексту: головне фото, а без нього — перше справжнє фото з тексту. */
function firstPhoto(hero: Figure | undefined, sections: { body: Block[] }[]): AuthorText['image'] {
  const fig = hero ?? sections.flatMap((s) => s.body).find((b): b is { image: Figure } => typeof b === 'object' && 'image' in b)?.image;
  return fig ? { src: fig.src, alt: fig.alt } : undefined;
}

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
  // усі тексти одним списком, свіжі першими (гайд датуємо останнім оновленням)
  const texts: AuthorText[] = [
    ...posts.map((p) => ({ kind: 'post' as const, href: lp(`/blog/${p.slug}`), title: p.title, description: p.description, date: p.published,
      dateLabel: fmtDate(p.published, lang), topic: p.topic, icon: p.icon, image: firstPhoto(undefined, p.sections) })),
    ...lguides.map((g) => ({ kind: 'guide' as const, href: lp(`/guides/${g.slug}`), title: g.title, description: g.description, date: g.updated,
      dateLabel: `${t('Updated')} ${fmtDate(g.updated, lang)}`, topic: 'buying' as const, icon: 'deed', image: firstPhoto(g.hero, g.sections) })),
  ].sort((x, y) => y.date.localeCompare(x.date));
  const counts = [
    posts.length ? t(posts.length === 1 ? '1 article' : '{n} articles', { n: posts.length }) : '',
    guides.length ? t(guides.length === 1 ? '1 guide' : '{n} guides', { n: guides.length }) : '',
  ].filter(Boolean).join(' · ');
  // автор, що ще й ріелтор на сайті, — посилання на його сторінку агента
  const agent = a.userId ? await getAgent(a.userId).catch(() => null) : null;
  const realtor = agent && agent.role === 'agent' ? agent : null;
  const crumbs = [{ name: 'Home', path: '/' }, { name: 'Authors', path: '/authors' }, { name: a.name, path: `/authors/${a.slug}` }];

  return (
    <>
      <div className="wrap page">
        <JsonLd data={graph(authorLd(a, guides), breadcrumbLd(crumbs))} />

        {/* шапка автора одним блоком: фото, ім'я, роль, цифри й посилання, текст «про себе» */}
        <header className={`author-head${a.photo ? '' : ' author-head--nophoto'}`}>
          {/* лише справжнє фото людини (content_authors.photo) */}
          {a.photo && <img className="author-head__ava" src={a.photo} alt={a.name} width={120} height={120} />}
          <div className="author-head__top">
            <span className="author-head__eyebrow">{t('Author')}</span>
            <h1>{a.name}</h1>
            <p className="author-head__role">{la.role}</p>
            <div className="author-head__chips">
              <span className="author-head__chip"><Icon name="newspaper" size={16} />{counts ? t('{counts} on Hogarli', { counts }) : t('No published texts yet')}</span>
              {realtor && (
                <Link className="author-head__chip is-link" href={lp(`/agents/${realtor.id}`)}><Icon name="briefcase" size={16} />{t('Realtor on Hogarli')}</Link>
              )}
              {a.sameAs.map((u) => {
                const host = new URL(u).hostname.replace(/^www\./, '');
                return (
                  <a key={u} className="author-head__chip is-link" href={u} rel="me noopener">
                    <Icon name={host.includes('linkedin') ? 'linkedin' : 'globe'} size={16} />{host.includes('linkedin') ? 'LinkedIn' : host}
                  </a>
                );
              })}
            </div>
          </div>
          {la.about.length > 0 && (
            <div className="author-head__about">
              {la.about.map((p) => <p key={p}><Rich text={p} /></p>)}
            </div>
          )}
        </header>

        {texts.length > 0 && (
          <section className="section">
            <div className="section__head lp-head2">
              <h2>{t('Written by {name}', { name: a.name })}</h2>
            </div>
            <AuthorTexts items={texts} />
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
