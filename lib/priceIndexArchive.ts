import { supabaseAnon } from './supabase/anon';
import type { PriceIndex } from './priceIndex';

/**
 * Архів випусків «Індексу Hogarli» (міграція 0109): 1-го числа cron заморожує індекс за минулий
 * місяць, і сторінка /market/price-index/2026-11 завжди показує ті самі цифри, що пішли пресі.
 * Без міграції чи бази — порожньо, сторінки архіву просто немає.
 */
export async function indexSnapshot(month: string): Promise<PriceIndex | null> {
  try {
    const { data } = await supabaseAnon().from('price_index_snapshots').select('data').eq('month', month).maybeSingle();
    return (data?.data as PriceIndex | undefined) ?? null;
  } catch {
    return null;
  }
}

/** Місяці випусків, нові першими */
export async function indexMonths(): Promise<string[]> {
  try {
    const { data } = await supabaseAnon().from('price_index_snapshots').select('month').order('month', { ascending: false }).limit(120);
    return (data ?? []).map((r: { month: string }) => String(r.month).slice(0, 10));
  } catch {
    return [];
  }
}
