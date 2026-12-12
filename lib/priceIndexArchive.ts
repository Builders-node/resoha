import { cache } from 'react';
import { priceHistoryListings } from './db';
import type { PriceIndex } from './priceIndex';
import { buildIndexHistory } from './priceIndexHistory';
import { supabaseAnon } from './supabase/anon';

/**
 * Архів випусків «Індексу Hogarli» (міграція 0109): 1-го числа cron заморожує індекс за минулий
 * місяць, і сторінка /market/price-index/2026-11 завжди показує ті самі цифри, що пішли пресі.
 * Усі випуски індексу від найстаршого (останній — поточний місяць наживо): заморожені знімки плюс
 * минулі місяці, відновлені з історії цін (lib/priceIndexHistory.ts). Без бази — порожньо.
 */
export const indexHistory = cache(async (): Promise<PriceIndex[]> => {
  const [list, snaps] = await Promise.all([
    priceHistoryListings().catch(() => []),
    (async () => {
      try {
        const { data } = await supabaseAnon().from('price_index_snapshots').select('month, data').order('month').limit(120);
        return new Map((data ?? []).map((r: { month: string; data: PriceIndex }) => [String(r.month).slice(0, 10), r.data]));
      } catch {
        return new Map<string, PriceIndex>();
      }
    })(),
  ]);
  return buildIndexHistory(list, snaps);
});
