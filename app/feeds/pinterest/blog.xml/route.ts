import { plain } from '@/components/Rich';
import { topicBySlug } from '@/lib/content/blog';
import { getPostsSorted } from '@/lib/content/store';
import { feedItem, rssDocument, rssResponse, siteUrl, withUtm } from '@/lib/pinterestFeed';
import { SITE_NAME } from '@/lib/site';

/**
 * Стрічка блогу для Pinterest: та сама, що /blog/rss.xml, але з вертикальною картинкою
 * 2:3 (/blog/<slug>/pin.png) — Pinterest показує такі піни найбільшими — і з UTM.
 */
export async function GET() {
  const items = (await getPostsSorted()).map((p) => feedItem({
    title: p.title.slice(0, 100),
    link: withUtm(siteUrl(`/blog/${p.slug}`), 'blog'),
    description: plain(p.description).slice(0, 500),
    image: siteUrl(`/blog/${p.slug}/pin.png`),
    date: `${p.published}T12:00:00Z`,
    category: topicBySlug(p.topic)?.name,
  }));
  return rssResponse(rssDocument({
    title: `${SITE_NAME} Blog`,
    link: siteUrl('/blog'),
    self: siteUrl('/feeds/pinterest/blog.xml'),
    description: 'How to buy, rent and invest in property in Honduras: Roatán, San Pedro Sula and Tegucigalpa.',
    items,
  }));
}
