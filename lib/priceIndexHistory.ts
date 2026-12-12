import { buildPriceIndex, type PriceIndex } from './priceIndex';
import type { HistoryListing, StatRow } from './types';

/**
 * «Індекс Hogarli» по місяцях. Заморожені випуски (price_index_snapshots) беремо як є; місяці до того,
 * як cron почав їх заморожувати, відновлюємо з історії цін: які оголошення стояли на сайті наприкінці
 * місяця і за якою ціною (listing_prices). Чого вже немає на сайті, в історії теж немає — тому такі
 * місяці позначені «rebuilt», і сторінка це пише.
 */

/** Місяць без хоча б стількох оголошень — ще не ринок, у ряд не беремо */
const MONTH_MIN = 20;

const monthStart = (d: Date, shift = 0) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + shift, 1));

/** Ціна оголошення на момент `at`: остання зміна до цієї дати; немає змін до неї — перша відома ціна */
function priceAt(l: HistoryListing, at: string): number {
  let price: number | null = null;
  for (const p of l.points) {
    if (p.at < at) price = p.price;
    else break;
  }
  return price ?? l.points[0]?.price ?? l.price;
}

/** Що стояло на сайті перед `end` (ISO, не включно), і ціни тих самих оголошень на початок місяця та за рік до того */
export function rowsBefore(list: HistoryListing[], end: string): StatRow[] {
  const yearBack = new Date(end);
  yearBack.setUTCFullYear(yearBack.getUTCFullYear() - 1);
  const ya = yearBack.toISOString();
  // початок місяця, до якого належить `end`: ціна тих самих оголошень тоді — зміна «за місяць»
  const ms = monthStart(new Date(new Date(end).getTime() - 1)).toISOString();
  return list.filter((l) => l.since < end).map((l) => ({
    deal: l.deal, type: l.type, beds: l.beds, price: priceAt(l, end), sqft: l.sqft,
    neighborhood: l.neighborhood, island: l.island,
    priceThen: l.since < ya ? priceAt(l, ya) : null,
    priceMonth: l.since < ms ? priceAt(l, ms) : null,
  }));
}

/**
 * Усі випуски від найстаршого: закриті місяці (знімок або відновлений) і поточний місяць наживо.
 * `snapshots` — заморожені випуски за ISO-датою першого числа («2026-11-01»).
 */
export function buildIndexHistory(list: HistoryListing[], snapshots: Map<string, PriceIndex>, now = new Date()): PriceIndex[] {
  const out: PriceIndex[] = [];
  const first = list.reduce<string | null>((m, l) => (!m || l.since < m ? l.since : m), null);
  const firstSnap = [...snapshots.keys()].sort()[0];
  const startIso = [first, firstSnap].filter(Boolean).sort()[0];
  if (startIso) {
    for (let m = monthStart(new Date(startIso)); m < monthStart(now); m = monthStart(m, 1)) {
      const key = m.toISOString().slice(0, 10);
      const snap = snapshots.get(key);
      if (snap) { out.push({ ...snap, kind: snap.kind ?? 'final' }); continue; }
      const ix = buildPriceIndex(rowsBefore(list, monthStart(m, 1).toISOString()), m);
      if (ix.total >= MONTH_MIN && ix.cities.length) out.push({ ...ix, kind: 'rebuilt' });
    }
  }
  const live = buildPriceIndex(rowsBefore(list, now.toISOString()), now);
  out.push({ ...live, kind: 'live' });
  return out;
}

/** «2026-11-01…» → «2026-11» для адреси випуску */
export const editionSlug = (ix: PriceIndex) => ix.month.slice(0, 7);
