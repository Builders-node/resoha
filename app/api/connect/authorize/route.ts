import { NextResponse } from 'next/server';
import { backTo, newCode, parseConnect, sha256hex } from '@/lib/apiConnect';
import { apiAccess } from '@/lib/apiKeys';
import { currentUser } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { agencyCan } from '@/lib/teamRoles';

/**
 * «Allow» на /connect (міграція 0119): одноразовий код на 10 хвилин і адреса, куди повернути людину.
 * Тіло — параметри посилання (app, redirect_uri, state, code_challenge, code_challenge_method, webhook)
 * і team: true — ключ усієї команди.
 */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const q: Record<string, string> = {};
  for (const k of ['app', 'redirect_uri', 'state', 'code_challenge', 'code_challenge_method', 'webhook', 'company']) {
    q[k] = typeof body[k] === 'string' ? (body[k] as string) : '';
  }
  const c = parseConnect(q);
  if ('error' in c) return NextResponse.json({ error: c.error }, { status: 400 });

  const user = await currentUser();
  if (!user) return NextResponse.json({ error: 'Sign in first' }, { status: 401 });
  if (user.role !== 'agent') return NextResponse.json({ error: 'Only realtor and agency accounts can connect apps' }, { status: 403 });
  const team = body.team === true;
  if (team && !agencyCan(user, 'listings')) {
    return NextResponse.json({ error: 'Only the team owner, a manager or a listing editor can connect the whole team' }, { status: 403 });
  }
  if (!(await apiAccess()).ok) {
    return NextResponse.json({ error: 'The API is included in the Business plan and in developer plans.', code: 'plan_required' }, { status: 402 });
  }

  const code = newCode();
  const { error } = await (await supabaseServer()).rpc('api_connect_grant', {
    p_code_hash: sha256hex(code), p_app: c.app.id, p_agency: team ? user.agencyId : null,
    p_redirect: c.redirectUri, p_webhook: c.webhook, p_challenge: c.challenge,
  });
  if (error) {
    if (error.code === '42883' || error.code === 'PGRST202') {
      return NextResponse.json({ error: 'Connecting apps needs database migration 0119.' }, { status: 501 });
    }
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  return NextResponse.json({ redirect: backTo(c.redirectUri, { code, state: c.state }) });
}
