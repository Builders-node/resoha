import { listDevelopments, queryListings } from './db';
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
  // ціна «від» і кількість квартир — по одній вибірці на ЖК; їх небагато
  const [units, money] = await Promise.all([Promise.all(devs.map((d) => queryListings({ developmentId: d.id }))), getMoney()]);
  await trackPromo('development', devs, 'impression');
  return devs.map((d, i) => {
    const from = fromPrice(units[i].filter((u) => u.deal === 'sale'));
    const plan = Boolean(d.finance.months || d.finance.downPct != null || d.payment.trim());
    return {
      id: d.id, slug: d.slug, name: d.name, developer: d.developer, neighborhood: d.neighborhood, city: d.island,
      completion: d.completion, stage: d.stage, progress: d.progress, photo: d.photos[0], featured: d.featured, sales: salesLabel(d.sales), salesKey: d.sales,
      units: units[i].length, from: from === null ? null : money.amount(from), fromValue: from, lat: d.lat, lng: d.lng,
      plan, interestFree: plan && d.finance.rate === 0 && Boolean(d.finance.months),
    };
  });
}
