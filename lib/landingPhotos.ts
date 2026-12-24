import { cache } from 'react';
import { unstable_cache } from 'next/cache';
import { listDevelopments } from './db';
import { openListings } from './lpLive';
import { supabaseAnon } from './supabase/anon';

/** Фото для лендингов: только настоящие фото объявлений и ЖК с сайта, со ссылкой на источник. */
export type LpPhoto = { src: string; title: string; place: string; href: string };

function pick<T>(rows: T[], toPhoto: (r: T) => LpPhoto | null, max: number) {
  const seen = new Set<string>();
  const out: LpPhoto[] = [];
  for (const r of rows) {
    const p = toPhoto(r);
    if (!p || seen.has(p.src)) continue;
    seen.add(p.src);
    out.push(p);
    if (out.length >= max) break;
  }
  return out;
}

/** ЖК для фото — в общем кеше на 10 минут, как и снимок объявлений (lib/lpLive.ts). */
const developmentPhotos = unstable_cache(async (): Promise<LpPhoto[]> => {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) return [];
  const developments = await listDevelopments({ client: supabaseAnon() });
  return pick(developments.filter((d) => d.active !== false), (d) => (d.photos?.[0]
    ? { src: d.photos[0], title: d.name, place: [d.neighborhood, d.island].filter(Boolean).join(', '), href: `/developments/${d.slug}` }
    : null), 16);
}, ['lp-development-photos-v1'], { revalidate: 600 });

/**
 * Опубликованные объявления (сначала отмеченные админом) и ЖК с фото. Без базы — пустые списки,
 * и блоки с фото на лендинге просто не показываются.
 */
export const landingPhotos = cache(async (): Promise<{ listings: LpPhoto[]; developments: LpPhoto[] }> => {
  const [listings, developments] = await Promise.all([
    openListings(),
    developmentPhotos().catch(() => []),
  ]);
  return {
    listings: pick(listings, (l) => (l.photos?.[0]
      ? { src: l.photos[0], title: l.title, place: [l.neighborhood, l.island].filter(Boolean).join(', '), href: `/listings/${l.id}` }
      : null), 24),
    developments,
  };
});
