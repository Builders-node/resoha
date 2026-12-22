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
