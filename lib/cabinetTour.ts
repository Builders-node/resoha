/**
 * Перші кроки ріелтора в кабінеті: чек-лист «Get started» (components/GettingStarted.tsx)
 * і тур по розділах (components/CabinetTour.tsx). Стан — у localStorage на акаунт:
 * чек-лист можна сховати, тур — пройти чи пропустити; обидва можна повернути.
 */
export const TOUR_EVENT = 'resoha:cabinet-tour';
/** Модалка привітання (Onboarding) закрилась — тур може стартувати сам. */
export const WELCOME_CLOSED = 'resoha:welcome-closed';

const key = (what: 'tour' | 'gs', id: string) => `hogarli:${what === 'tour' ? 'tour-done' : 'gs-hidden'}:${id}`;
const get = (k: string) => { try { return localStorage.getItem(k) === '1'; } catch { return false; } };
const set = (k: string, on: boolean) => {
  try { if (on) localStorage.setItem(k, '1'); else localStorage.removeItem(k); } catch { /* приватний режим */ }
};

export const tourDone = (id: string) => get(key('tour', id));
export const markTourDone = (id: string) => set(key('tour', id), true);
export const startTour = () => window.dispatchEvent(new Event(TOUR_EVENT));

export const checklistHidden = (id: string) => get(key('gs', id));
export const hideChecklist = (id: string, hidden = true) => set(key('gs', id), hidden);
