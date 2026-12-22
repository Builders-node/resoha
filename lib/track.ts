import { createHash } from 'node:crypto';
import { after } from 'next/server';
import { headers } from 'next/headers';
import { supabaseServer } from './supabase/server';
import { serverRpc } from './serverRpc';
import { isAnalyticsHost } from './analyticsHost';

/**
 * Події для аналітики кабінету (міграція 0043). Пише функція track_event у базі:
 * вона ж відкидає повтори того самого відвідувача за 30 хвилин.
 */

export type EventKind = 'view' | 'dev_view' | 'phone' | 'whatsapp' | 'viber' | 'telegram' | 'share' | 'favorite' | 'form_open';
export type Source = 'direct' | 'internal' | 'search' | 'social' | 'messenger' | 'other';

/** Події, які дозволено надсилати з браузера через /api/track. Перегляди теж ідуть звідси (ViewBeacon): ботів без JS не рахуємо. */
export const CLIENT_KINDS: EventKind[] = ['view', 'dev_view', 'phone', 'whatsapp', 'viber', 'telegram', 'share', 'form_open'];

// прев'ю посилань у месенджерах і пошукові боти — не люди
const BOT = /bot|crawl|spider|slurp|preview|facebookexternalhit|meta-external|whatsapp|telegram|viber|skype|lighthouse|headless|phantom|puppeteer|playwright|selenium|curl|wget|python|axios|node-fetch|go-http|okhttp|java\/|libwww|scrapy|httpclient|ahrefs|semrush|dataforseo|bytespider|petalbot|ia_archiver|google-|vercel/i;

/** Прев'ю-деплої й localhost пишуть у ту саму базу — їхні перегляди й пошуки статистику кабінету не засмічують. */
const fromProdHost = (h: Headers) => isAnalyticsHost(h.get('x-forwarded-host') ?? h.get('host'));

const SEARCH = /google|bing|yahoo|duckduckgo|yandex|ecosia|baidu|brave/i;
const SOCIAL = /facebook|fb\.|instagram|t\.co$|twitter|x\.com|linkedin|tiktok|youtube|pinterest|reddit|threads/i;
const MESSENGER = /whatsapp|wa\.me|t\.me|telegram|viber|messenger|signal/i;

function classify(hint: string): Source | null {
  if (MESSENGER.test(hint)) return 'messenger';
  if (SEARCH.test(hint)) return 'search';
  if (SOCIAL.test(hint)) return 'social';
  return null;
}

/** Звідки прийшли: utm_source важливіший за referer, бо месенджери referer не передають. */
export function sourceOf(referer: string | null, host: string | null, utm?: string | null): Source {
  if (utm) return classify(utm) ?? 'other';
  if (!referer) return 'direct';
  let ref: URL;
  try { ref = new URL(referer); } catch { return 'other'; }
  if (host && ref.host === host) return 'internal';
  if (/hogarli|resoha/i.test(ref.host)) return 'internal';
  return classify(ref.host) ?? 'other';
}

export const deviceOf = (ua: string) => (/mobi|android|iphone|ipad|ipod/i.test(ua) ? 'mobile' : 'desktop');

/** Відвідувач = хеш адреси + браузера + дня: унікальних рахуємо, людей не стежимо. */
export function visitorOf(h: Headers): string {
  const ip = h.get('x-forwarded-for')?.split(',')[0]?.trim() || h.get('x-real-ip') || '';
  const day = new Date().toISOString().slice(0, 10);
  return createHash('sha256').update(`${ip}|${h.get('user-agent') ?? ''}|${day}`).digest('hex').slice(0, 32);
}

/** Країна запиту: Vercel ставить x-vercel-ip-country (ISO-код, «HN»). Лише код — без IP і міста. */
export function countryOf(h: Headers): string | null {
  const c = (h.get('x-vercel-ip-country') ?? '').trim().toUpperCase();
  return /^[A-Z]{2}$/.test(c) && c !== 'XX' ? c : null;
}

/** Відомі боти за User-Agent — назва для адмінки. Порядок важливий: перше збігання. */
const BOT_NAMES: [RegExp, string][] = [
  [/googlebot|google-inspectiontool|google-extended|adsbot-google|mediapartners-google|googleother/i, 'Google'],
  [/bingbot|bingpreview|msnbot/i, 'Bing'],
  [/gptbot|chatgpt-user|oai-searchbot/i, 'OpenAI'],
  [/claudebot|claude-web|anthropic/i, 'Anthropic'],
  [/perplexity/i, 'Perplexity'],
  [/bytespider|tiktok/i, 'ByteDance'],
  [/meta-external|facebookexternalhit|facebookbot/i, 'Meta'],
  [/applebot/i, 'Apple'],
  [/amazonbot/i, 'Amazon'],
  [/yandex/i, 'Yandex'],
  [/baiduspider/i, 'Baidu'],
  [/duckduck/i, 'DuckDuckGo'],
  [/petalbot/i, 'Huawei'],
  [/ahrefs/i, 'Ahrefs'],
  [/semrush/i, 'Semrush'],
  [/mj12bot|majestic/i, 'Majestic'],
  [/dotbot|moz\.com/i, 'Moz'],
  [/dataforseo/i, 'DataForSEO'],
  [/ccbot|commoncrawl/i, 'Common Crawl'],
  [/whatsapp|telegram|viber|skype|slack|discord|twitterbot|linkedinbot|pinterest/i, 'Link previews'],
  [/headless|phantom|puppeteer|playwright|selenium/i, 'Headless browser'],
  [/curl|wget|python|axios|node-fetch|go-http|okhttp|java\/|libwww|scrapy|httpclient/i, 'Scripts'],
];

/** Назва бота або '' для схожого на браузер. Без User-Agent — теж бот. */
export function botName(ua: string): string {
  if (!ua) return 'No user agent';
  for (const [re, name] of BOT_NAMES) if (re.test(ua)) return name;
  return BOT.test(ua) ? 'Other bots' : '';
}

/**
 * Рендер сторінки обʼєкта чи ЖК — для обліку ботів (міграція 0118). Людський перегляд потім надішле браузер
 * (ViewBeacon); рендер без нього — бот без JavaScript. Відомих ботів пишемо одразу з назвою.
 */
export async function trackRenderAfterResponse(kind: 'listing' | 'development') {
  const h = await headers();
  if (!fromProdHost(h)) return;
  if (h.get('next-router-prefetch') || h.get('purpose') === 'prefetch') return;
  const ua = h.get('user-agent') ?? '';
  const client = await supabaseServer();
  const row = { p_kind: kind, p_bot: botName(ua), p_visitor: visitorOf(h), p_device: deviceOf(ua), p_country: countryOf(h) };
  after(async () => {
    const { error } = await serverRpc(client, 'track_render', row);
    // до міграції 0118 таблиці немає — сторінка від цього не страждає
    if (error && !/track_render|PGRST202/.test(`${error.code} ${error.message}`)) console.error('track_render failed:', error.message);
  });
}

type Target = { listingId?: string | null; developmentId?: string | null };

/**
 * Записати подію поза критичним шляхом рендера. Клієнт і заголовки беремо ДО after():
 * усередині колбека cookies()/headers() заборонені (див. bumpViewsAfterResponse).
 */
export async function trackAfterResponse(target: Target, kind: EventKind, opts: { utm?: string | null; h?: Headers; referer?: string | null } = {}) {
  const h = opts.h ?? await headers();
  const ua = h.get('user-agent') ?? '';
  if (!ua || BOT.test(ua) || !fromProdHost(h)) return;
  // префетч Next.js — не перегляд
  if (h.get('next-router-prefetch') || h.get('purpose') === 'prefetch') return;

  const client = await supabaseServer();
  const row = {
    p_listing: target.listingId ?? null,
    p_development: target.developmentId ?? null,
    p_kind: kind,
    p_source: kind === 'view' || kind === 'dev_view' ? sourceOf(opts.referer !== undefined ? opts.referer : h.get('referer'), h.get('host'), opts.utm) : 'internal',
    p_device: deviceOf(ua),
    p_visitor: visitorOf(h),
    p_country: countryOf(h),
  };
  after(async () => {
    let { error } = await serverRpc(client, 'track_event', row);
    // база ще без міграції 0115 (немає p_country) — пишемо без країни
    if (error && row.p_country) {
      const { p_country: _c, ...old } = row; void _c;
      ({ error } = await serverRpc(client, 'track_event', old));
    }
    if (!error) return;
    // база ще без міграції 0043 — хоча б старий лічильник переглядів не має зупинитись
    if (kind === 'view' && row.p_listing) await serverRpc(client, 'bump_views', { p_listing: row.p_listing });
    console.error('track_event failed:', error.message);
  });
}

/** Перегляд статті блогу чи гайда (міграція 0125): шле браузер (ContentViewBeacon), ботів відсіюємо тут. */
export async function trackContentViewAfterResponse(kind: 'post' | 'guide', slug: string, h: Headers) {
  const ua = h.get('user-agent') ?? '';
  if (!ua || BOT.test(ua) || !fromProdHost(h)) return;
  const client = await supabaseServer();
  const row = { p_kind: kind, p_slug: slug.slice(0, 120), p_visitor: visitorOf(h) };
  after(async () => {
    const { error } = await serverRpc(client, 'track_content_view', row);
    // до міграції 0125 функції немає — сторінка від цього не страждає
    if (error && !/track_content_view|PGRST202/.test(`${error.code} ${error.message}`)) console.error('track_content_view failed:', error.message);
  });
}

type SearchFacts = {
  deal?: string; type?: string; neighborhoods?: string[]; priceMin?: number; priceMax?: number;
  beds?: number[]; q?: string;
};

/** Пошук покупця (перша сторінка видачі) — для адмінської аналітики попиту (міграція 0045). */
export async function trackSearchAfterResponse(f: SearchFacts, results: number, h: Headers) {
  const ua = h.get('user-agent') ?? '';
  if (!ua || BOT.test(ua) || !fromProdHost(h)) return;
  if (h.get('next-router-prefetch') || h.get('purpose') === 'prefetch') return;
  const areas = (f.neighborhoods ?? []).slice(0, 10).sort();
  const beds = (f.beds ?? []).slice(0, 10).sort();
  const facts = {
    p_deal: f.deal ?? '', p_type: f.type ?? '', p_areas: areas,
    p_price_min: f.priceMin ?? null, p_price_max: f.priceMax ?? null, p_beds: beds,
    p_q: (f.q ?? '').trim().toLowerCase().slice(0, 120),
  };
  const sig = createHash('sha256').update(JSON.stringify(facts)).digest('hex').slice(0, 32);
  const client = await supabaseServer();
  after(async () => {
    const { error } = await serverRpc(client, 'track_search', {
      ...facts, p_results: results, p_device: deviceOf(ua), p_visitor: visitorOf(h), p_sig: sig,
    });
    // до міграції 0045 функції немає — пошук від цього не страждає
    if (error && !/track_search/.test(error.message)) console.error('track_search failed:', error.message);
  });
}
