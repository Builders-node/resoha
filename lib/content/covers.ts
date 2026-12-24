import { cache } from 'react';
import { queryListings } from '@/lib/db';
import { REGIONS } from '@/lib/regions';
import type { PropertyType } from '@/lib/types';
import type { Block, Figure } from './guides';
import { getGuides, getPosts } from './store';

/** Фото на картці статті чи гайду. */
export type Cover = { src: string; alt: string };

type Text = { slug: string; title: string; description: string; hero?: Figure; sections: { body: Block[] }[] };

/** Власне фото тексту: головне, а без нього — перше справжнє фото з тексту. */
export function firstPhoto(hero: Figure | undefined, sections: { body: Block[] }[]): Cover | undefined {
  const fig = hero ?? sections.flatMap((s) => s.body).find((b): b is { image: Figure } => typeof b === 'object' && b !== null && 'image' in b)?.image;
  return fig ? { src: fig.src, alt: fig.alt } : undefined;
}

const norm = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Слова тексту → тип обʼєкта: гайд про ділянки отримує фото ділянки, про кондо — кондо. */
const TYPE_WORDS: [PropertyType, RegExp][] = [
  ['land', /\b(land|lot|lots|plot|plots|terreno|terrenos)\b/],
  ['condo', /\b(condo|condos|apartment|apartamento)\b/],
  ['house', /\b(house|houses|home|homes|casa)\b/],
  ['commercial', /\b(commercial|business|local comercial)\b/],
];

/**
 * Фото на картки всіх статей і гайдів (решение Edward 24.12.2026: картка без фото виглядає порожньою).
 * Своє фото тексту — першим; без нього — справжнє фото опублікованого оголошення з того місця, про яке текст
 * (район у назві важить більше за місто, тип обʼєкта — ще трохи), щоразу інше, поки вистачає фото.
 * Без бази — лише власні фото, решта карток лишається з намальованою обкладинкою.
 * Ключ — `guide:slug` або `post:slug`.
 */
export const textCovers = cache(async (): Promise<Map<string, Cover>> => {
  const [guides, posts, listings] = await Promise.all([
    getGuides(), getPosts(), queryListings({}, 1000).catch(() => []),
  ]);
  const out = new Map<string, Cover>();
  const texts: [string, Text][] = [...guides.map((g) => [`guide:${g.slug}`, g] as [string, Text]), ...posts.map((p) => [`post:${p.slug}`, p as Text] as [string, Text])];

  const pool = listings
    .filter((l) => l.photos?.[0])
    .map((l) => ({ src: l.photos[0], alt: l.title, city: norm(l.island ?? ''), area: norm(l.neighborhood ?? ''), type: l.type }));
  const used = new Set<string>();
  const cities = REGIONS.map((r) => norm(r.name));
  const areas = [...new Set(pool.map((p) => p.area).filter((a) => a.length > 3))];

  for (const [key, text] of texts) {
    const own = firstPhoto(text.hero, text.sections);
    if (own) { out.set(key, own); used.add(own.src); }
  }
  for (const [key, text] of texts) {
    if (out.has(key) || !pool.length) continue;
    const words = norm(`${text.title} ${text.description}`);
    const inText = (place: string) => words.includes(place);
    const myAreas = areas.filter(inText);
    // місто з тексту; немає жодного — Роатан, про нього більшість текстів
    const myCities = cities.filter(inText);
    if (!myCities.length && !myAreas.length) myCities.push(norm(REGIONS[0].name));
    // тип — за назвою тексту, а якщо там нема — за описом
    const typeIn = (s: string) => TYPE_WORDS.find(([, re]) => re.test(s))?.[0];
    const myType = typeIn(norm(text.title)) ?? typeIn(norm(text.description));
    const score = (p: (typeof pool)[number]) =>
      (myAreas.includes(p.area) ? 4 : 0) + (myCities.includes(p.city) ? 2 : 0) + (myType === p.type ? 1 : 0)
      // фото з водяним знаком агенції (tokko water_pics) — лише коли інших нема
      - (p.src.includes('/water_pics/') ? 3 : 0) - (used.has(p.src) ? 10 : 0);
    let best = pool[0];
    for (const p of pool) if (score(p) > score(best)) best = p;
    out.set(key, { src: best.src, alt: best.alt });
    used.add(best.src);
  }
  return out;
});
