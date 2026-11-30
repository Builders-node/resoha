/**
 * Google AdSense. ID видавця Hogarli (ca-pub-2976120553943599) вшитий для продакшену; змінні у Vercel:
 *   NEXT_PUBLIC_ADSENSE_CLIENT = ca-pub-…                  (перекриває вшитий ID)
 *   NEXT_PUBLIC_ADSENSE_SLOT   = 1234567890                (ID рекламного блоку «Display», необовʼязково)
 * Без CLIENT реклами немає зовсім. Із CLIENT, але без SLOT — є лише тег підтвердження сайту
 * й ads.txt (так проходять перевірку AdSense), а самі блоки ще не показуються.
 *
 * Реклама живе тільки в статтях блогу й гайдах (components/AdSlot): поруч з оголошеннями,
 * ЖК і платними просуваннями чужі банери виглядали б дешево й відбирали б кліки в агентів.
 * Скрипт підвантажує сам блок, тож на інших сторінках коду Google немає.
 */
// Як у GA: на продакшені Vercel — акаунт Hogarli; змінна перекриває його (наприклад, щоб перевірити локально)
const pub = (process.env.NEXT_PUBLIC_ADSENSE_CLIENT
  || (process.env.VERCEL_ENV === 'production' ? 'ca-pub-2976120553943599' : '')).trim().replace(/^ca-/, '');
const slot = (process.env.NEXT_PUBLIC_ADSENSE_SLOT ?? '').trim();

/** ca-pub-…, або undefined, якщо змінна порожня чи не схожа на ID видавця. */
export const ADSENSE_CLIENT = /^pub-\d{10,20}$/.test(pub) ? `ca-${pub}` : undefined;
export const ADSENSE_SLOT = /^\d{6,20}$/.test(slot) ? slot : undefined;

/** Прев'ю-деплої реклами не показують: домен *.vercel.app в AdSense не схвалений. */
export const adsOn = Boolean(ADSENSE_CLIENT && ADSENSE_SLOT) && process.env.VERCEL_ENV !== 'preview';
