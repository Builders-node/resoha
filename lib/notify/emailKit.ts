import { SITE_NAME, SITE_URL, SOCIAL_LINKS } from '../site';

/**
 * Стиль листів Hogarli (DESIGN.md, розділ 1 і §10 «Листи»). Пошта не знає CSS-змінних і класів,
 * тому токени з :root переписані тут вручну, а розмітка — таблицями й inline-стилями (Gmail, Outlook).
 * Без тіней: сіра підкладка --panel, біла картка радіус 24, тонкі лінії --line.
 * Той самий вигляд мають шаблони Supabase Auth у supabase/templates/ — змінюючи тут, міняємо й там.
 */
export const C = {
  orange: '#ff4800', ink: '#0f0f10', ink2: '#6b6b68', ink3: '#9a9a96',
  line: '#e8e8e5', lineStrong: '#d5d5d1', panel: '#f4f4f2', chip: '#ebebe8', bg: '#ffffff',
  warn: '#b45309', warnBg: '#fff4e5', wa: '#25d366',
} as const;

export const FONT = `Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif`;

export const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (ch) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]!));

/** Абзац основного тексту 15/1.5 */
export const P = `margin:0 0 12px;font-size:15px;line-height:1.5;color:${C.ink}`;
/** Дрібний сірий текст 13 */
export const SMALL = `margin:0 0 8px;font-size:13px;line-height:1.5;color:${C.ink2}`;
/** Таблиця «підпис — значення» */
export const TABLE = 'border-collapse:collapse;width:100%;font-size:15px;line-height:1.4;margin:0 0 20px';

type Btn = 'orange' | 'primary' | 'ghost' | 'wa';
const BTN: Record<Btn, string> = {
  orange: `background:${C.orange};color:#ffffff;border:1.5px solid ${C.orange}`,
  primary: `background:${C.ink};color:#ffffff;border:1.5px solid ${C.ink}`,
  ghost: `background:#ffffff;color:${C.ink};border:1.5px solid ${C.lineStrong}`,
  wa: `background:${C.wa};color:#ffffff;border:1.5px solid ${C.wa}`,
};

/**
 * Кнопка. Головна дія листа — `orange` (одна на лист, як «одна оранжева на блок»), решта — `primary`
 * (чорна) або `ghost` (біла з рамкою). WhatsApp — `wa`, щоб її впізнавали.
 */
export const button = (href: string, label: string, kind: Btn = 'primary') =>
  `<a href="${esc(href)}" style="display:inline-block;${BTN[kind]};text-decoration:none;font-family:${FONT};`
  + `font-weight:600;font-size:15px;line-height:20px;padding:12px 22px;border-radius:12px;mso-padding-alt:0">${esc(label)}</a>`;

/** Рядки «підпис — значення» через тонку лінію, як .log-dl */
export const rows = (pairs: [string, unknown][]) => pairs.filter(([, v]) => v !== undefined && v !== null && String(v) !== '')
  .map(([k, v]) => `<tr><td style="color:${C.ink2};font-size:13px;padding:10px 16px 10px 0;border-bottom:1px solid ${C.line};vertical-align:top;white-space:nowrap">${esc(k)}</td>`
    + `<td style="padding:10px 0;border-bottom:1px solid ${C.line};color:${C.ink}">${esc(v)}</td></tr>`)
  .join('');

/** Сіра плашка всередині картки (радіус 16): блок із цифрами, картка ЖК у звіті */
export const panel = (inner: string, margin = '16px 0') =>
  `<div style="background:${C.panel};border-radius:16px;padding:16px 18px;margin:${margin}">${inner}</div>`;

export type LayoutOpts = {
  /** Заголовок листа 24/600 над текстом */
  title?: string;
  /** Прихований рядок-превʼю у списку листів */
  preheader?: string;
  lang?: 'en' | 'es';
};

/**
 * Каркас: логотип, біла картка на сірому, підвал із соцмережами.
 * Ширина 560, на телефоні картка на всю ширину (відступи 16).
 */
export function layout(body: string, footer: string, opts: LayoutOpts = {}) {
  const es = opts.lang === 'es';
  const social = SOCIAL_LINKS.map((s) => `<a href="${esc(s.url)}" style="color:${C.ink2};text-decoration:underline">${esc(s.name)}</a>`).join(' &nbsp;·&nbsp; ');
  return `<!doctype html><html lang="${es ? 'es' : 'en'}"><head><meta charset="utf-8">`
    + `<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light">`
    + `<meta name="supported-color-schemes" content="light"><title>${esc(opts.title ?? SITE_NAME)}</title></head>`
    + `<body style="margin:0;padding:0;background:${C.panel};font-family:${FONT};color:${C.ink};-webkit-font-smoothing:antialiased">`
    + (opts.preheader ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">${esc(opts.preheader)}</div>` : '')
    + `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.panel}"><tr><td align="center" style="padding:32px 16px">`
    + `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px">`
    + `<tr><td style="padding:0 8px 20px"><a href="${SITE_URL}" style="text-decoration:none">`
    + `<img src="${SITE_URL}/brand/email-logo.png" alt="${esc(SITE_NAME)}" width="132" height="37" style="display:block;border:0;height:37px;width:132px"></a></td></tr>`
    + `<tr><td style="background:${C.bg};border-radius:24px;padding:32px 28px;font-size:15px;line-height:1.5;color:${C.ink}">`
    + (opts.title ? `<h1 style="margin:0 0 16px;font-size:24px;line-height:1.25;font-weight:600;letter-spacing:-.02em;color:${C.ink}">${esc(opts.title)}</h1>` : '')
    + body
    + `</td></tr>`
    + `<tr><td style="padding:20px 8px 0;font-size:12px;line-height:1.6;color:${C.ink3}">`
    + `<div style="margin:0 0 8px">${footer}</div>`
    + `<div style="margin:0 0 4px">${social}</div>`
    + `<div>${esc(SITE_NAME)} · ${es ? 'Inmuebles en Honduras' : 'Property in Honduras'} · <a href="${SITE_URL}" style="color:${C.ink3};text-decoration:underline">${esc(SITE_URL.replace(/^https?:\/\//, ''))}</a></div>`
    + `</td></tr></table></td></tr></table></body></html>`;
}
