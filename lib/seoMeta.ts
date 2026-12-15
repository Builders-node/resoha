import type { Metadata } from 'next';
import type { Lang } from './i18n';
import { getLang } from './i18n/server';
import { langAlternates, localePath } from './i18n/paths';
import { SITE_NAME } from './site';
import { ES_META } from './i18n/es/meta';
import { makeT } from './i18n';

/** Межі сніпета: <title> до 65 знаків, meta description до 155 — довше Google обрізає. */
export const TITLE_LIMIT = 65;
export const DESCRIPTION_LIMIT = 155;

/**
 * meta description до 155 знаків: довше Google обрізає посеред слова. Ріжемо по межі
 * речення, якщо воно не надто коротке, інакше по межі слова з «…».
 */
export function metaDescription(text: string, max = DESCRIPTION_LIMIT): string {
  const s = text.replace(/\s+/g, ' ').trim();
  if (s.length <= max) return s;
  const cut = s.slice(0, max);
  const dot = cut.lastIndexOf('. ');
  if (dot >= 100) return cut.slice(0, dot + 1);
  const sp = cut.lastIndexOf(' ', max - 1);
  return `${cut.slice(0, sp > 0 ? sp : max - 1).replace(/[\s,;:—–-]+$/, '')}…`;
}

/** og:locale для кожної мови; es_LA — іспанська Латинської Америки у словнику Open Graph. */
export const OG_LOCALE: Record<Lang, string> = { en: 'en_US', es: 'es_LA' };

/**
 * Метадані публічної сторінки з мовними версіями: canonical на адресу поточної мови,
 * hreflang en / es / x-default і og:locale. path — англійська адреса (можна з ?query).
 */
export async function localized(path: string, meta: Metadata = {}, lang?: Lang): Promise<Metadata> {
  const l = lang ?? await getLang();
  const url = localePath(l, path);
  if (l === 'es' && ES_META[path]) meta = withText(meta, ES_META[path]);
  meta = fitSnippet(meta);
  const og = (meta.openGraph ?? {}) as { title?: string; images?: unknown };
  // своя openGraph у сторінки затирає картку з app/opengraph-image.tsx, тож без images
  // у соцмережах і месенджерах сторінка йшла без картинки — підставляємо картку з назвою сторінки
  // у оголошення своя картка з фото (listings/[id]/opengraph-image.tsx) — її не перебиваємо
  const card = og.images || path.startsWith('/listings/') ? null : shareCard(og.title ?? (typeof meta.title === 'string' ? meta.title : SITE_NAME), path, l);
  return {
    ...meta,
    alternates: { ...meta.alternates, canonical: url, languages: langAlternates(path) },
    openGraph: {
      siteName: SITE_NAME,
      type: 'website',
      ...(meta.openGraph as object | undefined),
      ...(card ? { images: [card] } : {}),
      url,
      locale: OG_LOCALE[l],
      alternateLocale: [OG_LOCALE[l === 'es' ? 'en' : 'es']],
    } as Metadata['openGraph'],
    ...(card ? { twitter: { card: 'summary_large_image', ...(meta.twitter as object | undefined), images: [card.url] } } : {}),
  };
}

/** Розділ сайту над назвою на картці: за першим сегментом адреси. */
const KICKER: Record<string, string> = {
  areas: 'Areas', guides: 'Guides', blog: 'Blog', market: 'Market', faq: 'FAQ', about: 'About',
  'for-agents': 'For agents', 'for-developers': 'For developers', 'for-owners': 'For owners', press: 'For press',
  docs: 'API & integrations', 'land-passport': 'Land passport', 'rental-yield-calculator': 'Free tools', tools: 'Free tools',
  vs: 'Comparison', agents: 'Rankings', developers: 'Developers', developments: 'New builds',
};

/** Картка 1200×630 з назвою сторінки (app/og.png/route.tsx); « | Hogarli» з назви прибираємо — лого вже на картці. */
export function shareCard(title: string, path: string, lang: Lang) {
  const name = title.replace(/\s*\|\s*[^|]+$/, '').trim() || SITE_NAME;
  const seg = path.split(/[/?]/)[1] ?? '';
  const kicker = KICKER[seg] ? makeT(lang)(KICKER[seg]) : '';
  const q = new URLSearchParams({ title: name, ...(kicker ? { kicker } : {}) });
  return { url: `/og.png?${q}`, width: 1200, height: 630, alt: name };
}

/**
 * Підставляє вичитаний title / description у всі місця, де пошуковики й соцмережі його читають:
 * <title>, meta description і og:* (twitter:* Next бере з og). У og title — без « | Hogarli».
 */
function withText(meta: Metadata, o: { title?: string; description?: string }): Metadata {
  const { title, description } = o;
  const short = title?.replace(/\s*\|\s*[^|]+$/, '');
  return {
    ...meta,
    ...(title ? { title } : {}),
    ...(description ? { description } : {}),
    openGraph: { ...(meta.openGraph as object | undefined), ...(short ? { title: short } : {}), ...(description ? { description } : {}) },
  } as Metadata;
}

/**
 * Довгий <title> втрачає « | Hogarli» (назва сайту однаково стоїть у сніпеті поруч з адресою),
 * а description ріжемо до DESCRIPTION_LIMIT. og:* не чіпаємо: соцмережі показують більше.
 */
function fitSnippet(meta: Metadata): Metadata {
  const out = { ...meta };
  const suffix = ` | ${SITE_NAME}`;
  if (typeof out.title === 'string' && out.title.length > TITLE_LIMIT && out.title.endsWith(suffix)) {
    out.title = out.title.slice(0, -suffix.length);
  }
  if (typeof out.description === 'string') out.description = metaDescription(out.description);
  return out;
}

/**
 * Рік у заголовку видачі, як у Papermark («… (2026)»): видно, що текст свіжий.
 * Лише якщо року ще немає і разом із « | Hogarli» заголовок влазить у 65 знаків.
 */
export function titleWithYear(title: string, iso: string): string {
  const year = iso.slice(0, 4);
  return /\b20\d\d\b/.test(title) || title.length + year.length + 3 > 55 ? title : `${title} (${year})`;
}
