/**
 * Звідки людина прийшла вперше («first touch»). proxy.ts кладе це в кукі при першому візиті,
 * а реєстрація (пошта, Google, запрошення) переносить у user_metadata.signup_source —
 * адмінка показує його в People → Account details (міграція 0094).
 * Модуль без node-імпортів: його тягне proxy.
 */

export const FIRST_TOUCH_COOKIE = 'hg_ft';
export const FIRST_TOUCH_MAX_AGE = 60 * 60 * 24 * 180;

export type FirstTouch = {
  /** utm_source / utm_medium / utm_campaign */
  s?: string; m?: string; c?: string;
  /** зовнішній referer: хост + шлях, без query */
  r?: string;
  /** перша сторінка на сайті */
  l?: string;
  /** коли, ISO */
  t?: string;
  /** звідки акаунт: email | google | invite */
  via?: string;
};

const BOT = /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp|telegram|viber|skype|lighthouse|headless|curl|wget|python|axios|node-fetch|vercel/i;
const cut = (v: string | null | undefined, n: number) => (v ?? '').trim().slice(0, n);

/** Значення кукі для першого візиту або null, якщо це не перший прихід людини на сторінку. */
export function captureFirstTouch(req: { method: string; headers: Headers; nextUrl: URL }, hasCookie: boolean): string | null {
  if (hasCookie || req.method !== 'GET') return null;
  const h = req.headers;
  const ua = h.get('user-agent') ?? '';
  if (!ua || BOT.test(ua)) return null;
  // лише відкриття сторінки браузером: не API, не префетч, не RSC-перехід усередині сайту
  if (!(h.get('accept') ?? '').includes('text/html')) return null;
  if (h.get('next-router-prefetch') || h.get('purpose') === 'prefetch' || h.get('rsc')) return null;
  const path = req.nextUrl.pathname;
  if (path.startsWith('/api/') || path.startsWith('/auth/')) return null;

  const q = req.nextUrl.searchParams;
  const ft: FirstTouch = { l: cut(path, 200), t: new Date().toISOString() };
  const s = cut(q.get('utm_source'), 80);
  if (s) { ft.s = s; ft.m = cut(q.get('utm_medium'), 80) || undefined; ft.c = cut(q.get('utm_campaign'), 120) || undefined; }
  // кліки з реклами Google / Facebook без utm
  else if (q.get('gclid')) { ft.s = 'google'; ft.m = 'cpc'; }
  else if (q.get('fbclid')) ft.s = 'facebook';

  const ref = h.get('referer');
  if (ref) {
    try {
      const u = new URL(ref);
      if (u.host !== req.nextUrl.host && !/hogarli|resoha/i.test(u.host)) ft.r = cut(u.host + (u.pathname === '/' ? '' : u.pathname), 200);
    } catch { /* битий referer — пропускаємо */ }
  }
  // Next сам кодує значення кукі (encodeURIComponent), тож віддаємо сирий JSON
  return JSON.stringify(ft);
}

/** Прочитати кукі з заголовка Cookie (або значення кукі напряму). */
export function readFirstTouch(cookieHeader: string | null | undefined, via?: string): FirstTouch | null {
  if (!cookieHeader) return via ? { via } : null;
  const m = new RegExp(`(?:^|;\\s*)${FIRST_TOUCH_COOKIE}=([^;]+)`).exec(cookieHeader);
  if (!m) return via ? { via } : null;
  try {
    let txt = decodeURIComponent(m[1]);
    if (!txt.startsWith('{')) txt = decodeURIComponent(txt);
    const raw = JSON.parse(txt) as Record<string, unknown>;
    const ft: FirstTouch = {};
    for (const k of ['s', 'm', 'c', 'r', 'l', 't'] as const) if (typeof raw[k] === 'string' && raw[k]) ft[k] = cut(raw[k] as string, 200);
    if (via) ft.via = via;
    return ft;
  } catch {
    return via ? { via } : null;
  }
}

const SEARCH: [RegExp, string][] = [[/google\./, 'Google search'], [/bing\./, 'Bing search'], [/yahoo\./, 'Yahoo search'],
  [/duckduckgo/, 'DuckDuckGo'], [/yandex/, 'Yandex'], [/ecosia/, 'Ecosia'], [/brave/, 'Brave search']];
const SOCIAL: [RegExp, string][] = [[/facebook|fb\.|^m\.me|messenger/, 'Facebook'], [/instagram/, 'Instagram'], [/^t\.co$|twitter|x\.com/, 'X (Twitter)'],
  [/linkedin|lnkd/, 'LinkedIn'], [/tiktok/, 'TikTok'], [/youtube|youtu\.be/, 'YouTube'], [/reddit/, 'Reddit'], [/pinterest/, 'Pinterest'],
  [/whatsapp|wa\.me/, 'WhatsApp'], [/t\.me|telegram/, 'Telegram'], [/chatgpt|openai/, 'ChatGPT'], [/perplexity/, 'Perplexity'],
  [/claude\.ai/, 'Claude'], [/gemini\.google/, 'Gemini']];
const PAID = /cpc|ppc|paid|ads?$|display|retarget/i;

const pick = (v: string, list: [RegExp, string][]) => list.find(([re]) => re.test(v.toLowerCase()))?.[1];

/** Людська назва джерела: «Google search», «Facebook ad», «Link from encuentra24.com», «Direct». */
export function sourceLabel(ft: FirstTouch | null): { label: string; kind: 'ad' | 'search' | 'social' | 'link' | 'direct' | 'invite' | 'campaign' } {
  if (!ft) return { label: 'Unknown', kind: 'direct' };
  if (ft.via === 'invite' && !ft.s && !ft.r) return { label: 'Invitation link', kind: 'invite' };
  if (ft.s) {
    const name = pick(ft.s, SEARCH)?.replace(' search', '') ?? pick(ft.s, SOCIAL) ?? ft.s;
    if (ft.m && PAID.test(ft.m)) return { label: `${name} ad`, kind: 'ad' };
    return { label: ft.m ? `${name} · ${ft.m}` : name, kind: 'campaign' };
  }
  if (ft.r) {
    const host = ft.r.split('/')[0].replace(/^www\./, '');
    const search = pick(host, SEARCH);
    if (search) return { label: search, kind: 'search' };
    const social = pick(host, SOCIAL);
    if (social) return { label: social, kind: 'social' };
    return { label: `Link from ${host}`, kind: 'link' };
  }
  return { label: 'Direct', kind: 'direct' };
}
