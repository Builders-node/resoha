import { authenticate, reply } from '@/lib/publicApi';

export const dynamic = 'force-dynamic';

/** Перевірка ключа: чий він і що вміє API */
export async function GET(req: Request) {
  const ctx = await authenticate(req);
  if (ctx instanceof Response) return ctx;
  return reply(ctx, 200, {
    ok: true,
    account: { id: ctx.agentId, name: ctx.agentName },
    scope: ctx.agencyId ? 'team' : 'personal',
    team: ctx.agencyId ? { id: ctx.agencyId, name: ctx.agencyName } : null,
    endpoints: [
      'GET /api/v1/agents',
      'GET /api/v1/developments',
      'GET /api/v1/listings',
      'POST /api/v1/listings',
      'GET /api/v1/listings/{externalId}',
      'PUT /api/v1/listings/{externalId}',
      'PATCH /api/v1/listings/{externalId}',
      'DELETE /api/v1/listings/{externalId}',
    ],
    docs: '/docs/api',
    openapi: '/api/v1/openapi.json',
  });
}
