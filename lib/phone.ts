/**
 * Телефони з кодом країни. Люди часто пишуть гондураський номер без +504 («8984 5731»),
 * і wa.me / tel: тоді ведуть у нікуди. Тут — один розбір на весь сайт:
 * - `intlDigits` — лише цифри з кодом країни (для wa.me, tel:, порівнянь);
 * - `waLink` / `telLink` — готові посилання;
 * - `splitPhone` / `joinPhone` — для поля `PhoneInput` (код країни + номер);
 * - `normalizePhone` — що зберігати в базі: «+504 8984 5731».
 */

export type Country = { iso: string; name: string; code: string };

/** Гондурас перший — більшість номерів звідти; далі сусіди й країни покупців. */
export const COUNTRIES: Country[] = [
  { iso: 'HN', name: 'Honduras', code: '504' },
  { iso: 'US', name: 'United States / Canada', code: '1' },
  { iso: 'GT', name: 'Guatemala', code: '502' },
  { iso: 'SV', name: 'El Salvador', code: '503' },
  { iso: 'NI', name: 'Nicaragua', code: '505' },
  { iso: 'CR', name: 'Costa Rica', code: '506' },
  { iso: 'PA', name: 'Panama', code: '507' },
  { iso: 'BZ', name: 'Belize', code: '501' },
  { iso: 'MX', name: 'Mexico', code: '52' },
  { iso: 'CO', name: 'Colombia', code: '57' },
  { iso: 'VE', name: 'Venezuela', code: '58' },
  { iso: 'EC', name: 'Ecuador', code: '593' },
  { iso: 'PE', name: 'Peru', code: '51' },
  { iso: 'CL', name: 'Chile', code: '56' },
  { iso: 'AR', name: 'Argentina', code: '54' },
  { iso: 'BR', name: 'Brazil', code: '55' },
  { iso: 'GB', name: 'United Kingdom', code: '44' },
  { iso: 'IE', name: 'Ireland', code: '353' },
  { iso: 'ES', name: 'Spain', code: '34' },
  { iso: 'FR', name: 'France', code: '33' },
  { iso: 'DE', name: 'Germany', code: '49' },
  { iso: 'IT', name: 'Italy', code: '39' },
  { iso: 'NL', name: 'Netherlands', code: '31' },
  { iso: 'BE', name: 'Belgium', code: '32' },
  { iso: 'CH', name: 'Switzerland', code: '41' },
  { iso: 'AT', name: 'Austria', code: '43' },
  { iso: 'SE', name: 'Sweden', code: '46' },
  { iso: 'NO', name: 'Norway', code: '47' },
  { iso: 'DK', name: 'Denmark', code: '45' },
  { iso: 'PL', name: 'Poland', code: '48' },
  { iso: 'UA', name: 'Ukraine', code: '380' },
  { iso: 'RU', name: 'Russia / Kazakhstan', code: '7' },
  { iso: 'IL', name: 'Israel', code: '972' },
  { iso: 'AE', name: 'United Arab Emirates', code: '971' },
  { iso: 'AU', name: 'Australia', code: '61' },
];

export const DEFAULT_CODE = '504';

/** Коди від довших до коротших — щоб «504…» не прочитався як «50…». */
const BY_LENGTH = [...new Set(COUNTRIES.map((c) => c.code))].sort((a, b) => b.length - a.length);

const onlyDigits = (v: unknown) => String(v ?? '').replace(/\D/g, '');

/**
 * Розбір рядка на код країни й номер.
 * «+1 305…», «00 44…» — код з номера; «8984 5731» (8 цифр) — Гондурас; «504 8984 5731» — теж.
 * Невідомий код після «+» — лишаємо як є (код = перші цифри не вгадуємо, номер цілком).
 */
export function splitPhone(raw: unknown, fallback = DEFAULT_CODE): { code: string; number: string } {
  const s = String(raw ?? '').trim();
  if (!s) return { code: fallback, number: '' };
  let d = onlyDigits(s);
  const explicit = s.startsWith('+') || d.startsWith('00');
  if (d.startsWith('00')) d = d.slice(2);
  if (explicit) {
    const code = BY_LENGTH.find((c) => d.startsWith(c));
    if (code) return { code, number: d.slice(code.length) };
    return { code: '', number: d };
  }
  // без «+»: гондураський номер — 8 цифр; 504 + 8 цифр — теж Гондурас
  if (d.length === 8) return { code: DEFAULT_CODE, number: d };
  if (d.length === 11 && d.startsWith('504')) return { code: '504', number: d.slice(3) };
  // довгий номер без «+» — найімовірніше, вже з кодом країни (11+ цифр, як 1 305 555 0100)
  if (d.length >= 11) {
    const code = BY_LENGTH.find((c) => d.startsWith(c));
    if (code) return { code, number: d.slice(code.length) };
  }
  return { code: fallback, number: d };
}

/** Номер з кодом країни, лише цифри: «50489845731». Порожньо — номера немає або він закороткий. */
export function intlDigits(raw: unknown): string {
  const { code, number } = splitPhone(raw);
  const d = code + number;
  return number.length >= 7 && d.length >= 8 ? d : '';
}

/** Гарний запис: «+504 8984 5731». Номер, який не розібрати, лишається як був. */
export function formatPhone(raw: unknown): string {
  const s = String(raw ?? '').trim();
  const { code, number } = splitPhone(s);
  if (number.length < 6) return s;
  const groups = number.length === 8 ? `${number.slice(0, 4)} ${number.slice(4)}`
    : number.length === 10 ? `${number.slice(0, 3)} ${number.slice(3, 6)} ${number.slice(6)}`
    : number;
  return code ? `+${code} ${groups}` : `+${groups}`;
}

/** Що зберігати: «+504 8984 5731»; порожнє — порожнє. */
export function normalizePhone(raw: unknown): string {
  const s = String(raw ?? '').trim();
  if (!onlyDigits(s)) return '';
  return formatPhone(s);
}

/** Склеїти код і номер з поля `PhoneInput`. Без цифр у номері — порожньо. */
export function joinPhone(code: string, number: string): string {
  const n = onlyDigits(number);
  if (!n) return '';
  return code ? formatPhone(`+${code}${n}`) : `+${n}`;
}

/** wa.me з кодом країни; порожньо — номера немає. */
export function waLink(raw: unknown, text?: string): string {
  const d = intlDigits(raw);
  if (!d) return '';
  return `https://wa.me/${d}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
}

/** tel: з кодом країни; порожньо — номера немає. */
export function telLink(raw: unknown): string {
  const d = intlDigits(raw);
  return d ? `tel:+${d}` : '';
}
