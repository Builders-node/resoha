import { localePath } from './i18n/paths';
import { SITE_URL } from './site';
import type { Lang } from './i18n';

/**
 * Електронна візитка агента: коротка адреса /c/<id> (коротша адреса — дрібніший і надійніший QR),
 * іспанська — /es/c/<id>. QR, vCard і PDF-візитка живуть у /api/agents/<id>/{qr,vcard,card-pdf}.
 */
export const cardPath = (id: string) => `/c/${id}`;
export const cardUrl = (id: string, lang: Lang = 'en') => `${SITE_URL}${localePath(lang, cardPath(id))}`;

/** Адреса для показу людям — без https:// */
export const cardDisplayUrl = (id: string, lang: Lang = 'en') => cardUrl(id, lang).replace(/^https?:\/\//, '');

/** Імʼя файлу з імені агента: «Ana María López» → «ana-maria-lopez» */
export const fileSlug = (name: string) =>
  name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'agent';
