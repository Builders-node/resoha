import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import DevelopmentShell from '@/components/DevelopmentShell';
import Icon from '@/components/Icon';
import JsonLd from '@/components/JsonLd';
import Photo from '@/components/Photo';
import { developmentContext, loadDevelopment } from '@/lib/developmentPage';
import { listNews } from '@/lib/db';
import { getLang, getLp, getT } from '@/lib/i18n/server';
import { newsIdFrom, newsPath } from '@/lib/newsUrl';
import { graph } from '@/lib/seo';
import { localized, metaDescription } from '@/lib/seoMeta';
import { SITE_NAME, SITE_URL } from '@/lib/site';
import { fmtDay } from '@/lib/units';

type Props = { params: Promise<{ slug: string; id: string }> };

/** Новина за адресою; null — такої немає в цьому ЖК */
async function find(slug: string, param: string) {
  const id = newsIdFrom(param);
  const dev = id ? await loadDevelopment(slug) : null;
  if (!id || !dev) return null;
  const news = await listNews(dev.id);
  const n = news.find((x) => x.id === id);
  return n ? { dev, n, news } : null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug, id } = await params;
  const hit = await find(slug, id);
  if (!hit) return { title: `News not found — ${SITE_NAME}` };
  const { dev, n } = hit;
  const t = await getT();
  const title = `${n.title} — ${dev.name}`;
  const description = metaDescription(n.body || t('{name}: news from the project.', { name: dev.name }));
  const url = newsPath(dev.slug, n);
  const images = [n.photo || dev.photos[0]].filter(Boolean) as string[];
  return localized(url, {
    title: `${title} | ${SITE_NAME}`,
    description,
    openGraph: { title, description, url, type: 'article', siteName: SITE_NAME, images, publishedTime: n.publishedOn },
  });
}

/** Окрема сторінка новини ЖК: своя адреса, заголовок і опис — щоб її знаходили пошуковики */
export default async function NewsItemPage({ params }: Props) {
  const { slug, id } = await params;
  const hit = await find(slug, id);
  if (!hit) notFound();
  const { dev, n, news } = hit;
  const [ctx, lang, t, lp] = await Promise.all([developmentContext(slug), getLang(), getT(), getLp()]);
  // заголовок змінили — стара адреса веде на нову
  const canonical = newsPath(dev.slug, n);
  if (decodeURIComponent(id) !== canonical.split('/').pop()) permanentRedirect(lp(canonical));
  const others = news.filter((x) => x.id !== n.id).slice(0, 5);
  const photo = n.photo || dev.photos[0] || '';

  return (
    <DevelopmentShell ctx={ctx} active="news" title="News">
      <JsonLd data={graph({
        '@type': 'NewsArticle',
        headline: n.title,
        datePublished: n.publishedOn,
        ...(photo ? { image: [photo.startsWith('http') ? photo : `${SITE_URL}${photo}`] } : {}),
        ...(n.body ? { articleBody: n.body } : {}),
        mainEntityOfPage: `${SITE_URL}${lp(canonical)}`,
        about: { '@type': 'ApartmentComplex', name: dev.name, url: `${SITE_URL}${lp(`/developments/${dev.slug}`)}` },
        publisher: { '@id': `${SITE_URL}/#organization` },
      })} />
      <Link className="link-under small news-page__back" href={`${ctx.base}/news`}>
        <Icon name="arrowLeft" size={16} /> {t('All news')}
      </Link>
      <article className="news-page">
        <time className="small muted" dateTime={n.publishedOn}>{fmtDay(n.publishedOn, lang)}</time>
        <h2 className="news-page__title">{n.title}</h2>
        {n.photo && <div className="news-page__img"><Photo src={n.photo} alt={n.title} eager /></div>}
        {n.body && <p className="news-page__body">{n.body}</p>}
      </article>
      {others.length > 0 && (
        <section className="dev">
          <h2 className="dev__title">{t('More news from {name}', { name: dev.name })}</h2>
          <ul className="dteaser-list">
            {others.map((x) => (
              <li key={x.id}><span className="small muted" style={{ minWidth: 110 }}>{fmtDay(x.publishedOn, lang)}</span>
                <Link href={lp(newsPath(dev.slug, x))}>{x.title}</Link></li>
            ))}
          </ul>
        </section>
      )}
    </DevelopmentShell>
  );
}
