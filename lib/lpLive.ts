import { cache } from 'react';
import { unstable_cache } from 'next/cache';
import { mapListing, queryListings, ALL_LISTINGS } from './db';
import { supabaseAnon } from './supabase/anon';
import type { LandFacts, Listing } from './types';
import type { LpPhoto } from './landingPhotos';

/**
 * Снимок открытых объявлений для лендингов, счётчиков и медиан.
 *
 * Раньше каждый заход на лендинг тянул из базы все ~3 700 объявлений целиком (≈9 МБ, четыре
 * запроса подряд) — страница стояла 2 секунды до первого байта. Теперь снимок один на весь сайт:
 * общий кеш Next на 10 минут, только нужные колонки, первое фото, без описаний. Сам кеш — кортежи
 * со словарём (см. Packed), чтобы уложиться в лимит записи (2 МБ) с запасом на рост каталога.
 * Читаем гостевым клиентом без куки — витрина и так одинакова для всех.
 */
const SNAPSHOT_COLS = 'id, deal, type, title, island, neighborhood, price, sqft, photos, tags, '
  + 'agent_id, agency_id, development_id, status, active, featured, featured_rank, created_at';

/**
 * Повторяющиеся строки (тип, сделка, город, район, агент, агенция, ЖК) — номерами в общем словаре:
 * так снимок ~3 700 объявлений весит около 1 МБ, а не 1,4 МБ.
 */
type Packed = [
  id: string, deal: number, type: number, title: string, island: number, neighborhood: number,
  price: number, sqft: number, photo: string, tags: string[], agentId: number, agencyId: number,
  developmentId: number, land: LandFacts | null,
];
type Snapshot = { dict: (string | null)[]; rows: Packed[] };

function pack(listings: Listing[]): Snapshot {
  const dict: (string | null)[] = [];
  const index = new Map<string | null, number>();
  const ref = (v: string | null | undefined) => {
    const k = v ?? null;
    let i = index.get(k);
    if (i === undefined) { i = dict.length; dict.push(k); index.set(k, i); }
    return i;
  };
  const rows = listings.map((l): Packed => [
    l.id, ref(l.deal), ref(l.type), l.title, ref(l.island), ref(l.neighborhood ?? ''), l.price, l.sqft ?? 0,
    l.photos?.[0] ?? '', l.tags ?? [], ref(l.agentId), ref(l.agencyId), ref(l.developmentId),
    // паспорт участка нужен только участкам (land-passport, LpLive mode="land")
    l.type === 'land' ? l.land : null,
  ]);
  return { dict, rows };
}

function unpack({ dict, rows }: Snapshot): Listing[] {
  return rows.map(([id, deal, type, title, island, neighborhood, price, sqft, photo, tags, agentId, agencyId, developmentId, land]) => ({
    ...mapListing({
      id, deal: dict[deal], type: dict[type], title, island: dict[island], neighborhood: dict[neighborhood] ?? '',
      price, sqft, tags, photos: photo ? [photo] : [], agent_id: dict[agentId], agency_id: dict[agencyId],
      development_id: dict[developmentId], active: true, status: 'available',
    }),
    land,
  }));
}

const snapshot = unstable_cache(async (): Promise<Snapshot> => {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) return { dict: [], rows: [] };
  return pack(await queryListings({}, ALL_LISTINGS, { client: supabaseAnon(), base: SNAPSHOT_COLS }));
}, ['lp-open-listings-v2'], { revalidate: 600 });

/** Все открытые объявления (снимок, до 10 минут). Без базы — пустой список, и живые блоки не рисуются. */
export const openListings = cache(async (): Promise<Listing[]> => {
  try {
    return unpack(await snapshot());
  } catch {
    return [];
  }
});

export const median = (xs: number[]) => {
  const s = xs.filter((x) => x > 0).sort((a, b) => a - b);
  if (!s.length) return null;
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
};

export const toPhoto = (l: Listing): LpPhoto | null => (l.photos?.[0]
  ? { src: l.photos[0], title: l.title, place: [l.neighborhood, l.island].filter(Boolean).join(', '), href: `/listings/${l.id}` }
  : null);

/** Сначала фото из нашего хранилища: чужие хотлинки иногда не отдаются, и плитка остаётся тёмной. */
const ownHosted = (src: string) => src.includes('/storage/v1/object/public/');

/**
 * Разнообразие: по одному объявлению на ЖК (квартиры одного проекта — почти одинаковые фото),
 * районы по кругу, свои фото первыми.
 */
export function diverse(rows: Listing[], max = 10): LpPhoto[] {
  const seen = new Set<string>();
  const groups = new Map<string, Listing[]>();
  [...rows.filter((l) => l.photos?.[0] && ownHosted(l.photos[0])), ...rows.filter((l) => l.photos?.[0] && !ownHosted(l.photos[0]))].forEach((l) => {
    const keys = [l.developmentId, l.title.includes(' · ') ? l.title.split(' · ')[0].trim().toLowerCase() : null, l.photos[0]].filter(Boolean) as string[];
    if (keys.some((k) => seen.has(k))) return;
    keys.forEach((k) => seen.add(k));
    const g = l.neighborhood || l.island;
    groups.set(g, [...(groups.get(g) ?? []), l]);
  });
  const out: Listing[] = [];
  const lists = [...groups.values()];
  for (let i = 0; out.length < max && lists.some((g) => g.length > i); i++) lists.forEach((g) => { if (g[i] && out.length < max) out.push(g[i]); });
  return out.map(toPhoto).filter((p): p is LpPhoto => !!p);
}

export type LiveFilter = { island?: string; islands?: string[]; deal?: 'sale' | 'rent'; type?: Listing['type']; homesOnly?: boolean; neighborhoods?: string[]; tag?: string };

export function filterListings(all: Listing[], f: LiveFilter) {
  return all.filter((l) => (!f.island || l.island === f.island)
    && (!f.islands || f.islands.includes(l.island))
    && (!f.deal || l.deal === f.deal)
    && (!f.type || l.type === f.type)
    && (!f.homesOnly || l.type !== 'land')
    && (!f.neighborhoods || f.neighborhoods.includes(l.neighborhood))
    && (!f.tag || l.tags?.includes(f.tag)));
}

/** Сводка по выборке: сколько всего, на продажу, в аренду, медианы цен дома и аренды. */
export function liveStats(rows: Listing[]) {
  const sale = rows.filter((l) => l.deal === 'sale');
  const rent = rows.filter((l) => l.deal === 'rent');
  return {
    total: rows.length,
    sale: sale.length,
    rent: rent.length,
    land: sale.filter((l) => l.type === 'land').length,
    medianHome: median(sale.filter((l) => l.type !== 'land').map((l) => l.price)),
    medianLand: median(sale.filter((l) => l.type === 'land').map((l) => l.price)),
    medianRent: median(rent.map((l) => l.price)),
  };
}

/** Города по числу объявлений, большие первыми. */
export function byCity(rows: Listing[]) {
  const m = new Map<string, Listing[]>();
  rows.forEach((l) => { if (l.island) m.set(l.island, [...(m.get(l.island) ?? []), l]); });
  return [...m.entries()].sort((a, b) => b[1].length - a[1].length);
}
