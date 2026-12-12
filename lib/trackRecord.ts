import { supabaseAnon } from './supabase/anon';
import type { Developer, Development } from './types';

/**
 * Developer Track Record (міграція 0110): чи здає забудовник вчасно.
 * Кожна зміна стадії чи терміну ЖК і дому лягає рядком у delivery_log; тут ми зводимо їх у статус
 * кожного «об'єкта» (дім, а ЖК без домів — сам ЖК) і в підсумок по забудовнику.
 * Обіцянка — перший термін, який ми побачили (з точки відліку 0110 або при створенні);
 * здано — коли стадія вперше стала built / delivered. Здане до початку відстеження не рахуємо ні вчасним, ні пізнім.
 */

export type LogRow = {
  developmentId: string; buildingId: string | null; stage: string; completion: string;
  due: string | null; seeded: boolean; at: string;
};

export type ItemStatus = 'on-time' | 'late' | 'overdue' | 'on-track' | 'no-date' | 'before';

export type TrackItem = {
  developmentId: string; buildingId: string | null; status: ItemStatus;
  /** перша обіцянка й остання, YYYY-MM-DD */
  promised: string | null; latest: string | null;
  /** на скільки місяців термін посунули (0 — не рухали) */
  movedMonths: number;
  /** запізнення: здали пізніше або досі не здали після обіцянки, місяців */
  lateMonths: number;
  finishedAt: string | null;
};

export type TrackSummary = {
  items: number; onTime: number; late: number; overdue: number; onTrack: number; noDate: number; before: number;
  moved: number;
  /** частка вчасних серед тих, де термін уже настав; null — ще нічого перевірити */
  onTimePct: number | null;
};

const READY = new Set(['built', 'delivered']);
/** Тиждень запасу: «Q4 2026» і здача 3 січня — ще вчасно */
const GRACE_MS = 7 * 86_400_000;

const monthsBetween = (a: string, b: string) => {
  const x = new Date(a), y = new Date(b);
  return Math.max(0, (y.getUTCFullYear() - x.getUTCFullYear()) * 12 + y.getUTCMonth() - x.getUTCMonth());
};
const endOfDay = (d: string) => new Date(`${d}T23:59:59Z`).getTime();

/** Статус одного об'єкта за його історією (рядки в порядку часу) */
export function itemStatus(rows: LogRow[], now = Date.now()): TrackItem {
  const first = rows[0];
  const base = { developmentId: first.developmentId, buildingId: first.buildingId };
  const doneIdx = rows.findIndex((r) => READY.has(r.stage));
  if (doneIdx === 0 && first.seeded) {
    return { ...base, status: 'before', promised: null, latest: null, movedMonths: 0, lateMonths: 0, finishedAt: null };
  }
  const open = doneIdx === -1 ? rows : rows.slice(0, doneIdx);
  const dues = open.map((r) => r.due).filter((d): d is string => Boolean(d));
  const promised = dues[0] ?? null;
  const latest = dues[dues.length - 1] ?? null;
  const movedMonths = promised && latest && latest > promised ? monthsBetween(promised, latest) : 0;
  const finishedAt = doneIdx === -1 ? null : rows[doneIdx].at;
  let status: ItemStatus;
  let lateMonths = 0;
  // здали чи будують без жодної обіцянки — ні вчасно, ні пізно: нічого перевіряти
  if (!promised) status = 'no-date';
  else if (finishedAt) {
    const late = new Date(finishedAt).getTime() > endOfDay(promised) + GRACE_MS;
    status = late ? 'late' : 'on-time';
    if (late) lateMonths = Math.max(1, monthsBetween(promised, finishedAt.slice(0, 10)));
  } else if (now > endOfDay(promised) + GRACE_MS) {
    status = 'overdue';
    lateMonths = Math.max(1, monthsBetween(promised, new Date(now).toISOString().slice(0, 10)));
  } else status = 'on-track';
  return { ...base, status, promised, latest, movedMonths, lateMonths, finishedAt };
}

/** Об'єкти ЖК: доми, якщо в історії є доми, інакше сам ЖК */
export function trackItems(log: LogRow[], now = Date.now()): TrackItem[] {
  const byDev = new Map<string, LogRow[]>();
  log.forEach((r) => byDev.set(r.developmentId, [...(byDev.get(r.developmentId) ?? []), r]));
  const out: TrackItem[] = [];
  for (const rows of byDev.values()) {
    const withBuildings = rows.some((r) => r.buildingId);
    const groups = new Map<string, LogRow[]>();
    rows.filter((r) => Boolean(r.buildingId) === withBuildings)
      .forEach((r) => { const k = r.buildingId ?? r.developmentId; groups.set(k, [...(groups.get(k) ?? []), r]); });
    for (const g of groups.values()) out.push(itemStatus(g.sort((a, b) => a.at.localeCompare(b.at)), now));
  }
  return out;
}

export function summarize(items: TrackItem[]): TrackSummary {
  const n = (s: ItemStatus) => items.filter((i) => i.status === s).length;
  const onTime = n('on-time'), late = n('late'), overdue = n('overdue');
  const due = onTime + late + overdue;
  return {
    items: items.length, onTime, late, overdue, onTrack: n('on-track'), noDate: n('no-date'), before: n('before'),
    moved: items.filter((i) => i.movedMonths > 0).length,
    onTimePct: due ? Math.round((onTime / due) * 100) : null,
  };
}

/** Уся історія (лише опублікованих ЖК — RLS). Без міграції чи бази — порожньо. */
export async function deliveryLog(developmentIds?: string[]): Promise<LogRow[]> {
  try {
    let q = supabaseAnon().from('delivery_log')
      .select('development_id, building_id, stage, completion, due, seeded, at').order('at').limit(20000);
    if (developmentIds) q = q.in('development_id', developmentIds.length ? developmentIds : ['00000000-0000-0000-0000-000000000000']);
    const { data } = await q;
    return (data ?? []).map((r) => ({
      developmentId: r.development_id, buildingId: r.building_id, stage: r.stage, completion: r.completion ?? '',
      due: r.due, seeded: r.seeded, at: r.at,
    }));
  } catch {
    return [];
  }
}

/** Початок відстеження — найраніша точка відліку в журналі */
export const trackingSince = (log: LogRow[]) => log.reduce<string | null>((m, r) => (!m || r.at < m ? r.at : m), null);

export type TrackRow = { developer: Developer; summary: TrackSummary; projects: number };

/** Таблиця сторінки /developers/track-record: забудовники, у кого є що відстежувати */
export function trackTable(developers: Developer[], developments: Development[], log: LogRow[], now = Date.now()): TrackRow[] {
  const devOf = new Map(developments.map((d) => [d.id, d.developerId]));
  const items = trackItems(log, now);
  return developers.map((developer) => {
    const own = items.filter((i) => devOf.get(i.developmentId) === developer.id);
    return { developer, summary: summarize(own), projects: developments.filter((d) => d.developerId === developer.id).length };
  }).filter((r) => r.summary.items > 0)
    // перевірені терміни вище; далі — хто більше будує
    .sort((a, b) => (b.summary.onTimePct ?? -1) - (a.summary.onTimePct ?? -1)
      || (b.summary.onTime + b.summary.late + b.summary.overdue) - (a.summary.onTime + a.summary.late + a.summary.overdue)
      || b.summary.items - a.summary.items || a.developer.name.localeCompare(b.developer.name));
}
