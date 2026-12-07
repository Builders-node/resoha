/**
 * Публічна адреса сайту — для посилань, які живуть поза ним: превʼю в месенджерах,
 * sitemap, текст повідомлення у WhatsApp. На Vercel беремо продакшен-домен проєкту,
 * тож навіть превʼю-збірка посилається на бойовий сайт, а не на тимчасовий URL.
 */
export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL
  || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : '')
  || 'http://localhost:3000'
).replace(/\/$/, '');

/** Куди писати з питань даних і умов. Без адреси сторінки відсилають до форми на обʼєкті. */
export const CONTACT_EMAIL = process.env.NEXT_PUBLIC_CONTACT_EMAIL ?? '';
/** Номер WhatsApp команди Hogarli, лише цифри; порожньо — кнопка «напишіть нам» веде на пошту */
export const CONTACT_WHATSAPP = (process.env.NEXT_PUBLIC_CONTACT_WHATSAPP ?? '').replace(/\D/g, '');
/** Хто юридично стоїть за сайтом — підставляється в політику й умови. */
export const OPERATOR = process.env.NEXT_PUBLIC_OPERATOR ?? 'Hogarli Roatán';
export const LEGAL_UPDATED = '30 November 2026';

export const SITE_NAME = 'Hogarli';

/** Сторінки Hogarli в соцмережах: іконки у футерах і sameAs в Organization (schema.org). */
export const SOCIAL_LINKS: { name: string; icon: string; url: string }[] = [
  { name: 'Facebook', icon: 'facebook', url: 'https://www.facebook.com/hogarli' },
  { name: 'LinkedIn', icon: 'linkedin', url: 'https://www.linkedin.com/company/hogarli/' },
];

/**
 * Сторінки-запрошення (агенція, передача забудовника, акаунт від адміна): після входу чи реєстрації
 * людина має повернутись саме сюди, а не в кабінет, інакше запрошення губиться.
 */
export const isInvitePath = (p: string | null | undefined) => !!p && /^\/(invite|claim|developer\/claim)\/[0-9a-f]+/i.test(p);

/** Шлях для редиректу після входу: лише всередині сайту, щоб ?next= не вів на чужий домен. */
export function safePath(v: string | null | undefined, fallback = '/') {
  return v && v.startsWith('/') && !v.startsWith('//') && !v.includes('\\') ? v : fallback;
}
