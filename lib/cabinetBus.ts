import type { Tab } from './agentTabs';

/**
 * Нижня панель кабінету на телефоні живе в сайдбарі, а вкладки — у клієнтському кабінеті.
 * Звʼязуємо їх подіями вікна, щоб не тягнути спільний стан через layout.
 */
export type CabinetState = { tab: Tab; newLeads: number; developer?: boolean };

export const goCabinetTab = (tab: Tab) => window.dispatchEvent(new CustomEvent<Tab>('cabinet:go', { detail: tab }));

/**
 * Перейти на вкладку кабінету й одразу відкрити там компанію чи ЖК — так працюють
 * звʼязки «Компанія › Проект»: панель вкладки забирає id при монтуванні.
 */
export const openInCabinet = (tab: 'developer' | 'developments', id: string) => {
  (window as unknown as { __cabinetOpen?: string }).__cabinetOpen = `${tab}:${id}`;
  goCabinetTab(tab);
  // та сама вкладка вже відкрита — панель не перемонтується, тож кажемо їй напряму
  window.dispatchEvent(new CustomEvent('cabinet:open'));
};

/** Забрати id, який чекає на цю вкладку (один раз) */
export const takeCabinetOpen = (tab: 'developer' | 'developments'): string | null => {
  const w = window as unknown as { __cabinetOpen?: string };
  if (!w.__cabinetOpen?.startsWith(`${tab}:`)) return null;
  const id = w.__cabinetOpen.slice(tab.length + 1);
  w.__cabinetOpen = undefined;
  return id;
};

export const announceCabinet = (s: CabinetState) => {
  (window as unknown as { __cabinet?: CabinetState }).__cabinet = s;
  window.dispatchEvent(new CustomEvent<CabinetState>('cabinet:state', { detail: s }));
};

export const lastCabinet = (): CabinetState | null =>
  typeof window === 'undefined' ? null : (window as unknown as { __cabinet?: CabinetState }).__cabinet ?? null;
