import type { MetadataRoute } from 'next';
import { supabaseServer } from './supabase/server';
import { SITE_URL } from './site';
import { langAlternates } from './i18n/paths';
import { cleanCatalogHref } from './catalogPaths';

/**
 * Дані для карти сайту. Окремі легкі запити замість queryListings: тут потрібні лише id,
 * дата й фото, зате всі рядки (PostgREST віддає не більше 1000 за раз — йдемо сторінками).
 */
export const LISTINGS_PER_SITEMAP = 1000;
const BATCH = 1000;

type Entry = MetadataRoute.Sitemap[number];
type Freq = Entry['changeFrequency'];

/** У Next адреси в XML не екрануються — & у запиті чи в адресі фото зламав би файл. */
const xml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
const abs = (path: string) => xml(path.startsWith('http') ? path : `${SITE_URL}${path}`);

/**
 * Обидві мовні версії сторінки: англійська й /es, кожна з повним набором hreflang.
 * path — англійська адреса.
 */
export function both(path: string, opts: { lastModified?: string | Date; changeFrequency?: Freq; priority?: number; images?: string[] } = {}): Entry[] {
  const langs = langAlternates(path);
  const languages = Object.fromEntries(Object.entries(langs).map(([k, v]) => [k, abs(v)]));
  const base = {
    ...(opts.lastModified ? { lastModified: opts.lastModified } : {}),
    ...(opts.changeFrequency ? { changeFrequency: opts.changeFrequency } : {}),
    ...(opts.priority !== undefined ? { priority: opts.priority } : {}),
    ...(opts.images?.length ? { images: opts.images.map(abs) } : {}),
    alternates: { languages },
  };
  return [
    { url: abs(langs.en), ...base },
    { url: abs(langs.es), ...base },
  ];
}

/** Фото, які можна віддати в image sitemap: повні адреси або файли з public/. */
export const sitemapImages = (photos: unknown, max = 10) =>
  (Array.isArray(photos) ? photos : [])
    .filter((p): p is string => typeof p === 'string' && (p.startsWith('http') || (p.startsWith('/') && !p.startsWith('//'))))
    .slice(0, max);

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const publicListings = (sel: any) => sel.eq('active', true)
  // продані й здані окремі оголошення не індексуються; квартири ЖК лишаються зі своїм станом
  .or('status.in.(available,reserved),development_id.not.is.null');

/** Скільки оголошень іде в карту сайту. До міграції зі status рахуємо всі активні. */
export async function countSitemapListings(): Promise<number> {
  const db = await supabaseServer();
  let { count, error } = await publicListings(db.from('listings').select('id', { count: 'exact', head: true }));
  if (error) ({ count, error } = await db.from('listings').select('id', { count: 'exact', head: true }).eq('active', true));
  return error ? 0 : count ?? 0;
}

export type SitemapListing = { id: string; updatedAt: string; photos: string[] };

/** Оголошення одного файлу карти: chunk-та тисяча за датою створення. */
export async function sitemapListings(chunk: number): Promise<SitemapListing[]> {
  const db = await supabaseServer();
  const from = chunk * LISTINGS_PER_SITEMAP;
  const out: SitemapListing[] = [];
  for (let off = from; off < from + LISTINGS_PER_SITEMAP; off += BATCH) {
    const run = (cols: string, filtered: boolean) => {
      const sel = db.from('listings').select(cols);
      return (filtered ? publicListings(sel) : sel.eq('active', true))
        .order('created_at', { ascending: true }).order('id', { ascending: true })
        .range(off, Math.min(off + BATCH, from + LISTINGS_PER_SITEMAP) - 1);
    };
    // updated_at і status — з пізніших міграцій; без них беремо, що є
    let { data, error } = await run('id, created_at, updated_at, photos', true);
    if (error) ({ data, error } = await run('id, created_at, photos', false));
    if (error) throw error;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const rows = (data ?? []) as any[];
    out.push(...rows.map((r) => ({ id: r.id, updatedAt: r.updated_at ?? r.created_at, photos: sitemapImages(r.photos) })));
    if (rows.length < BATCH) break;
  }
  return out;
}

export type SitemapDevelopment = { slug: string; createdAt: string; photos: string[]; units: number; developerId: string | null; island: string };

/** Усі активні ЖК (без обмеження в 200, як у каталозі). */
export async function sitemapDevelopments(): Promise<SitemapDevelopment[]> {
  const db = await supabaseServer();
  const out: (SitemapDevelopment & { id: string })[] = [];
  for (let off = 0; ; off += BATCH) {
    const { data, error } = await db.from('developments').select('id, slug, created_at, photos, developer_id, island')
      .eq('active', true).order('created_at', { ascending: true }).range(off, off + BATCH - 1);
    if (error) throw error;
    out.push(...(data ?? []).map((r) => ({ id: r.id as string, slug: r.slug as string, createdAt: r.created_at as string, photos: sitemapImages(r.photos), units: 0, developerId: (r.developer_id as string | null) ?? null, island: (r.island as string | null) ?? '' })));
    if ((data ?? []).length < BATCH) break;
  }
  // вкладка «Планування» без квартир — 404, у карту сайту її не даємо: рахуємо живі квартири кожного ЖК
  const { data: units } = await db.from('listings').select('development_id')
    .eq('active', true).in('development_id', out.map((d) => d.id)).limit(10000);
  for (const u of units ?? []) {
    const d = out.find((x) => x.id === u.development_id);
    if (d) d.units += 1;
  }
  return out.map((d) => ({ slug: d.slug, createdAt: d.createdAt, photos: d.photos, units: d.units, developerId: d.developerId, island: d.island }));
}

/** Імена файлів карти: сторінки, ЖК, люди й агенції, каталог по містах і районах, оголошення частинами по тисячі. */
export async function sitemapIds(): Promise<string[]> {
  const listings = await countSitemapListings().catch(() => 0);
  const chunks = Math.max(1, Math.ceil(listings / LISTINGS_PER_SITEMAP));
  return ['pages', 'developments', 'people', 'places', ...Array.from({ length: chunks }, (_, i) => `listings-${i}`)];
}

/**
 * Чисті адреси каталогу по містах і районах (/condos-for-sale/roatan/west-bay) з кількістю
 * оголошень. Рахуємо самі з легкої вибірки: угода × (усі типи | тип) × (місто | місто + район).
 * Тонкі добірки (менше min) у карту не йдуть — на сторінці в них noindex.
 */
export async function sitemapCatalogPlaces(min: number): Promise<{ path: string; n: number }[]> {
  const db = await supabaseServer();
  const counts = new Map<string, number>();
  const bump = (qs: URLSearchParams) => {
    const href = cleanCatalogHref(qs);
    // лише чисті адреси без залишку в ?query
    if (href && !href.includes('?')) counts.set(href, (counts.get(href) ?? 0) + 1);
  };
  for (let off = 0; ; off += BATCH) {
    const { data, error } = await publicListings(db.from('listings').select('deal, type, island, neighborhood'))
      .order('id', { ascending: true }).range(off, off + BATCH - 1);
    if (error) throw error;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const rows = (data ?? []) as any[];
    for (const r of rows) {
      if ((r.deal !== 'sale' && r.deal !== 'rent') || !r.island) continue;
      for (const type of ['', r.type ?? '']) {
        const base = { deal: r.deal, ...(type ? { type } : {}), island: r.island };
        bump(new URLSearchParams(base));
        if (r.neighborhood) bump(new URLSearchParams({ ...base, neighborhoods: r.neighborhood }));
      }
    }
    if (rows.length < BATCH) break;
  }
  return [...counts].filter(([, n]) => n >= min).map(([path, n]) => ({ path, n })).sort((a, b) => b.n - a.n);
}

export type SitemapNews = { devSlug: string; id: string; title: string; publishedOn: string; photo: string };

/** Новини активних ЖК — кожна має свою сторінку /developments/<slug>/news/<назва>-<id> */
export async function sitemapNews(): Promise<SitemapNews[]> {
  const db = await supabaseServer();
  const { data, error } = await db.from('development_news')
    .select('id, title, photo, published_on, developments!inner(slug, active)')
    .eq('developments.active', true).order('published_on', { ascending: false }).limit(5000);
  if (error) return [];
  return (data ?? []).map((r) => {
    const d = (Array.isArray(r.developments) ? r.developments[0] : r.developments) as { slug: string } | null;
    return { devSlug: d?.slug ?? '', id: r.id as string, title: r.title as string, publishedOn: r.published_on as string, photo: (r.photo as string | null) ?? '' };
  }).filter((n) => n.devSlug);
}
