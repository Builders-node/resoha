import { translate, type Lang } from './i18n';

/**
 * Характеристики обʼєкта — таблиця на сторінці, як у LUN. Ріелтор обирає зі списку,
 * тож на сторінці однакові формулювання, а порожнє поле просто не показуємо.
 * Набір полів живе тут: форма, збереження і сторінка беруть його звідси.
 */
export type DetailKey =
  | 'condition' | 'furnished' | 'construction' | 'parking' | 'ac'
  | 'water' | 'power' | 'outdoor' | 'pool' | 'view' | 'pets';

export type ListingDetails = Partial<Record<DetailKey, string>> & {
  /** поверхів у будинку — для «3 of 8» */
  floorsTotal?: number;
  /** «В квартирі є», як у LUN: ключі з IN_UNIT */
  inUnit?: string[];
  /** тип планування з документації забудовника («B», «2-C1») — квартири одного типу йдуть однією карткою в «Layouts» */
  layout?: string;
  /** оренда на кілька місяців (mid-term) — лише для deal = rent; без поля — звичайна довга оренда */
  term?: 'mid';
  /** mid-term: від скількох і до скількох місяців (за замовчуванням 1–3) */
  minMonths?: number;
  maxMonths?: number;
};

/** Mid-term за замовчуванням — від 1 до 3 місяців, як у Hestio Stay */
export const MID_TERM_MIN = 1;
export const MID_TERM_MAX = 3;
export const MID_TERM_LIMIT = 12;

export type DetailField = {
  key: DetailKey;
  label: string;
  options: [string, string][];
  /** лише для оренди */
  rentOnly?: boolean;
  /** іконка в блоці «Details» на сторінці обʼєкта */
  icon: string;
  /** підпис після значення, коли саме значення без нього незрозуміле («Generator · backup power») */
  hint?: string;
};

export const DETAIL_FIELDS: DetailField[] = [
  { key: 'condition', label: 'Condition', icon: 'sparkle', options: [
    ['new', 'New build'], ['renovated', 'Renovated'], ['good', 'Good, move-in ready'],
    ['needs_work', 'Needs work'], ['shell', 'Shell / unfinished'],
  ] },
  { key: 'furnished', label: 'Furniture', icon: 'sofa', options: [
    ['furnished', 'Fully furnished'], ['partly', 'Partly furnished'], ['unfurnished', 'Unfurnished'],
  ] },
  { key: 'construction', label: 'Construction', icon: 'bricks', hint: 'construction', options: [
    ['concrete', 'Concrete block'], ['wood', 'Wood frame'], ['mixed', 'Concrete and wood'], ['steel', 'Steel frame'],
  ] },
  { key: 'parking', label: 'Parking', icon: 'car', options: [
    ['garage', 'Garage'], ['covered', 'Covered parking'], ['open', 'Open parking'], ['street', 'Street parking'], ['none', 'No parking'],
  ] },
  { key: 'ac', label: 'Air conditioning', icon: 'snow', options: [
    ['central', 'Central A/C'], ['split', 'Split units in every room'], ['some', 'Some rooms'], ['none', 'No A/C'],
  ] },
  { key: 'water', label: 'Water', icon: 'drop', hint: 'water', options: [
    ['municipal', 'Municipal supply'], ['well', 'Well'], ['cistern', 'Cistern / rain catchment'],
    ['municipal_cistern', 'Municipal + cistern backup'],
  ] },
  { key: 'power', label: 'Backup power', icon: 'bolt', hint: 'backup power', options: [
    ['generator', 'Generator'], ['solar', 'Solar'], ['battery', 'Battery / inverter'], ['none', 'Grid only'],
  ] },
  { key: 'outdoor', label: 'Outdoor space', icon: 'balcony', options: [
    ['balcony', 'Balcony'], ['terrace', 'Terrace'], ['garden', 'Private garden'], ['rooftop', 'Rooftop deck'], ['none', 'None'],
  ] },
  { key: 'pool', label: 'Pool', icon: 'wave', options: [
    ['private', 'Private pool'], ['shared', 'Shared pool'], ['none', 'No pool'],
  ] },
  { key: 'view', label: 'View', icon: 'eye', hint: 'view', options: [
    ['ocean', 'Ocean view'], ['partial', 'Partial ocean view'], ['garden', 'Garden or pool view'], ['hills', 'Hills or jungle'], ['street', 'Street'],
  ] },
  { key: 'pets', label: 'Pets', rentOnly: true, icon: 'paw', hint: 'pets', options: [
    ['yes', 'Pets allowed'], ['ask', 'On request'], ['no', 'No pets'],
  ] },
];

/**
 * «В квартирі є» — що стоїть у самій квартирі, як у LUN: техніка й зручності.
 * Ріелтор ставить галочки; на сторінці — сітка з іконками, порожнє не показуємо.
 */
export const IN_UNIT: [key: string, label: string, icon: string][] = [
  ['kitchen', 'Kitchen', 'kitchen'],
  ['stove', 'Stove', 'stove'],
  ['oven', 'Oven', 'stove'],
  ['fridge', 'Fridge', 'fridge'],
  ['microwave', 'Microwave', 'microwave'],
  ['dishwasher', 'Dishwasher', 'dishwasher'],
  ['washer', 'Washing machine', 'washer'],
  ['dryer', 'Dryer', 'washer'],
  ['ac', 'Air conditioning', 'snow'],
  ['fans', 'Ceiling fans', 'fan'],
  ['water_heater', 'Water heater', 'heater'],
  ['shower', 'Shower', 'shower'],
  ['bathtub', 'Bathtub', 'bath'],
  ['tv', 'TV', 'tv'],
  ['wifi', 'Wi-Fi', 'wifi'],
  ['safe', 'Safe', 'safe'],
];

/** Те, що прийшло з форми чи з бази, — лише відомі ключі й відомі значення. */
export function cleanDetails(raw: unknown): ListingDetails {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const out: ListingDetails = {};
  for (const f of DETAIL_FIELDS) {
    const v = src[f.key];
    if (typeof v === 'string' && f.options.some(([k]) => k === v)) out[f.key] = v;
  }
  if (Array.isArray(src.inUnit)) {
    const keys = IN_UNIT.map(([k]) => k).filter((k) => (src.inUnit as unknown[]).includes(k));
    if (keys.length) out.inUnit = keys;
  }
  const floors = Math.round(Number(src.floorsTotal));
  if (Number.isFinite(floors) && floors >= 1 && floors <= 200) out.floorsTotal = floors;
  const layout = typeof src.layout === 'string' ? src.layout.trim() : '';
  if (/^[\w .-]{1,16}$/.test(layout)) out.layout = layout;
  if (src.term === 'mid') {
    out.term = 'mid';
    const m = (v: unknown) => {
      const n = Math.round(Number(v));
      return v !== null && v !== '' && Number.isFinite(n) && n >= 1 && n <= MID_TERM_LIMIT ? n : undefined;
    };
    let min = m(src.minMonths) ?? MID_TERM_MIN;
    let max = m(src.maxMonths) ?? Math.max(min, MID_TERM_MAX);
    if (min > max) [min, max] = [max, min];
    out.minMonths = min;
    out.maxMonths = max;
  }
  return out;
}

/** «Mid-term · 1–3 months» — або нічого для звичайної оренди */
export function midTermLine(d: ListingDetails | null | undefined, lang: Lang = 'en') {
  if (d?.term !== 'mid') return '';
  const min = d.minMonths ?? MID_TERM_MIN;
  const max = d.maxMonths ?? MID_TERM_MAX;
  const months = min === max
    ? translate(lang, min === 1 ? '{n} month' : '{n} months', { n: min })
    : translate(lang, '{min}–{max} months', { min, max });
  return `${translate(lang, 'Mid-term')} · ${months}`;
}

export const detailLabel = (f: DetailField, v: string | undefined) =>
  (v && f.options.find(([k]) => k === v)?.[1]) || '';

/** «3 of 8», «3», «8-storey building» — або нічого */
export function floorLine(floor: number | null, floorsTotal?: number, lang: Lang = 'en') {
  if (floor !== null && floorsTotal) return translate(lang, '{floor} of {total}', { floor, total: floorsTotal });
  if (floor !== null) return String(floor);
  if (floorsTotal) return translate(lang, '{n}-storey building', { n: floorsTotal });
  return '';
}

/* ---------- API (міграція 0131): характеристики з PMS — Hestio та інші ---------- */

/** Інші назви полів, які шлють PMS: { furniture: 'furnished' } → furnished */
const API_ALIASES: Record<string, DetailKey> = {
  furniture: 'furnished', furnishing: 'furnished',
  airConditioning: 'ac', air_conditioning: 'ac',
  backupPower: 'power', backup_power: 'power',
  outdoorSpace: 'outdoor', outdoor_space: 'outdoor',
};

const apiNorm = (v: unknown) => String(v ?? '').trim().toLowerCase().replace(/[\s/-]+/g, '_').replace(/[^a-z0-9_]/g, '');

/** Значення поля: ключ («split») або англійський підпис («Split units in every room»), без регістру */
function apiOption(options: [string, string][], v: unknown): string | null {
  const s = apiNorm(v);
  return options.find(([k, label]) => k === s || apiNorm(label) === s)?.[0] ?? null;
}

export type DetailsPatch = Partial<Record<DetailKey, string | null>> & { inUnit?: string[] | null; floorsTotal?: number | null };

/**
 * Характеристики з тіла запиту API: обʼєкт `details` або ті самі поля на верхньому рівні.
 * Повертає латку — лише прислані поля; null прибирає поле. Нічого не прислали — undefined.
 */
export function detailsPatchOf(b: Record<string, unknown>): { patch: DetailsPatch } | { error: string } | undefined {
  const nested = b.details && typeof b.details === 'object' && !Array.isArray(b.details) ? (b.details as Record<string, unknown>) : {};
  const src: Record<string, unknown> = {};
  for (const from of [b, nested]) {
    for (const [k, v] of Object.entries(from)) {
      const key = API_ALIASES[k] ?? k;
      if (DETAIL_FIELDS.some((f) => f.key === key)) src[key] = v;
    }
    for (const k of ['inUnit', 'in_unit', 'appliances']) if (from[k] !== undefined) src.inUnit = from[k];
    for (const k of ['floorsTotal', 'floors_total', 'totalFloors']) if (from[k] !== undefined) src.floorsTotal = from[k];
  }
  if (!Object.keys(src).length) return undefined;

  const patch: DetailsPatch = {};
  for (const f of DETAIL_FIELDS) {
    if (!(f.key in src)) continue;
    const v = src[f.key];
    if (v === null || v === '') { patch[f.key] = null; continue; }
    const key = apiOption(f.options, v);
    if (!key) return { error: `${f.key} must be one of: ${f.options.map(([k]) => k).join(', ')}` };
    patch[f.key] = key;
  }
  if ('inUnit' in src) {
    const v = src.inUnit;
    if (v === null || v === '') patch.inUnit = null;
    else {
      const list = Array.isArray(v) ? v : String(v).split(',');
      const opts = IN_UNIT.map(([k, label]) => [k, label] as [string, string]);
      const keys: string[] = [];
      for (const item of list) {
        if (item === null || String(item).trim() === '') continue;
        const k = apiOption(opts, item);
        if (!k) return { error: `inUnit items must be from: ${IN_UNIT.map(([k]) => k).join(', ')}` };
        if (!keys.includes(k)) keys.push(k);
      }
      // порядок — як на сторінці
      patch.inUnit = keys.length ? IN_UNIT.map(([k]) => k).filter((k) => keys.includes(k)) : null;
    }
  }
  if ('floorsTotal' in src) {
    const v = src.floorsTotal;
    if (v === null || v === '') patch.floorsTotal = null;
    else {
      const n = Number(v);
      if (!Number.isInteger(n) || n < 1 || n > 200) return { error: 'floorsTotal must be a whole number from 1 to 200' };
      patch.floorsTotal = n;
    }
  }
  return { patch };
}

/** Лише ті поля латки, що відрізняються від збереженого (порівняння для «changed») */
export function changedDetails(patch: DetailsPatch, cur: ListingDetails | null | undefined): DetailsPatch {
  const out: DetailsPatch = {};
  const c = (cur ?? {}) as Record<string, unknown>;
  for (const [k, v] of Object.entries(patch) as [keyof DetailsPatch, unknown][]) {
    const now = c[k] ?? null;
    if (JSON.stringify(v ?? null) !== JSON.stringify(Array.isArray(now) && !now.length ? null : now)) (out as Record<string, unknown>)[k] = v;
  }
  return out;
}

/** Характеристики для відповіді API: усі відомі поля, порожні — null */
export function apiDetails(raw: unknown) {
  const d = cleanDetails(raw);
  const out: Record<string, unknown> = {};
  for (const f of DETAIL_FIELDS) out[f.key] = d[f.key] ?? null;
  out.inUnit = d.inUnit ?? [];
  out.floorsTotal = d.floorsTotal ?? null;
  return out;
}
