'use client';
import { useState, useSyncExternalStore } from 'react';
import { useT } from './LangProvider';
import Pager from './Pager';
import Select from './Select';

/** Скільки рядків показувати на сторінці таблиці — вибір один на всі таблиці й запамʼятовується в браузері. */
export const PER_OPTIONS = [10, 25, 50, 100] as const;
const KEY = 'hogarli.rowsPerPage';
const EVENT = 'hogarli:rows-per-page';
const DEFAULT = 25;

function read(): number {
  try {
    const n = Number(localStorage.getItem(KEY));
    return (PER_OPTIONS as readonly number[]).includes(n) ? n : DEFAULT;
  } catch { return DEFAULT; }
}
function subscribe(cb: () => void) {
  window.addEventListener('storage', cb);
  window.addEventListener(EVENT, cb);
  return () => { window.removeEventListener('storage', cb); window.removeEventListener(EVENT, cb); };
}

/** Рядків на сторінку: на сервері — 25, у браузері — те, що людина обрала востаннє. */
export function usePerPage(): [number, (n: number) => void] {
  const per = useSyncExternalStore(subscribe, read, () => DEFAULT);
  const set = (n: number) => {
    try { localStorage.setItem(KEY, String(n)); } catch { /* приватний режим — живемо без памʼяті */ }
    window.dispatchEvent(new Event(EVENT));
  };
  return [per, set];
}

/**
 * Пагінація таблиці: рядки поточної сторінки й готовий низ таблиці
 * («1–25 з 230», номери сторінок, «Rows per page»).
 * resetKey — фільтри й пошук: коли вони змінюються, повертаємось на першу сторінку.
 */
export function usePaged<T>(list: T[], resetKey = '') {
  const [per, setPer] = usePerPage();
  const [at, setAt] = useState({ key: resetKey, page: 1 });
  const count = Math.max(1, Math.ceil(list.length / per));
  const page = Math.min(at.key === resetKey ? at.page : 1, count);
  const rows = list.slice((page - 1) * per, page * per);
  const go = (p: number) => { setAt({ key: resetKey, page: p }); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  const pager = (
    <TableFoot total={list.length} page={page} count={count} per={per}
      onGo={go} onPer={(n) => { setPer(n); setAt({ key: resetKey, page: 1 }); }} />
  );
  return { rows, pager, page, per };
}

/** Низ таблиці: скільки показано, сторінки й вибір кількості рядків. Ховається, якщо рядків менше за найменший вибір. */
export function TableFoot({ total, page, count, per, onGo, onPer }: {
  total: number; page: number; count: number; per: number; onGo: (p: number) => void; onPer: (n: number) => void;
}) {
  const t = useT();
  if (total <= PER_OPTIONS[0]) return null;
  return (
    <div className="table-foot">
      <span className="small muted">{t('{a}–{b} of {n}', { a: (page - 1) * per + 1, b: Math.min(page * per, total), n: total })}</span>
      {count > 1 ? <Pager page={page} count={count} onGo={onGo} /> : <span className="table-foot__gap" />}
      <label className="table-foot__per small muted">
        {t('Rows per page')}
        <Select className="input input--sm" value={per} onChange={(e) => onPer(Number(e.target.value))}>
          {PER_OPTIONS.map((n) => <option key={n} value={n}>{n}</option>)}
        </Select>
      </label>
    </div>
  );
}

/**
 * Те саме, що usePaged, але компонентом — для таблиць усередині умовного рендеру, де хук не викличеш.
 * children отримує рядки сторінки й номер першого рядка (для колонки «#»).
 */
export function Paged<T>({ list, resetKey = '', children }: {
  list: T[]; resetKey?: string; children: (rows: T[], offset: number) => React.ReactNode;
}) {
  const { rows, pager, page, per } = usePaged(list, resetKey);
  return <>{children(rows, (page - 1) * per)}{pager}</>;
}
