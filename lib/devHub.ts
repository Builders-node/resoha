import { listDevelopers, listDevelopments, queryListings } from './db';
import { offerLive, type Development } from './types';
import { trackPromo } from './promo';
import { fromPrice, salesLabel } from './units';
import { getMoney } from './currencyServer';
import type { DevItem } from '@/components/DevelopmentsExplorer';

/**
 * Сторінки міст для хабу новобудов: адреса /developments/city/<slug>. Місто в базі — поле
 * developments.island (історична назва). Тексти — англійською; іспанські — у словнику es/developments.
 */
export const DEV_CITIES = [
  {
    slug: 'roatan', city: 'Roatán',
    title: 'New developments in Roatán',
    intro: 'Beachfront condos, villas and resort projects on Roatán, with prices and payment plans straight from the developer.',
  },
  {
    slug: 'san-pedro-sula', city: 'San Pedro Sula',
    title: 'New developments in San Pedro Sula',
    intro: 'Apartment towers and gated communities in San Pedro Sula, with prices, unit availability and developer payment plans.',
  },
  {
    slug: 'tegucigalpa', city: 'Tegucigalpa',
    title: 'New developments in Tegucigalpa',
    intro: 'New apartment buildings and residential projects in Tegucigalpa, with prices, completion dates and developer payment plans.',
  },
] as const;

export type DevCity = (typeof DEV_CITIES)[number];
export const devCity = (slug: string): DevCity | undefined => DEV_CITIES.find((c) => c.slug === slug);

/** ЖК для хабу: ціна «від», кількість квартир, розстрочка — усе пораховано на сервері. */
export async function loadDevItems(): Promise<DevItem[]> {
  const devs = await listDevelopments(); // відмічені адміном — першими (див. listDevelopments)
  return toDevItems(devs);
}

/** ЖК → картки хабу: ціна «від», квартири, логотип забудовника (для «Logo on the map»), пропозиція. */
async function toDevItems(devs: Development[]): Promise<DevItem[]> {
  // ціна «від» і кількість квартир — по одній вибірці на ЖК; їх небагато
  const [units, money, companies] = await Promise.all([
    Promise.all(devs.map((d) => queryListings({ developmentId: d.id }))), getMoney(),
    devs.some((d) => d.promoFlags.includes('map_logo')) ? listDevelopers() : Promise.resolve([]),
  ]);
  const logos = new Map(companies.map((c) => [c.id, c.logo]));
  await trackPromo('development', devs.map((d) => ({ id: d.id, featured: d.featured, promo: d.promoFlags })), 'impression');
  return devs.map((d, i) => {
    const from = fromPrice(units[i].filter((u) => u.deal === 'sale'));
    const plan = Boolean(d.finance.months || d.finance.downPct != null || d.payment.trim());
    const brand = d.promoFlags.includes('map_logo');
    return {
      id: d.id, slug: d.slug, name: d.name, developer: d.developer, neighborhood: d.neighborhood, city: d.island,
      completion: d.completion, stage: d.stage, progress: d.progress, photo: d.photos[0], featured: d.featured, sales: salesLabel(d.sales), salesKey: d.sales,
      units: units[i].length, from: from === null ? null : money.amount(from), fromValue: from, lat: d.lat, lng: d.lng,
      plan, interestFree: plan && d.finance.rate === 0 && Boolean(d.finance.months),
      offer: offerLive(d.offer) ? d.offer.title : '',
      offerPromo: d.promoFlags.includes('offer'),
      // логотип забудовника, а без нього — перше фото ЖК
      logo: brand ? (d.developerId && logos.get(d.developerId)) || d.photos[0] || '' : '',
    };
  });
}

/** Вітрина пропозицій забудовників: усі живі пропозиції, оплачені «Special offer» — першими. */
export async function loadOffers(): Promise<(DevItem & { offerText: string; offerUntil: string })[]> {
  const devs = (await listDevelopments()).filter((d) => offerLive(d.offer));
  devs.sort((a, b) => Number(b.promoFlags.includes('offer')) - Number(a.promoFlags.includes('offer')));
  const items = await toDevItems(devs);
  return items.map((it, i) => ({ ...it, offerText: devs[i].offer.text, offerUntil: devs[i].offer.until }));
}

/** «Recommended developments» на сторінці ЖК: до трьох інших ЖК з живим «recommend», у випадковому порядку. */
export async function loadRecommended(exceptId: string, max = 3): Promise<DevItem[]> {
  const pool = (await listDevelopments()).filter((d) => d.id !== exceptId && d.promoFlags.includes('recommend'));
  const picked = pool.sort(() => Math.random() - 0.5).slice(0, max);
  return picked.length ? toDevItems(picked) : [];
}
