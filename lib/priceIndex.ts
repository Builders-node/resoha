import { SQFT_PER_M2 } from './format';
import { REGIONS } from './regions';
import type { StatRow } from './types';

/**
 * «Індекс Hogarli»: щомісячна сторінка з цінами для журналістів і AI-пошуку.
 * Рахуємо з тих самих відкритих оголошень, що й статистика в каталозі (lib/priceStats):
 * медіана ціни продажу за m², медіана оренди, валова дохідність оренди і райони.
 * Зміна за рік — з історії listing_prices; поки історії мало, відсоток не показуємо.
 */

/** Менше оголошень у групі — медіана нічого не каже, групу не показуємо */
const MIN_N = 3;
/** Місто з меншою кількістю оголошень — «малий ринок»: у таблицях окремо, у висновках і на графіку не беремо */
export const MAIN_MIN = 10;
export const isMainCity = (c: CityIndex) => c.saleCount + c.rentCount >= MAIN_MIN;
/** Валова дохідність поза цими межами — майже напевно помилка в даних (ціна в лемпірах, оренда за день) */
const YIELD_MIN = 1;
const YIELD_MAX = 20;

/**
 * value — медіана всіх відкритих оголошень; change (за рік) і mom (за місяць) — зміна цін ТИХ САМИХ
 * оголошень, що були на сайті і тоді, і тепер. Інакше новий імпорт сотні дешевших квартир виглядав би
 * як «ціни впали на 20% за місяць».
 */
export type IndexValue = { value: number; change: number | null; mom?: number | null; count: number };

export type BedsRow = {
  /** 0 — студія, 1, 2, 3 (= 3+) */
  beds: number;
  sale: IndexValue | null;
  rent: IndexValue | null;
  /** валова дохідність: річна оренда / ціна продажу, у відсотках */
  yieldPct: number | null;
};

export type AreaRow = { name: string; perM2: IndexValue };

export type CityIndex = {
  slug: string;
  name: string;
  perM2: IndexValue | null;
  saleMedian: IndexValue | null;
  rentMedian: IndexValue | null;
  beds: BedsRow[];
  /** райони за ціною за m², найдорожчі першими */
  areas: AreaRow[];
  saleCount: number;
  rentCount: number;
};

export type PriceIndex = {
  /** перший день місяця випуску, ISO */
  month: string;
  /**
   * live — поточний місяць, рахується наживо; final — випуск, заморожений cron 1-го числа;
   * rebuilt — минулий місяць, відновлений з історії цін (до того, як почали заморожувати). Старі знімки — без поля.
   */
  kind?: 'live' | 'final' | 'rebuilt';
  cities: CityIndex[];
  /** райони з найбільшим зростанням ціни за m² за рік (усі міста) */
  rising: (AreaRow & { city: string })[];
  total: number;
};

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/** Зміна медіани тих самих оголошень: «тоді» → «тепер», у відсотках до десятих */
function sameListings(rows: StatRow[], then: (r: StatRow) => number | null | undefined, f: (price: number, r: StatRow) => number): number | null {
  const pairs = rows.filter((r) => then(r) != null);
  if (pairs.length < MIN_N) return null;
  const a = median(pairs.map((r) => f(then(r)!, r)));
  const b = median(pairs.map((r) => f(r.price, r)));
  return a > 0 ? Math.round(((b - a) / a) * 1000) / 10 : null;
}

function value(rows: StatRow[], f: (price: number, r: StatRow) => number): IndexValue | null {
  if (rows.length < MIN_N) return null;
  return {
    value: Math.round(median(rows.map((r) => f(r.price, r)))),
    change: sameListings(rows, (r) => r.priceThen, f),
    mom: sameListings(rows, (r) => r.priceMonth, f),
    count: rows.length,
  };
}

const perM2 = (price: number, r: StatRow) => (price / r.sqft) * SQFT_PER_M2;
const bedsOf = (r: StatRow) => Math.min(3, Math.max(0, r.beds));

export function buildPriceIndex(rows: StatRow[], now = new Date()): PriceIndex {
  const month = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
  const homes = rows.filter((r) => (r.type === 'condo' || r.type === 'house') && r.price > 0);

  const cities: CityIndex[] = REGIONS.map((reg) => {
    const own = homes.filter((r) => r.island === reg.name);
    const sale = own.filter((r) => r.deal === 'sale');
    const rent = own.filter((r) => r.deal === 'rent');
    const sized = sale.filter((r) => r.sqft > 0);

    const beds: BedsRow[] = [0, 1, 2, 3].map((b) => {
      const s = value(sale.filter((r) => bedsOf(r) === b), (p) => p);
      const rn = value(rent.filter((r) => bedsOf(r) === b), (p) => p);
      const y = s && rn ? Math.round(((rn.value * 12) / s.value) * 1000) / 10 : null;
      return { beds: b, sale: s, rent: rn, yieldPct: y !== null && y >= YIELD_MIN && y <= YIELD_MAX ? y : null };
    });

    const byArea = new Map<string, StatRow[]>();
    sized.forEach((r) => byArea.set(r.neighborhood, [...(byArea.get(r.neighborhood) ?? []), r]));
    const areas = [...byArea.entries()]
      .map(([name, list]) => ({ name, perM2: value(list, perM2) }))
      .filter((a): a is AreaRow => a.perM2 !== null)
      .sort((a, b) => b.perM2.value - a.perM2.value);

    return {
      slug: reg.slug,
      name: reg.name,
      perM2: value(sized, perM2),
      saleMedian: value(sale, (p) => p),
      rentMedian: value(rent, (p) => p),
      beds,
      areas,
      saleCount: sale.length,
      rentCount: rent.length,
    };
  }).filter((c) => c.perM2 || c.saleMedian || c.rentMedian); // міста без жодної медіани — лише «—» у таблиці

  const rising = cities
    .flatMap((c) => c.areas.map((a) => ({ ...a, city: c.name })))
    .filter((a) => a.perM2.change !== null && a.perM2.change > 0)
    .sort((a, b) => b.perM2.change! - a.perM2.change!)
    .slice(0, 5);

  return { month, cities, rising, total: homes.length };
}

/** Рядки CSV для журналістів: одна метрика на рядок, без форматування валюти */
export function priceIndexCsv(ix: PriceIndex): string[][] {
  const out: string[][] = [['month', 'city', 'metric', 'beds', 'value_usd', 'change_yoy_pct', 'listings']];
  const m = ix.month.slice(0, 7);
  const push = (city: string, metric: string, beds: string, v: IndexValue | null) => {
    if (v) out.push([m, city, metric, beds, String(v.value), v.change === null ? '' : String(v.change), String(v.count)]);
  };
  for (const c of ix.cities) {
    push(c.name, 'sale_price_per_m2', 'all', c.perM2);
    push(c.name, 'sale_price_median', 'all', c.saleMedian);
    push(c.name, 'rent_month_median', 'all', c.rentMedian);
    for (const b of c.beds) {
      const label = b.beds === 3 ? '3+' : b.beds === 0 ? 'studio' : String(b.beds);
      push(c.name, 'sale_price_median', label, b.sale);
      push(c.name, 'rent_month_median', label, b.rent);
      if (b.yieldPct !== null) out.push([m, c.name, 'gross_rental_yield_pct', label, String(b.yieldPct), '', '']);
    }
    for (const a of c.areas) push(`${c.name} / ${a.name}`, 'sale_price_per_m2', 'all', a.perM2);
  }
  return out;
}

type Tr = (key: string, vars?: Record<string, string | number>) => string;

/**
 * Зміна ціни за m² міста за місяць — по тих самих оголошеннях (IndexValue.mom). Для старих знімків без mom
 * поля — null: різниця медіан двох різних наборів оголошень вводила б в оману.
 */
export function monthChange(c: CityIndex): number | null {
  return c.perM2?.mom ?? null;
}

const signed = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toFixed(1)}`;

/** Головні висновки місяця — готові речення для статті й листа пресі. Лише міста з MAIN_MIN+ оголошень. */
export function priceIndexFindings(cities: CityIndex[], t: Tr, usd: (n: number) => string, prev?: PriceIndex | null, prevLabel?: string): string[] {
  const out: string[] = [];
  const main = cities.filter(isMainCity);
  const priced = main.filter((c) => c.perM2);
  if (priced.length >= 2) {
    const sorted = [...priced].sort((a, b) => b.perM2!.value - a.perM2!.value);
    const [hi, lo] = [sorted[0], sorted[sorted.length - 1]];
    out.push(t('A square metre in {hi} costs a median {hiv}, against {lov} in {lo}.', {
      hi: hi.name, hiv: usd(hi.perM2!.value), lo: lo.name, lov: usd(lo.perM2!.value),
    }));
  }
  if (prev && prevLabel) {
    for (const c of priced) {
      const ch = monthChange(c);
      if (ch !== null && Math.abs(ch) >= 0.1) {
        out.push(t('In {city}, asking prices per m² of the same listings moved {pct}% since {month}.', { city: c.name, pct: signed(ch), month: prevLabel }));
      }
    }
  }
  for (const c of priced) {
    if (c.perM2!.change !== null) {
      out.push(t('In {city}, the median asking price per m² changed {pct}% in a year.', { city: c.name, pct: signed(c.perM2!.change) }));
    }
  }
  const yields = main.flatMap((c) => c.beds.filter((b) => b.yieldPct !== null).map((b) => ({ c, b })))
    .sort((a, b) => b.b.yieldPct! - a.b.yieldPct!);
  if (yields.length) {
    const { c, b } = yields[0];
    out.push(b.beds === 0
      ? t('The best gross rental yield is in studios in {city}: {pct}% a year before costs.', { city: c.name, pct: b.yieldPct!.toFixed(1) })
      : t('The best gross rental yield is in {beds}-bedroom homes in {city}: {pct}% a year before costs.', {
        beds: b.beds === 3 ? '3+' : b.beds, city: c.name, pct: b.yieldPct!.toFixed(1),
      }));
  }
  for (const c of main) {
    if (c.areas.length >= 2) {
      out.push(t('The most expensive area of {city} is {area} at {v} per m².', {
        city: c.name, area: c.areas[0].name, v: usd(c.areas[0].perM2.value),
      }));
    }
  }
  return out;
}

/** «2026-11» ↔ перше число місяця. Випуск за місяць замерзає 1-го числа наступного. */
export const MONTH_RE = /^(\d{4})-(0[1-9]|1[0-2])$/;
export function parseIndexMonth(s: string): string | null {
  const m = MONTH_RE.exec(s);
  return m ? `${m[1]}-${m[2]}-01` : null;
}
/** Місяць, за який випускаємо індекс сьогодні: минулий */
export function lastClosedMonth(now = new Date()): string {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
  return d.toISOString().slice(0, 10);
}
