import { REGIONS, regionByName, regionBySlug, regionOfArea } from './regions';

/**
 * Чисті адреси каталогу для пошуковиків, як у Papermark і LUN: /condos-for-sale/roatan/west-bay
 * замість /listings?deal=sale&type=condo&island=Roatán&neighborhoods=West+Bay.
 *
 * Перший сегмент — угода × тип, далі місто (slug регіону) і район (slug назви з REGIONS).
 * Решта фільтрів (спальні, «біля моря», ціни…) лишаються в ?query на тій самій чистій адресі.
 * Proxy переписує чисту адресу на /listings з параметрами, тож сторінка каталогу одна.
 * Модуль без бази й без React: його беруть proxy, сервер і браузер.
 */

/** Сегмент «угода × тип» → параметри. Порожній тип — усі типи. */
const SEGMENTS: Record<string, { deal: 'sale' | 'rent'; type: string }> = {
  'for-sale': { deal: 'sale', type: '' },
  'houses-for-sale': { deal: 'sale', type: 'house' },
  'condos-for-sale': { deal: 'sale', type: 'condo' },
  'land-for-sale': { deal: 'sale', type: 'land' },
  'commercial-for-sale': { deal: 'sale', type: 'commercial' },
  'for-rent': { deal: 'rent', type: '' },
  'houses-for-rent': { deal: 'rent', type: 'house' },
  'condos-for-rent': { deal: 'rent', type: 'condo' },
  'land-for-rent': { deal: 'rent', type: 'land' },
  'commercial-for-rent': { deal: 'rent', type: 'commercial' },
};

export const CATALOG_SEGMENTS = Object.keys(SEGMENTS);

const segmentOf = (deal: string, type: string) =>
  CATALOG_SEGMENTS.find((s) => SEGMENTS[s].deal === deal && SEGMENTS[s].type === type);

/** «Barrio El Imán» → «barrio-el-iman» */
export function slugify(s: string) {
  return s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

/** Район, що заслуговує на свій сегмент: є в REGIONS і не збігається з назвою міста (у містечок це одне й те саме). */
function areaSlug(regionSlug: string, area: string) {
  const r = regionBySlug(regionSlug);
  if (!r || !(area in r.areas) || area === r.name) return null;
  return slugify(area);
}

/** Шлях починається з сегмента каталогу — proxy і robots вважають його публічною сторінкою. */
export const CATALOG_PATH = new RegExp(`^/(${CATALOG_SEGMENTS.join('|')})(/[a-z0-9-]+){0,2}$`);

/**
 * Чиста адреса для набору параметрів каталогу (рядок toQuery). Повертає шлях і те, що лишилось
 * у ?query, або null, якщо комбінацію чистою адресою не записати (немає угоди, кілька районів,
 * невідомий район, портфель агенції чи ріелтора).
 */
export function cleanCatalogPath(qs: string | URLSearchParams): { path: string; rest: URLSearchParams } | null {
  const p = new URLSearchParams(qs);
  const deal = p.get('deal') ?? '';
  const type = p.get('type') ?? '';
  const seg = segmentOf(deal, type);
  if (!seg || p.get('agentId') || p.get('agencyId')) return null;

  const hoods = (p.get('neighborhoods') ?? '').split(',').filter(Boolean);
  if (hoods.length > 1) return null;
  const islandName = p.get('island') ?? '';
  const region = hoods.length ? regionOfArea(hoods[0]) : regionByName(islandName);
  if (islandName && !region) return null;
  if (hoods.length && (!region || (islandName && regionByName(islandName)?.slug !== region.slug))) return null;

  let path = `/${seg}`;
  if (region) {
    path += `/${region.slug}`;
    if (hoods.length) {
      const a = areaSlug(region.slug, hoods[0]);
      // район-містечко (одна назва з містом) — це і є сторінка міста
      if (a) path += `/${a}`;
      else if (hoods[0] !== region.name) return null;
    }
  }

  const rest = new URLSearchParams(p);
  for (const k of ['deal', 'type', 'island', 'neighborhoods']) rest.delete(k);
  return { path, rest };
}

/** Чиста адреса з ?query, або null. */
export function cleanCatalogHref(qs: string | URLSearchParams): string | null {
  const c = cleanCatalogPath(qs);
  if (!c) return null;
  const s = c.rest.toString();
  return `${c.path}${s ? `?${s}` : ''}`;
}

/** /condos-for-sale/roatan/west-bay → параметри каталогу; чужий шлях чи невідоме місто — null. */
export function parseCatalogPath(pathname: string): URLSearchParams | null {
  if (!CATALOG_PATH.test(pathname)) return null;
  const [seg, city, area] = pathname.split('/').filter(Boolean);
  const s = SEGMENTS[seg];
  if (!s) return null;
  const p = new URLSearchParams({ deal: s.deal });
  if (s.type) p.set('type', s.type);
  if (city) {
    const r = regionBySlug(city);
    if (!r) return null;
    p.set('island', r.name);
    if (area) {
      const name = Object.keys(r.areas).find((a) => a !== r.name && slugify(a) === area);
      if (!name) return null;
      p.set('neighborhoods', name);
    }
  }
  return p;
}

/** Усі міста й райони, що мають чисту адресу (для карти сайту й перелінковки). */
export function catalogPlaces() {
  return REGIONS.map((r) => ({
    region: r,
    areas: Object.keys(r.areas).filter((a) => a !== r.name).map((a) => ({ name: a, slug: slugify(a) })),
  }));
}

/**
 * Параметри каталогу з адреси в браузері: на чистій адресі частина фільтрів сидить у шляху,
 * а useSearchParams бачить лише ?query. pathname — без /es.
 */
export function catalogParams(pathname: string, sp: URLSearchParams | { entries(): IterableIterator<[string, string]> }): URLSearchParams {
  const out = new URLSearchParams(Array.from(sp.entries()));
  const fromPath = parseCatalogPath(pathname);
  if (fromPath) for (const [k, v] of fromPath) out.set(k, v);
  return out;
}

/** Посилання на каталог: чиста адреса, коли вона є, інакше /listings?… (для коду, що збирає посилання з частин). */
export function catalogLink(q: Record<string, string | undefined>): string {
  const sp = new URLSearchParams(Object.entries(q).filter((e): e is [string, string] => !!e[1]));
  return cleanCatalogHref(sp) ?? `/listings?${sp.toString()}`;
}
