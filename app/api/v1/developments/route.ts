import { apiDevelopments, authenticate, reply } from '@/lib/publicApi';
import { SITE_URL } from '@/lib/site';

export const dynamic = 'force-dynamic';

/**
 * Проєкти (ЖК), у які ключ може публікувати квартири (0106): особистий ключ — свої проєкти й проєкти
 * команд, де власник ключа веде оголошення; ключ команди — проєкти команди. id, slug або назва годяться
 * для поля development у POST / PUT /api/v1/listings, будинки — для поля building.
 */
export async function GET(req: Request) {
  const ctx = await authenticate(req);
  if (ctx instanceof Response) return ctx;
  try {
    const items = (await apiDevelopments(ctx)).map((d) => ({ ...d, url: `${SITE_URL}/developments/${d.slug}` }));
    return reply(ctx, 200, { items, total: items.length });
  } catch {
    return reply(ctx, 500, { error: { code: 'server_error', message: 'Could not load developments. Try again.' } });
  }
}
