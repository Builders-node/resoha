import type { Tab } from './agentTabs';

/**
 * Нижня панель кабінету на телефоні живе в сайдбарі, а вкладки — у клієнтському кабінеті.
 * Звʼязуємо їх подіями вікна, щоб не тягнути спільний стан через layout.
 */
export type CabinetState = { tab: Tab; newLeads: number; developer?: boolean };

export const goCabinetTab = (tab: Tab) => window.dispatchEvent(new CustomEvent<Tab>('cabinet:go', { detail: tab }));

/**
 * Перейти на вкладку кабінету й одразу відкрити там застройщика чи проект — так працюють
 * звʼязки «Developer › Project › Unit»: панель вкладки забирає запис при монтуванні.
 * id 'new' — новий проект; extra — розділ проекту або застройщик для нового проекту.
 */
export type CabinetOpen = { id: string; extra?: string };
export const openInCabinet = (tab: 'developer' | 'developments', id: string, extra?: string) => {
  (window as unknown as { __cabinetOpen?: { tab: string } & CabinetOpen }).__cabinetOpen = { tab, id, extra };
  goCabinetTab(tab);
  // та сама вкладка вже відкрита — панель не перемонтується, тож кажемо їй напряму
  window.dispatchEvent(new CustomEvent('cabinet:open'));
};

/** Забрати запис, який чекає на цю вкладку (один раз) */
export const takeCabinetOpen = (tab: 'developer' | 'developments'): CabinetOpen | null => {
  const w = window as unknown as { __cabinetOpen?: { tab: string } & CabinetOpen };
  const o = w.__cabinetOpen;
  if (!o || o.tab !== tab) return null;
  w.__cabinetOpen = undefined;
  return { id: o.id, extra: o.extra };
};

export const announceCabinet = (s: CabinetState) => {
  (window as unknown as { __cabinet?: CabinetState }).__cabinet = s;
  window.dispatchEvent(new CustomEvent<CabinetState>('cabinet:state', { detail: s }));
};

export const lastCabinet = (): CabinetState | null =>
  typeof window === 'undefined' ? null : (window as unknown as { __cabinet?: CabinetState }).__cabinet ?? null;
