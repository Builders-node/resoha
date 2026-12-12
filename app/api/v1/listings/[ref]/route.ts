import {
  authenticate, countsOf, errorsOf, logCountsOf, existingListings, publicListing, reply, upsertListings, type ApiCtx,
} from '@/lib/publicApi';

export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ ref: string }> };

const refOf = async ({ params }: Ctx) => decodeURIComponent((await params).ref).trim().slice(0, 120);

async function find(ctx: ApiCtx, ref: string) {
  const [e] = await existingListings(ctx, [ref]);
  return e;
}

const notFound = (ctx: ApiCtx, ref: string) =>
  reply(ctx, 404, { error: { code: 'not_found', message: `No listing with externalId “${ref}” on this account.` } });

/** Одне оголошення за externalId */
export async function GET(req: Request, c: Ctx) {
  const ctx = await authenticate(req);
  if (ctx instanceof Response) return ctx;
  const ref = await refOf(c);
  const e = await find(ctx, ref);
  return e ? reply(ctx, 200, publicListing(e)) : notFound(ctx, ref);
}

/** Створити або оновити одне (PUT і PATCH однакові: поле, якого немає, не змінюється) */
async function upsertOne(req: Request, c: Ctx) {
  const ctx = await authenticate(req);
  if (ctx instanceof Response) return ctx;
  const ref = await refOf(c);
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return reply(ctx, 400, { error: { code: 'bad_request', message: 'Send the listing fields as a JSON object.' } });
  }
  try {
    const [r] = await upsertListings(ctx, [body], ref);
    if (r.action === 'error') {
      return reply(ctx, 422, { error: { code: 'invalid', message: r.error }, result: r }, logCountsOf([r], [body]), errorsOf([r]));
    }
    return reply(ctx, r.action === 'created' ? 201 : 200, r, logCountsOf([r], [body]));
  } catch {
    return reply(ctx, 500, { error: { code: 'server_error', message: 'Could not save the listing. Send it again.' } });
  }
}

export const PUT = upsertOne;
export const PATCH = upsertOne;

/**
 * Зняти з показу (не видаляємо: статистика й заявки лишаються). Повернути — PATCH { "published": true }.
 */
export async function DELETE(req: Request, c: Ctx) {
  const ctx = await authenticate(req);
  if (ctx instanceof Response) return ctx;
  const ref = await refOf(c);
  if (!await find(ctx, ref)) return notFound(ctx, ref);
  try {
    const [r] = await upsertListings(ctx, [{ published: false }], ref);
    return reply(ctx, 200, r, countsOf([r]));
  } catch {
    return reply(ctx, 500, { error: { code: 'server_error', message: 'Could not unpublish the listing. Try again.' } });
  }
}
