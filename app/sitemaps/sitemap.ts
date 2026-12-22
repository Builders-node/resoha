import type { MetadataRoute } from 'next';
import { TOOLS } from '@/lib/content/tools';
import { agencyBoard, listAgents, listDevelopers } from '@/lib/db';
import { AREAS } from '@/lib/content/areas';
import { getAuthors, getGuides, getGuidesByAuthor, getPosts, getPostsByAuthor } from '@/lib/content/store';
import { RESIDENT_GUIDES } from '@/lib/content/residentGuides';
import { TOPICS } from '@/lib/content/blog';
import { MARKET_UPDATED } from '@/lib/content/market';
import { COMPETITORS } from '@/lib/content/compare';
import { SITE_URL } from '@/lib/site';
import { DEV_CITIES } from '@/lib/devHub';
import { fromParams, toQuery } from '@/lib/filters';
import { THIN_LISTINGS, catalogUrl, loadCatalogPage } from '@/lib/catalogSeo';
import { cloneMap } from '@/lib/clones';
import { supabaseAnon } from '@/lib/supabase/anon';
import { both, sitemapCatalogPlaces, sitemapDevelopments, sitemapIds, sitemapListings, sitemapNews } from '@/lib/sitemapData';
import { newsPath } from '@/lib/newsUrl';
import { indexHistory } from '@/lib/priceIndexArchive';

/**
 * Карта сайту кількома файлами (/sitemaps/sitemap/<id>.xml), список файлів — у /sitemap.xml.
 * Кожна публічна сторінка йде двічі: англійською й /es, з hreflang між ними;
 * оголошення й ЖК — ще й з фото (image sitemap).
 */
export async function generateSitemaps() {
  return (await sitemapIds()).map((id) => ({ id }));
}

/**
 * Каталог з фільтрами в карті сайту — лише розділ і розділ × тип (продаж/оренда × кондо/будинок/земля).
 * Міста й райони чистими адресами — окремим файлом «places». Спальні й «біля моря» лишаються
 * індексованими сторінками, якщо не тонкі, але в карту не йдуть: їх знаходять за посиланнями.
 */
const CATALOG = [
  'deal=sale', 'deal=rent',
  'deal=sale&type=condo', 'deal=sale&type=house', 'deal=sale&type=land',
  'deal=rent&type=condo', 'deal=rent&type=house', 'deal=rent&type=land',
].map((q) => catalogUrl(fromParams(new URLSearchParams(q))));

export default async function sitemap({ id }: { id: Promise<string> }): Promise<MetadataRoute.Sitemap> {
  const key = String(await id);

  if (key === 'pages') {
    // порожня добірка (скажімо, земля в оренду) має noindex — у карту не йде
    const catalog = (await Promise.all(CATALOG.map(async (u) => {
      const f = fromParams(new URLSearchParams(u.split('?')[1] ?? ''));
      const { total } = await loadCatalogPage(toQuery(f), 1).catch(() => ({ total: 1 }));
      return total > 0 ? u : null;
    }))).filter((u): u is string => u !== null);
    return [
      ...both('/', { changeFrequency: 'daily', priority: 1 }),
      ...catalog.flatMap((u) => both(u, { changeFrequency: 'daily', priority: 0.9 })),
      ...both('/land-passport', { changeFrequency: 'monthly', priority: 0.8 }),
      ...both('/market', { lastModified: new Date(MARKET_UPDATED), changeFrequency: 'monthly', priority: 0.8 }),
      ...both('/rental-yield-calculator', { changeFrequency: 'monthly', priority: 0.6 }),
      ...both('/tools', { changeFrequency: 'monthly', priority: 0.6 }),
      ...both('/status', { changeFrequency: 'daily', priority: 0.3 }),
      ...TOOLS.filter((x) => x.own).flatMap((x) => both(x.href, { changeFrequency: 'monthly', priority: 0.6 })),
      ...both('/market/price-index', { changeFrequency: 'weekly', priority: 0.8 }),
      ...(await indexHistory()).filter((h) => h.kind !== 'live').flatMap((h) => both(`/market/price-index/${h.month.slice(0, 7)}`, { lastModified: new Date(h.month), changeFrequency: 'yearly', priority: 0.5 })),
      ...both('/agents/top', { changeFrequency: 'monthly', priority: 0.5 }),
      ...both('/agents/top/agencies', { changeFrequency: 'monthly', priority: 0.5 }),
      ...both('/agents/top/developers', { changeFrequency: 'monthly', priority: 0.5 }),
      ...both('/developers/track-record', { changeFrequency: 'weekly', priority: 0.5 }),
      ...both('/agents/top/archive', { changeFrequency: 'monthly', priority: 0.4 }),
      ...both('/areas', { changeFrequency: 'weekly', priority: 0.8 }),
      ...AREAS.flatMap((a) => both(`/areas/${a.slug}`, { changeFrequency: 'weekly', priority: 0.8 })),
      ...both('/guides', { changeFrequency: 'weekly', priority: 0.7 }),
      ...(await getGuides()).flatMap((g) => both(`/guides/${g.slug}`, { lastModified: new Date(g.updated), changeFrequency: 'monthly', priority: 0.7 })),
      ...both('/authors', { changeFrequency: 'monthly', priority: 0.4 }),
      // лише автори з опублікованими текстами: порожня сторінка автора — noindex
      ...(await Promise.all((await getAuthors()).map(async (a) => ({ a, last: [(await getGuidesByAuthor(a.slug))[0]?.updated, (await getPostsByAuthor(a.slug))[0]?.updated].filter(Boolean).sort().at(-1) }))))
        .filter(({ last }) => last).flatMap(({ a, last }) => both(`/authors/${a.slug}`, { lastModified: new Date(last!), changeFrequency: 'monthly', priority: 0.4 })),
      ...both('/blog', { lastModified: new Date((await getPosts()).map((p) => p.updated).sort().at(-1)!), changeFrequency: 'weekly', priority: 0.7 }),
      ...TOPICS.flatMap((tp) => both(`/blog/topic/${tp.slug}`, { changeFrequency: 'weekly', priority: 0.5 })),
      ...(await getPosts()).flatMap((p) => both(`/blog/${p.slug}`, { lastModified: new Date(p.updated), changeFrequency: 'monthly', priority: 0.7 })),
      ...both('/faq', { changeFrequency: 'monthly', priority: 0.6 }),
      ...both('/about', { changeFrequency: 'yearly', priority: 0.5 }),
      ...both('/for-agents', { changeFrequency: 'monthly', priority: 0.5 }),
      ...both('/for-developers', { changeFrequency: 'monthly', priority: 0.5 }),
      ...both('/press', { changeFrequency: 'monthly', priority: 0.4 }),
      ...both('/docs/api', { changeFrequency: 'monthly', priority: 0.4 }),
      ...both('/for-owners', { changeFrequency: 'monthly', priority: 0.5 }),
      ...both('/vs', { changeFrequency: 'monthly', priority: 0.5 }),
      ...COMPETITORS.flatMap((c) => both(`/vs/${c.slug}`, { lastModified: new Date(c.checked), changeFrequency: 'monthly', priority: 0.5 })),
      ...COMPETITORS.flatMap((c) => both(`/alternatives/${c.slug}`, { lastModified: new Date(c.checked), changeFrequency: 'monthly', priority: 0.5 })),
      ...both('/best/property-websites-in-honduras', { changeFrequency: 'monthly', priority: 0.6 }),
      ...both('/developments/offers', { changeFrequency: 'daily', priority: 0.6 }),
      // правові сторінки іспанської адреси не мають
      { url: `${SITE_URL}/privacy`, changeFrequency: 'yearly', priority: 0.2 },
      { url: `${SITE_URL}/terms`, changeFrequency: 'yearly', priority: 0.2 },
    ];
  }

  if (key === 'developments') {
    const [developments, developers, news] = await Promise.all([sitemapDevelopments(), listDevelopers(), sitemapNews().catch(() => [])]);
    const withProjects = new Set(developments.map((d) => d.developerId));
    return [
      ...both('/developments', { changeFrequency: 'weekly', priority: 0.8 }),
      // сторінки міст хабу новобудов — лише ті, де є хоч один ЖК
      ...DEV_CITIES.filter((c) => developments.some((d) => d.island === c.city))
        .flatMap((c) => both(`/developments/city/${c.slug}`, { changeFrequency: 'weekly', priority: 0.7 })),
      ...developments.flatMap((d) => [
        ...both(`/developments/${d.slug}`, { lastModified: new Date(d.createdAt), changeFrequency: 'weekly', priority: 0.9, images: d.photos }),
        // «Планування» — лише коли є квартири; «Контакти» повторюють сторінку ЖК і мають noindex
        ...(d.units ? both(`/developments/${d.slug}/layouts`, { lastModified: new Date(d.createdAt), changeFrequency: 'weekly', priority: 0.6 }) : []),
        ...(RESIDENT_GUIDES[d.slug] ? both(`/developments/${d.slug}/guide`, { lastModified: new Date(d.createdAt), changeFrequency: 'weekly', priority: 0.6 }) : []),
      ]),
      // кожна новина ЖК — окрема сторінка; список новин теж
      ...[...new Set(news.map((n) => n.devSlug))].flatMap((s) => both(`/developments/${s}/news`, { changeFrequency: 'weekly', priority: 0.5 })),
      ...news.flatMap((n) => both(newsPath(n.devSlug, n), {
        lastModified: new Date(n.publishedOn), changeFrequency: 'monthly', priority: 0.5, images: n.photo ? [n.photo] : undefined,
      })),
      ...both('/developers', { changeFrequency: 'weekly', priority: 0.6 }),
      // забудовник без жодного ЖК — тонка сторінка з noindex; з'явиться в карті з першим проєктом
      ...developers.filter((d) => withProjects.has(d.id))
        .flatMap((d) => both(`/developers/${d.slug}`, { changeFrequency: 'weekly', priority: 0.6 })),
    ];
  }

  if (key === 'places') {
    // каталог по містах і районах чистими адресами: /for-sale/roatan, /condos-for-rent/roatan/west-bay
    const places = await sitemapCatalogPlaces(THIN_LISTINGS).catch(() => []);
    return places.flatMap((p) => both(p.path, { changeFrequency: 'daily', priority: p.path.split('/').length > 3 ? 0.7 : 0.8 }));
  }

  if (key === 'people') {
    const [agents, agencies] = await Promise.all([listAgents(), agencyBoard()]);
    return [
      ...both('/agents', { changeFrequency: 'weekly', priority: 0.6 }),
      ...agents.flatMap((a) => both(`/agents/${a.id}`, { changeFrequency: 'weekly', priority: 0.4 })),
      ...agencies.flatMap((a) => both(`/agency/${a.agency.id}`, { changeFrequency: 'weekly', priority: 0.5 })),
    ];
  }

  const chunk = /^listings-(\d+)$/.exec(key);
  if (!chunk) return [];
  const [listings, clones] = await Promise.all([sitemapListings(Number(chunk[1])), (async () => cloneMap(supabaseAnon()))().catch(() => new Map<string, string>())]);
  return listings.filter((l) => !clones.has(l.id)).flatMap((l) => both(`/listings/${l.id}`, {
    lastModified: new Date(l.updatedAt), changeFrequency: 'weekly', priority: 0.8, images: l.photos,
  }));
}
