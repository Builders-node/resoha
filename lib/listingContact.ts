/**
 * Додатковий контакт оголошення (міграція 0130): кому ще писати саме про цей обʼєкт —
 * керуючий, відділ оренди, власник, сайт обʼєкта. Ріелтор заповнює в розділі Description;
 * на сторінці обʼєкта — блок «Also contact» у картці зв'язку, сайт — кнопкою поруч із WhatsApp.
 */
export type ListingContact = {
  /** хто це: «Property manager», «Rental office» */
  label?: string;
  name?: string;
  phone?: string;
  email?: string;
  website?: string;
};

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

/** Сайт: лише http(s); «villa.com» без схеми доповнюємо до https:// */
export function cleanSite(v: unknown) {
  const s = str(v, 300);
  if (!s) return '';
  if (/^https?:\/\//i.test(s)) return s;
  return /^[a-z]+:/i.test(s) || /\s/.test(s) || !s.includes('.') ? '' : `https://${s}`;
}

/** Те, що прийшло з форми, API чи бази, — лише відомі поля, порожні не зберігаємо. */
export function cleanContact(raw: unknown): ListingContact {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const out: ListingContact = {};
  const label = str(src.label, 60); if (label) out.label = label;
  const name = str(src.name, 120); if (name) out.name = name;
  const phone = str(src.phone, 40); if (/\d{6,}/.test(phone.replace(/\D/g, ''))) out.phone = phone;
  const email = str(src.email, 200); if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) out.email = email;
  const website = cleanSite(src.website); if (website) out.website = website;
  // лише підпис без жодного способу зв'язку — не контакт
  return out.phone || out.email || out.website ? out : {};
}

export const hasContact = (c: ListingContact | null | undefined) => Boolean(c && (c.phone || c.email || c.website));

/** «villa.com» — підпис кнопки сайту */
export const siteLabel = (url: string) => url.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '');
