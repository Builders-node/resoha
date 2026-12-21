import type { Listing } from './types';
import { fmtPrice, photoUrl } from './format';
import { listingHeadline } from './listingSeo';
import { SITE_NAME, SITE_URL } from './site';

/**
 * RSS-стрічки для Pinterest (Settings → Create Pins in bulk → Connect RSS feed).
 * Pinterest читає лише RSS 2.0, бере фото з <enclosure> / <media:content>, а посилання
 * мусить вести на підтверджений домен. Нові пункти перетворює на піни протягом доби,
 * старші — першими, до 200 на день; пункт, який зник зі стрічки, пін не видаляє.
 */

export const PINTEREST_FEED_MAX = 100;
/** Пін без кількох фото — зазвичай рендер-заглушка, а не справжній об'єкт */
export const PIN_MIN_PHOTOS = 3;

export const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');

/** UTM, щоб перехід з піна було видно в аналітиці як Pinterest */
export const withUtm = (url: string, campaign: string) => {
  const u = new URL(url);
  u.searchParams.set('utm_source', 'pinterest');
  u.searchParams.set('utm_medium', 'social');
  u.searchParams.set('utm_campaign', campaign);
  return u.toString();
};

/**
 * Імпортовані оголошення (сайт-джерело, агент чи офіс з іншої мережі) у стрічку не йдуть:
 * дозволу на їхні фото в нас немає.
 */
export const isImported = (l: Listing) =>
  Boolean(l.sourceUrl || l.sourceName || l.sourceRef || l.sourceAgent || l.sourceAgentEmail || l.sourceOffice);

/** Лише живі, власні, з кількома фото; одне фото на кілька квартир (рендер ЖК) — один пін */
export function pinnableListings(list: Listing[], max = PINTEREST_FEED_MAX) {
  const seen = new Set<string>();
  const out: Listing[] = [];
  for (const l of list) {
    if (!l.active || l.review !== 'approved' || isImported(l)) continue;
    const photos = l.photos.map(photoUrl).filter((p) => p.startsWith('http'));
    if (photos.length < PIN_MIN_PHOTOS || seen.has(photos[0])) continue;
    seen.add(photos[0]);
    out.push(l);
    if (out.length >= max) break;
  }
  return out;
}

const clip = (s: string, n: number) => (s.length <= n ? s : `${s.slice(0, n - 1).replace(/\s+\S*$/, '')}…`);

/** Текст ріелтора без markdown і переносів, перші речення до ~400 знаків */
const plainText = (s: string) =>
  s.replace(/[*_#>`]+/g, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/\s+/g, ' ').trim();

/** «2-bed condo for sale in West Bay, Roatán · $299,000» — Pinterest обрізає назву на 100 знаках */
export const pinTitle = (l: Listing) => clip(`${listingHeadline(l, 'en')} · ${fmtPrice(l.price, l.deal)}`, 100);

export function pinDescription(l: Listing) {
  const facts = [
    l.type !== 'land' && l.beds > 0 ? `${l.beds} bedroom${l.beds === 1 ? '' : 's'}` : '',
    l.type !== 'land' && l.baths > 0 ? `${l.baths} bath${l.baths === 1 ? '' : 's'}` : '',
    l.sqft > 0 ? `${Math.round(l.sqft / 10.7639)} m²` : '',
    l.type === 'land' && l.lotAcres > 0 ? `${l.lotAcres} acre lot` : '',
    l.oceanfront ? 'oceanfront' : '',
    l.development?.name ? `in ${l.development.name}` : '',
  ].filter(Boolean).join(' · ');
  const text = plainText(l.text);
  const lead = text ? clip(text, 360) : '';
  const parts = [facts, lead, `See photos, price and contacts on ${SITE_NAME}.`].filter(Boolean);
  // «… balcony.» + «See…» — без подвійної крапки; обрізане «Ask…» — без «…. »
  return clip(parts.map((s, i) => (i === parts.length - 1 || /[.!?…]$/.test(s) ? s : `${s}.`)).join(' '), 500);
}

const imgType = (url: string) => {
  const ext = new URL(url).pathname.split('.').pop()?.toLowerCase();
  return ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg';
};

export type FeedItem = { title: string; link: string; description: string; image: string; date: string; category?: string };

export function feedItem(i: FeedItem) {
  return [
    '<item>',
    `<title>${esc(i.title)}</title>`,
    `<link>${esc(i.link)}</link>`,
    `<guid isPermaLink="false">${esc(i.link.split('?')[0])}</guid>`,
    `<description>${esc(i.description)}</description>`,
    i.category ? `<category>${esc(i.category)}</category>` : '',
    `<enclosure url="${esc(i.image)}" length="0" type="${imgType(i.image)}"/>`,
    `<media:content url="${esc(i.image)}" medium="image" type="${imgType(i.image)}"/>`,
    `<pubDate>${new Date(i.date).toUTCString()}</pubDate>`,
    '</item>',
  ].filter(Boolean).join('');
}

export function rssDocument(o: { title: string; link: string; self: string; description: string; items: string[] }) {
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:media="http://search.yahoo.com/mrss/">',
    '<channel>',
    `<title>${esc(o.title)}</title>`,
    `<link>${esc(o.link)}</link>`,
    `<atom:link href="${esc(o.self)}" rel="self" type="application/rss+xml"/>`,
    `<description>${esc(o.description)}</description>`,
    '<language>en-US</language>',
    ...o.items,
    '</channel>',
    '</rss>',
  ].join('\n');
}

export const rssResponse = (body: string) =>
  new Response(body, {
    headers: {
      'Content-Type': 'application/rss+xml; charset=utf-8',
      // Pinterest перечитує стрічку раз на добу; CDN тримає годину
      'Cache-Control': 'public, max-age=600, s-maxage=3600, stale-while-revalidate=86400',
    },
  });

export const siteUrl = (p: string) => `${SITE_URL}${p}`;
