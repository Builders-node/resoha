import type { Metadata } from 'next';
import Link from 'next/link';
import Crumbs from '@/components/Crumbs';
import Icon from '@/components/Icon';
import JsonLd from '@/components/JsonLd';
import { LpCta } from '@/components/LpLive';
import { localizeContent } from '@/lib/content/localize';
import { getAuthors, getGuidesByAuthor, getPostsByAuthor } from '@/lib/content/store';
import { getLp, getT } from '@/lib/i18n/server';
import { breadcrumbLd, graph } from '@/lib/seo';
import { localized } from '@/lib/seoMeta';
import { CONTACT_EMAIL, SITE_NAME } from '@/lib/site';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return localized('/authors', {
    title: `${t('Who writes for Hogarli')} | ${SITE_NAME}`,
    description: t('The people behind the Hogarli blog and guides: realtors, lawyers and the Hogarli team, with every text they wrote.'),
  });
}

const initials = (name: string) => name.split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();

/**
 * Усі автори блогу й гайдів: картка з фото, роллю й кількістю текстів, веде на /authors/<slug>.
 * Автори без жодного опублікованого тексту йдуть у кінець.
 */
export default async function AuthorsPage() {
  const t = await getT();
  const lp = await getLp();
  const authors = await Promise.all((await getAuthors()).map(async (a) => ({
    a: localizeContent(a, t),
    posts: (await getPostsByAuthor(a.slug)).length,
    guides: (await getGuidesByAuthor(a.slug)).length,
  })));
  authors.sort((x, y) => (y.posts + y.guides) - (x.posts + x.guides) || x.a.name.localeCompare(y.a.name));
  const crumbs = [{ name: 'Home', path: '/' }, { name: 'Blog', path: '/blog' }, { name: 'Authors', path: '/authors' }];

  return (
    <>
      <div className="wrap page">
        <JsonLd data={graph(breadcrumbLd(crumbs))} />
        <header className="lp-hero ix-hero">
          <span className="hero__eyebrow">{t('Authors')}</span>
          <h1>{t('Who writes for Hogarli')}</h1>
          <p className="lp-hero__lead">{t('Real people with real jobs in Honduran property. Every article and guide is signed, sourced and dated.')}</p>
        </header>

        <section className="section">
          <div className="author-grid">
            {authors.map(({ a, posts, guides }) => {
              const counts = [
                posts ? t(posts === 1 ? '1 article' : '{n} articles', { n: posts }) : '',
                guides ? t(guides === 1 ? '1 guide' : '{n} guides', { n: guides }) : '',
              ].filter(Boolean).join(' · ');
              return (
                <Link key={a.slug} className="lp-card author-card" href={lp(`/authors/${a.slug}`)}>
                  {a.photo
                    ? <img className="author-card__ava" src={a.photo} alt="" width={64} height={64} />
                    : <span className="author-card__ava author-card__ava--empty" aria-hidden>{initials(a.name)}</span>}
                  <span className="author-card__name">{a.name}</span>
                  {a.role && <span className="small muted">{a.role}</span>}
                  <span className="author-card__n"><Icon name="newspaper" size={16} />{counts || t('No published texts yet')}</span>
                </Link>
              );
            })}
          </div>
        </section>

        <Crumbs items={crumbs.map((c) => ({ ...c, name: t(c.name) }))} />
      </div>
      <LpCta
        title={t('Want to write for Hogarli?')}
        text={t('Realtors, lawyers and notaries who know the Honduran market can publish under their own name. Write to us and tell us what you would cover.')}
        primary={CONTACT_EMAIL
          ? { href: `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent('Writing for Hogarli')}`, label: t('Write to us') }
          : { href: '/blog', label: t('Read the blog') }}
        secondary={{ href: '/guides', label: t('All guides') }}
        photo={5}
      />
    </>
  );
}
