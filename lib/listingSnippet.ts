import type { Listing } from './types';
import { makeT, type Lang } from './i18n';
import { fmtNumber, fmtPrice, sqftToM2 } from './format';
import { regionByName, regionOfArea } from './regions';

/**
 * Сторінка оголошення для пошуковиків: заголовок і опис з фактів, а не лише з тексту ріелтора,
 * «хлібні крихти» через індексовані сторінки каталогу і перелинковка на них. Шукають
 * «2 bedroom condo for sale West Bay Roatan», а ріелтор пише «Ocean View Paradise» — тому
 * тип, угоду, район і місто додаємо самі, і лише ті, яких у назві ще немає.
 */
export type L = Pick<Listing, 'deal' | 'type' | 'title' | 'island' | 'neighborhood' | 'price' | 'beds' | 'baths' | 'sqft' | 'lotAcres' | 'year' | 'hoa' | 'oceanfront' | 'status' | 'development' | 'unitNo'>;

/** Місто чи острів оголошення: з колонки island, а якщо там порожньо — з району. */
export const listingCity = (l: Pick<Listing, 'island' | 'neighborhood'>) =>
  regionByName(l.island)?.name ?? regionOfArea(l.neighborhood)?.name ?? l.island;

/** Однина окремо від словника: там «land» уже перекладено множиною для каталогу. */
const SINGULAR: Record<Lang, Record<string, string>> = {
  en: { house: 'house', condo: 'condo', land: 'land', commercial: 'commercial property' },
  es: { house: 'casa', condo: 'condominio', land: 'terreno', commercial: 'local comercial' },
};

/** «2-bed condo for sale in West Bay, Roatán» — те, що люди вводять у пошук. */
export function listingHeadline(l: L, lang: Lang) {
  const t = makeT(lang);
  let what = SINGULAR[lang][l.type] ?? t('property');
  if (l.type !== 'land' && l.type !== 'commercial') {
    what = l.beds === 1 ? t('1-bed {what}', { what })
      : l.beds > 0 ? t('{n}-bed {what}', { n: l.beds, what }) : t('studio {what}', { what });
  }
  if (l.oceanfront) what = t('oceanfront {what}', { what });
  what = l.deal === 'rent' ? t('{what} for rent', { what }) : t('{what} for sale', { what });
  const city = listingCity(l);
  const place = l.neighborhood && l.neighborhood !== city ? `${l.neighborhood}, ${city}` : city;
  const s = t('{what} in {place}', { what, place });
  return s.charAt(0).toUpperCase() + s.slice(1);
}

const fold = (s: string) => s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Коротка назва типу для <title>: «Studio», «2-bed condo», «Casa de 3 hab.». */
const SHORT: Record<Lang, { studio: string; beds: (n: number, what: string) => string; deal: Record<string, string> }> = {
  en: { studio: 'Studio', beds: (n, what) => `${n}-bed ${what}`, deal: { sale: 'for sale', rent: 'for rent' } },
  es: { studio: 'Estudio', beds: (n, what) => `${what} de ${n} hab.`, deal: { sale: 'en venta', rent: 'en alquiler' } },
};

/** Скільки знаків <title> влазить у видачу (65) разом з « | Hogarli». */
const TITLE_MAX = 55;

/**
 * <title> за шаблоном «{тип} {угода}, {будинок}, {район} · {ціна}» — до ~55 знаків, щоб разом
 * з « | Hogarli» Google не обрізав. Будинок — ЖК з номером квартири; у звичайного оголошення
 * англійською — коротка назва ріелтора, якщо влазить. Іспанською назву ріелтора не беремо:
 * вона англійська. Не влазить — у ЖК жертвуємо районом (будинок з номером квартири робить
 * заголовок унікальним), у решти — назвою ріелтора.
 */
export function listingMetaTitle(l: L & { address?: string }, lang: Lang) {
  const sh = SHORT[lang];
  const base = SINGULAR[lang][l.type] ?? makeT(lang)('property');
  let what = base;
  if (l.type !== 'land' && l.type !== 'commercial') {
    what = l.beds > 0 ? sh.beds(l.beds, base) : l.type === 'condo' ? sh.studio : base;
  }
  const head = `${what.charAt(0).toUpperCase()}${what.slice(1)} ${sh.deal[l.deal] ?? ''}`.trim();
  const city = listingCity(l);
  const area = l.neighborhood || city;
  const price = fmtPrice(l.price, l.deal, lang);
  const building = l.development
    ? `${l.development.name}${l.unitNo ? ` #${l.unitNo}` : ''}`
    : lang === 'en' ? l.title.trim() : (l.address ?? '').trim();
  const fold2 = (s: string) => fold(s).replace(/[^a-z0-9]+/g, ' ').trim();
  // назва ріелтора, що лише повторює тип і угоду («Studio for rent»), нічого не додає
  const useful = building && !fold2(head).includes(fold2(building));
  const options = [
    `${head}, ${useful ? `${building}, ` : ''}${area} · ${price}`,
    l.development && useful ? `${head}, ${building} · ${price}` : `${head}, ${area} · ${price}`,
    // довга назва колонії («Colonia Jardines del Valle») — останній варіант з містом
    ...(!l.development && city && city !== area ? [`${head}, ${city} · ${price}`] : []),
  ];
  return options.find((o) => o.length <= TITLE_MAX) ?? options.reduce((a, b) => (b.length < a.length ? b : a));
}

/**
 * Довідка про обʼєкт кількома реченнями з полів оголошення. Іде в meta description і
 * видимим абзацом на сторінці: її однаково читають люди, пошуковики й AI-асистенти,
 * а в оголошень з коротким описом вона прибирає «тонкий контент».
 */
export function listingSummary(l: L, lang: Lang) {
  const t = makeT(lang);
  const parts: string[] = [];
  const price = fmtPrice(l.price, l.deal, lang);
  parts.push(t('{headline}, listed at {price}.', { headline: listingHeadline(l, lang), price }));
  if (l.type !== 'land') {
    const size: string[] = [];
    if (l.beds > 0) size.push(t(l.beds === 1 ? '1 bedroom' : '{n} bedrooms', { n: l.beds }));
    if (l.baths > 0) size.push(t(l.baths === 1 ? '1 bathroom' : '{n} bathrooms', { n: l.baths }));
    if (l.sqft > 0) size.push(`${fmtNumber(sqftToM2(l.sqft))} m² (${fmtNumber(l.sqft)} ft²)`);
    if (size.length) parts.push(`${size.join(', ')}.`);
    if (l.deal === 'sale' && l.sqft > 0 && l.price > 0) {
      parts.push(t('That is about {ppsf} per ft².', { ppsf: `$${fmtNumber(Math.round(l.price / l.sqft))}` }));
    }
  }
  if (l.lotAcres > 0) parts.push(t('Lot of {n} acres.', { n: l.lotAcres }));
  if (l.year > 0) parts.push(t('Built in {year}.', { year: l.year }));
  if (l.hoa > 0) parts.push(t('HOA {hoa} a month.', { hoa: `$${fmtNumber(l.hoa)}` }));
  if (l.development) {
    parts.push(l.unitNo
      ? t('Unit {n} in {name}.', { n: l.unitNo, name: l.development.name })
      : t('Part of {name}.', { name: l.development.name }));
  }
  if (l.status === 'reserved') parts.push(t('Currently reserved.'));
  return parts.join(' ');
}

/** meta description: довідка, потім початок опису ріелтора — до ~155 знаків, по межі слова. */
export function listingMetaDescription(l: L & { text: string; textEs?: string }, lang: Lang) {
  // іспанською без body_es опис ріелтора не дописуємо: англійський хвіст у сніпеті /es ні до чого
  const body = (lang === 'es' ? l.textEs ?? '' : l.text).replace(/\s+/g, ' ').trim();
  const s = `${listingSummary(l, lang)} ${body}`.trim();
  if (s.length <= 155) return s;
  const cut = s.slice(0, 152);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), 120))}…`;
}

