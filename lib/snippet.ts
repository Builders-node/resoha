import { makeT, type Lang } from './i18n';
import { regionByName, regionOfArea } from './regions';
import { SITE_NAME } from './site';
import { listingMetaDescription, listingMetaTitle } from './listingSnippet';

/**
 * <title> і meta description публічних сторінок (оголошення, агенція, агент, забудовник, ЖК) —
 * в одному місці без серверних імпортів. Їх беруть і generateMetadata сторінок, і превʼю
 * «Як це виглядатиме в Google» у редакторах (`GooglePreview`), тож превʼю завжди збігається з видачею.
 */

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

/** Довгий <title> втрачає « | Hogarli»: назва сайту однаково стоїть у сніпеті над адресою. */
export function fitTitle(title: string): string {
  const suffix = ` | ${SITE_NAME}`;
  return title.length > TITLE_LIMIT && title.endsWith(suffix) ? title.slice(0, -suffix.length) : title;
}

export type Snippet = {
  /** англійська адреса сторінки; /es додає превʼю */
  path: string;
  /** <title> разом з « | Hogarli» — як іде в generateMetadata */
  title: string;
  description: string;
  /** опис зібрано з шаблону, бо свого тексту замало (або він англійський, а сторінка /es) */
  fromTemplate?: boolean;
};

/** Свій текст «про себе» — лише англійською і від 70 знаків, інакше шаблон. */
const own = (text: string | undefined, lang: Lang) => {
  const s = lang === 'en' ? (text ?? '').trim() : '';
  return s.length >= 70 ? s : '';
};

export function agentSnippet(a: { id: string; name: string; agency?: string | null; about?: string | null }, lang: Lang): Snippet {
  const t = makeT(lang);
  const about = own(a.about ?? '', lang);
  return {
    path: `/agents/${a.id}`,
    title: `${a.name} — ${a.agency || t('realtor')} | ${SITE_NAME}`,
    description: metaDescription(about || t('{name}, realtor in Honduras: listings and contact details.', { name: a.name })),
    fromTemplate: !about,
  };
}

export function agencySnippet(a: { id: string; name: string; about?: string | null }, lang: Lang): Snippet {
  const t = makeT(lang);
  const about = own(a.about ?? '', lang);
  return {
    path: `/agency/${a.id}`,
    title: `${a.name} — ${t('real estate agency on Roatán')} | ${SITE_NAME}`,
    description: metaDescription(about || t('{name}, real estate agency in Honduras: listings for sale and rent, the team and contacts.', { name: a.name })),
    fromTemplate: !about,
  };
}

export function developerSnippet(d: { slug: string; name: string; about?: string | null }, lang: Lang): Snippet {
  const t = makeT(lang);
  const about = own(d.about ?? '', lang);
  return {
    path: `/developers/${d.slug}`,
    title: `${d.name} — ${t('developer in Honduras')} | ${SITE_NAME}`,
    description: metaDescription(about
      || t('Developments by {name} in Honduras: projects, available apartments and contacts.', { name: d.name })),
    fromTemplate: !about,
  };
}

/** Головна сторінка ЖК; вкладки (layouts, news…) будує developmentMetadata з цього ж міста. */
export const developmentCity = (d: { island?: string | null; neighborhood: string }) =>
  regionByName(d.island ?? '')?.name ?? regionOfArea(d.neighborhood)?.name ?? d.island ?? '';

export function developmentSnippet(d: { slug: string; name: string; neighborhood: string; island?: string | null; text?: string | null }, lang: Lang): Snippet {
  const t = makeT(lang);
  const city = developmentCity(d);
  // опис ЖК у базі англійський — на /es беремо перекладений шаблон, а не англійський текст
  const text = lang === 'en' ? (d.text ?? '').trim() : '';
  return {
    path: `/developments/${d.slug}`,
    title: `${t('{name} — new development in {area}, {city}', { name: d.name, area: d.neighborhood, city })} | ${SITE_NAME}`,
    description: metaDescription(text || t('{name}: apartments for sale and rent in {area}, {city}.', { name: d.name, area: d.neighborhood, city })),
    fromTemplate: !text,
  };
}

type ListingLike = Parameters<typeof listingMetaTitle>[0] & { id: string; text: string; textEs?: string };

export function listingSnippet(l: ListingLike, lang: Lang): Snippet {
  return {
    path: `/listings/${l.id}`,
    title: `${listingMetaTitle(l, lang)} | ${SITE_NAME}`,
    description: listingMetaDescription(l, lang),
    fromTemplate: !(lang === 'es' ? l.textEs : l.text)?.trim(),
  };
}
