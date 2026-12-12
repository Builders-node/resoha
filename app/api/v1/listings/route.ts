import {
  API_BATCH_MAX, authenticate, countsOf, errorsOf, logCountsOf, existingListings, publicListing, reply, upsertListings,
} from '@/lib/publicApi';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/**
 * Оголошення ключа (лише ті, що мають externalId). ?page=1&limit=50, ?status=sold, ?published=true, ?agent=<id> (ключ команди), ?development=<id|slug>
 */
export async function GET(req: Request) {
  const ctx = await authenticate(req);
  if (ctx instanceof Response) return ctx;
  const q = new URL(req.url).searchParams;
  const limit = Math.min(200, Math.max(1, Number(q.get('limit')) || 50));
  const page = Math.max(1, Number(q.get('page')) || 1);
  try {
    let all = await existingListings(ctx);
    const status = q.get('status');
    if (status) all = all.filter((e) => e.status === status);
    const pub = q.get('published');
    if (pub === 'true' || pub === 'false') all = all.filter((e) => e.active === (pub === 'true'));
    const agent = q.get('agent');
    if (agent) all = all.filter((e) => e.agentId === agent);
    const dev = q.get('development')?.toLowerCase();
    if (dev) all = all.filter((e) => e.development && (e.development.id === dev || e.development.slug?.toLowerCase() === dev));
    const items = all.slice((page - 1) * limit, page * limit).map(publicListing);
    return reply(ctx, 200, { items, page, limit, total: all.length });
  } catch {
    return reply(ctx, 500, { error: { code: 'server_error', message: 'Could not load listings. Try again.' } });
  }
}

/**
 * Створити або оновити до 100 оголошень за раз: { "listings": [ { "externalId": "…", … } ] }.
 * Відповідь 200, навіть якщо частина рядків з помилкою: результат — для кожного рядка окремо.
 */
export async function POST(req: Request) {
  const ctx = await authenticate(req);
  if (ctx instanceof Response) return ctx;
  const body = await req.json().catch(() => null);
  const list = Array.isArray(body) ? body : body?.listings;
  if (!Array.isArray(list) || !list.length) {
    return reply(ctx, 400, { error: { code: 'bad_request', message: 'Send JSON: { "listings": [ { "externalId": "A-101", … } ] }' } });
  }
  if (list.length > API_BATCH_MAX) {
    return reply(ctx, 413, { error: { code: 'too_many', message: `Up to ${API_BATCH_MAX} listings per request.` } });
  }
  try {
    const results = await upsertListings(ctx, list);
    const counts = countsOf(results);
    return reply(ctx, 200, { results, ...counts }, logCountsOf(results, list), errorsOf(results));
  } catch {
    return reply(ctx, 500, { error: { code: 'server_error', message: 'Could not save the listings. Nothing is lost on your side — send them again.' } });
  }
}
