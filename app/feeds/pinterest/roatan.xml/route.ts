import { queryListings } from '@/lib/db';
import { feedItem, pinDescription, pinTitle, pinnableListings, rssDocument, rssResponse, siteUrl, withUtm } from '@/lib/pinterestFeed';
import { photoUrl } from '@/lib/format';
import { SITE_NAME } from '@/lib/site';

/**
 * Стрічка для Pinterest: власні оголошення на Роатані (продаж і оренда), найновіші першими.
 * Імпортованих немає — див. lib/pinterestFeed.ts.
 */
export async function GET() {
  const list = pinnableListings((await queryListings({ island: 'Roatán' }, 2000)).sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
  const items = list.map((l) => feedItem({
    title: pinTitle(l),
    link: withUtm(siteUrl(`/listings/${l.id}`), 'roatan_listings'),
    description: pinDescription(l),
    image: photoUrl(l.photos[0]),
    date: l.createdAt,
    category: l.deal === 'rent' ? 'Roatán rentals' : 'Roatán homes for sale',
  }));
  return rssResponse(rssDocument({
    title: `${SITE_NAME} · Roatán homes`,
    link: siteUrl('/for-sale/roatan'),
    self: siteUrl('/feeds/pinterest/roatan.xml'),
    description: 'Condos, houses and land for sale and rent on Roatán, Bay Islands, Honduras.',
    items,
  }));
}
