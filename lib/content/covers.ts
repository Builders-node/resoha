import { cache } from 'react';
import type { Block, Figure } from './guides';
import { getGuides, getPosts } from './store';

/** Фото на картці статті чи гайду. */
export type Cover = { src: string; alt: string };

/** Власне фото тексту: головне, а без нього — перше справжнє фото з тексту. */
export function firstPhoto(hero: Figure | undefined, sections: { body: Block[] }[]): Cover | undefined {
  const fig = hero ?? sections.flatMap((s) => s.body).find((b): b is { image: Figure } => typeof b === 'object' && b !== null && 'image' in b)?.image;
  return fig ? { src: fig.src, alt: fig.alt } : undefined;
}

/**
 * Фото на картки всіх статей і гайдів: лише власне фото тексту (решение Edward 24.12.2026).
 * Тексту без фото картка показує намальовану обкладинку рубрики з іконкою (`BlogCover`), чужих фото не підставляємо.
 * Ключ — `guide:slug` або `post:slug`.
 */
export const textCovers = cache(async (): Promise<Map<string, Cover>> => {
  const [guides, posts] = await Promise.all([getGuides(), getPosts()]);
  const out = new Map<string, Cover>();
  for (const g of guides) { const c = firstPhoto(g.hero, g.sections); if (c) out.set(`guide:${g.slug}`, c); }
  for (const p of posts) { const c = firstPhoto(undefined, p.sections); if (c) out.set(`post:${p.slug}`, c); }
  return out;
});
