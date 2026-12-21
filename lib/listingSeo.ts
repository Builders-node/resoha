import { makeT, type Lang } from './i18n';
import { EMPTY_FILTERS, type Filters } from './filters';
import { catalogTitle, catalogUrl } from './catalogSeo';
import { DEAL_LABELS } from './format';
import { areaForNeighborhood } from './content/areas';
import { listingCity, type L } from './listingSnippet';

/** Заголовок, довідка й опис для пошуковиків — у lib/listingSnippet.ts (без серверних імпортів: їх бере й превʼю Google у редакторі). */
export { listingCity, listingHeadline, listingMetaTitle, listingSummary, listingMetaDescription } from './listingSnippet';

const filters = (patch: Partial<Filters>): Filters => ({ ...EMPTY_FILTERS, ...patch });
const CATALOG_TYPES = new Set(['house', 'condo', 'land', 'commercial']);

/**
 * Хлібні крихти через сторінки каталогу, які самі індексуються й стоять у карті сайту:
 * Головна › Продаж › Роатан › Кондо на продаж у West Bay › оголошення.
 */
export function listingCrumbs(l: L & { id: string }, lang: Lang) {
  const t = makeT(lang);
  const city = listingCity(l);
  const type = CATALOG_TYPES.has(l.type) ? l.type : '';
  const local = filters({ deal: l.deal, type, neighborhoods: l.neighborhood ? [l.neighborhood] : [] });
  return [
    { name: t('Home'), path: '/' },
    { name: t(DEAL_LABELS[l.deal]), path: catalogUrl(filters({ deal: l.deal })) },
    ...(city ? [{ name: city, path: catalogUrl(filters({ deal: l.deal, island: city })) }] : []),
    ...(l.neighborhood && l.neighborhood !== city ? [{ name: catalogTitle(local, lang), path: catalogUrl(local) }] : []),
    { name: l.title, path: `/listings/${l.id}` },
  ];
}

/**
 * «Більше схожого» текстовими посиланнями: той самий тип у районі й у місті, усе в районі,
 * спальні в місті, гід по району. Це головний шлях, яким вага сторінок оголошень
 * перетікає на посадкові сторінки каталогу і назад.
 */
export function listingExploreLinks(l: L, lang: Lang) {
  const t = makeT(lang);
  const city = listingCity(l);
  const type = CATALOG_TYPES.has(l.type) ? l.type : '';
  const hood = l.neighborhood && l.neighborhood !== city ? [l.neighborhood] : [];
  const combos: Filters[] = [
    ...(hood.length && type ? [filters({ deal: l.deal, type, neighborhoods: hood })] : []),
    ...(hood.length ? [filters({ deal: l.deal, neighborhoods: hood })] : []),
    ...(type && city ? [filters({ deal: l.deal, type, island: city })] : []),
    ...(type && type !== 'land' && type !== 'commercial' && l.beds > 0 && city
      ? [filters({ deal: l.deal, type, island: city, beds: [String(Math.min(l.beds, 4))] })] : []),
    ...(l.deal === 'sale' && l.oceanfront && city ? [filters({ deal: 'sale', island: city, oceanfront: true })] : []),
    ...(city ? [filters({ deal: l.deal === 'sale' ? 'rent' : 'sale', island: city })] : []),
  ];
  const seen = new Set<string>();
  const links = combos
    .map((f) => ({ name: catalogTitle(f, lang), path: catalogUrl(f) }))
    .filter((x) => !seen.has(x.path) && seen.add(x.path));
  const area = areaForNeighborhood(l.neighborhood);
  if (area) links.push({ name: t('{area} area guide: prices and what it is like to live there', { area: area.name }), path: `/areas/${area.slug}` });
  return links;
}
