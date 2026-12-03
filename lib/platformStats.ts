import { listDevelopers, listDevelopments, queryListings } from './db';

export type PlatformStats = { listings: number; developments: number; developers: number; agents: number; cities: number };

/**
 * Живі цифри Hogarli для сторінок «For developers» і «For press»: скільки зараз опубліковано.
 * Без бази (локально, збій) — null, і сторінка просто не показує блок цифр, а не нулі.
 */
export async function platformStats(): Promise<PlatformStats | null> {
  try {
    const [listings, developments, developers] = await Promise.all([queryListings(), listDevelopments(), listDevelopers()]);
    if (!listings.length) return null;
    return {
      listings: listings.length,
      developments: developments.length,
      developers: developers.length,
      agents: new Set(listings.map((l) => l.agentId)).size,
      cities: new Set(listings.map((l) => l.island).filter(Boolean)).size,
    };
  } catch {
    return null;
  }
}
