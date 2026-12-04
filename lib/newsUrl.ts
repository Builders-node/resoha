import { slugify } from './units';

/**
 * Адреса окремої новини ЖК: /developments/<slug>/news/<назва>-<uuid>.
 * Назва — для людей і пошуковиків, сторінку знаходимо за uuid у кінці,
 * тож після правки заголовка старе посилання теж працює (і перенаправляє на нове).
 */
export const newsPath = (devSlug: string, n: { id: string; title: string }) => {
  const s = slugify(n.title).slice(0, 80).replace(/-+$/, '');
  return `/developments/${devSlug}/news/${s ? `${s}-` : ''}${n.id}`;
};

/** uuid з кінця адреси новини; null — адреса не наша */
export const newsIdFrom = (param: string) =>
  /([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i.exec(decodeURIComponent(param))?.[1]?.toLowerCase() ?? null;
