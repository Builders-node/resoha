import { apiMembers, authenticate, reply } from '@/lib/publicApi';

export const dynamic = 'force-dynamic';

/**
 * Хто може бути ріелтором оголошення: для ключа команди — усі активні ріелтори команди
 * (id та email годяться для поля agent), для особистого — лише власник ключа.
 */
export async function GET(req: Request) {
  const ctx = await authenticate(req);
  if (ctx instanceof Response) return ctx;
  try {
    const items = await apiMembers(ctx);
    return reply(ctx, 200, {
      scope: ctx.agencyId ? 'team' : 'personal',
      team: ctx.agencyId ? { id: ctx.agencyId, name: ctx.agencyName } : null,
      items,
    });
  } catch {
    return reply(ctx, 500, { error: { code: 'server_error', message: 'Could not load the team. Try again.' } });
  }
}
