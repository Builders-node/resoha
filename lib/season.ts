/**
 * Зимові свята на сайті (DESIGN.md, розділ 8, «Святковий герой»): мінімалістично — шапка Санти на знаку,
 * рідкий «сніг» у темному героїні головної й святкові тексти. Дати — за часом Гондурасу:
 * Різдво 1–25 грудня, Новий рік 26 грудня – 7 січня. Решту року — null, сайт як завжди.
 */
export type Season = 'christmas' | 'newyear' | null;

export function seasonFor(now: Date = new Date()): Season {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Tegucigalpa', month: 'numeric', day: 'numeric' })
    .formatToParts(now);
  const month = Number(parts.find((p) => p.type === 'month')?.value);
  const day = Number(parts.find((p) => p.type === 'day')?.value);
  if (month === 12) return day <= 25 ? 'christmas' : 'newyear';
  if (month === 1 && day <= 7) return 'newyear';
  return null;
}

/** Рік, що настає (або щойно настав) — для «Happy New Year 2027». */
export function newYearOf(now: Date = new Date()): number {
  const y = Number(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Tegucigalpa', year: 'numeric' }).format(now));
  const m = Number(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Tegucigalpa', month: 'numeric' }).format(now));
  return m === 12 ? y + 1 : y;
}
