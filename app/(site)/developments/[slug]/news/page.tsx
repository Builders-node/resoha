import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import DevelopmentShell from '@/components/DevelopmentShell';
import Link from 'next/link';
import Photo from '@/components/Photo';
import { developmentContext, developmentMetadata } from '@/lib/developmentPage';
import { fmtDay } from '@/lib/units';
import { getLang, getLp } from '@/lib/i18n/server';
import { newsPath } from '@/lib/newsUrl';

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return developmentMetadata((await params).slug, {
    path: 'news', label: 'News', about: 'Sales launches, price changes and construction milestones.',
  });
}

export default async function NewsPage({ params }: Props) {
  const ctx = await developmentContext((await params).slug);
  if (!ctx.news.length) notFound();
  const [lang, lp] = await Promise.all([getLang(), getLp()]);
  const slug = ctx.dev.slug;
  return (
    <DevelopmentShell ctx={ctx} active="news" title="News">
      <div className="news">
        {ctx.news.map((n) => (
          <article key={n.id} id={`n-${n.id}`} className="news__item">
            {n.photo && <Link className="news__img" href={lp(newsPath(slug, n))} tabIndex={-1}><Photo src={n.photo} alt="" /></Link>}
            <div>
              <time className="small muted" dateTime={n.publishedOn}>{fmtDay(n.publishedOn, lang)}</time>
              {/* кожна новина — окрема сторінка зі своєю адресою (для пошуковиків) */}
              <h2 className="news__title"><Link href={lp(newsPath(slug, n))}>{n.title}</Link></h2>
              {n.body && <p className="news__body">{n.body}</p>}
            </div>
          </article>
        ))}
      </div>
    </DevelopmentShell>
  );
}
