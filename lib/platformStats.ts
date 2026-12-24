import { listDevelopers, listDevelopments } from './db';
import { openListings } from './lpLive';

export type PlatformStats = {
  listings: number; developments: number; developers: number; cities: number;
  /** Агенції та ріелтори, у яких зараз є хоч одне опубліковане оголошення */
  agencies: number; agents: number;
};

/**
 * Живі цифри Hogarli для сторінок «For developers» і «For press»: скільки зараз опубліковано.
 * Без бази (локально, збій) — null, і сторінка просто не показує блок цифр, а не нулі.
 */
export async function platformStats(): Promise<PlatformStats | null> {
  try {
    const [listings, developments, developers] = await Promise.all([openListings(), listDevelopments(), listDevelopers()]);
    if (!listings.length) return null;
    return {
      listings: listings.length,
      developments: developments.length,
      developers: developers.length,
      cities: new Set(listings.map((l) => l.island).filter(Boolean)).size,
      agencies: new Set(listings.map((l) => l.agencyId).filter(Boolean)).size,
      agents: new Set(listings.map((l) => l.agentId).filter(Boolean)).size,
    };
  } catch {
    return null;
  }
}
