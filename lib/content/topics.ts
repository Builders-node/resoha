/** Рубрики блогу — окремо від текстів, щоб редактор (/write) не тягнув у браузер усі статті. */
export type Topic = 'buying' | 'new-builds' | 'living' | 'market';

export const TOPICS: { slug: Topic; name: string; blurb: string; icon: 'deed' | 'crane' | 'island' | 'chart' }[] = [
  { slug: 'buying', name: 'Buying', blurb: 'How to buy safely: offers, checks, attorneys and the traps to avoid.', icon: 'deed' },
  { slug: 'new-builds', name: 'New builds', blurb: 'Buying off-plan and in new developments: contracts, payments and handover.', icon: 'crane' },
  { slug: 'living', name: 'Living in Honduras', blurb: 'Renting, moving and owning a home on the islands and in the cities.', icon: 'island' },
  { slug: 'market', name: 'Market', blurb: 'Where to buy and why: cities, areas and how the market works.', icon: 'chart' },
];
