import { NextResponse } from 'next/server';
import { CONNECT_APPS, newWebhookSecret, pkceChallenge, sha256hex } from '@/lib/apiConnect';
import { notifySecret } from '@/lib/notify';
import { generateKey } from '@/lib/publicApi';
import { supabaseAnon } from '@/lib/supabase/anon';

const NO_STORE = { 'cache-control': 'no-store' };
const fail = (status: number, error: string, description: string) =>
  NextResponse.json({ error, error_description: description }, { status, headers: NO_STORE });

/**
 * Обмін одноразового коду з /connect на ключ API (міграція 0119, OAuth 2.0 + PKCE).
 * Викликає сервер застосунку, не браузер. Тіло — JSON або form: grant_type=authorization_code,
 * code, redirect_uri, code_verifier, client_id (або app).
 * Відповідь: { api_key, webhook_secret, token_type: "api_key", scope: "team" | "personal", account }.
 */
export async function POST(req: Request) {
  const type = req.headers.get('content-type') ?? '';
  let body: Record<string, string> = {};
  if (type.includes('application/json')) {
    const j = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    for (const [k, v] of Object.entries(j)) if (typeof v === 'string') body[k] = v;
  } else {
    body = Object.fromEntries(new URLSearchParams(await req.text().catch(() => '')));
  }
  const appId = body.client_id || body.app || '';
  const app = CONNECT_APPS[appId];
  if (!app) return fail(400, 'invalid_client', 'Unknown app.');
  if ((body.grant_type ?? 'authorization_code') !== 'authorization_code') return fail(400, 'unsupported_grant_type', 'Only authorization_code is supported.');
  const code = body.code ?? '';
  const verifier = body.code_verifier ?? '';
  if (!/^[A-Za-z0-9_-]{20,100}$/.test(code) || !/^[A-Za-z0-9._~-]{43,128}$/.test(verifier)) {
    return fail(400, 'invalid_request', 'code and code_verifier are required.');
  }
  const secret = notifySecret();
  if (!secret) return fail(503, 'temporarily_unavailable', 'Connecting apps is not configured on this server.');

  const key = generateKey();
  const webhookSecret = newWebhookSecret();
  const { data, error } = await supabaseAnon().rpc('api_connect_redeem', {
    p_secret: secret, p_code_hash: sha256hex(code), p_app: app.id, p_redirect: body.redirect_uri ?? '',
    p_challenge: pkceChallenge(verifier), p_name: app.name, p_key_hash: key.hash, p_prefix: key.prefix,
    p_webhook_secret: webhookSecret,
  });
  if (error) {
    if (error.code === '42883' || error.code === 'PGRST202') return fail(503, 'temporarily_unavailable', 'Database migration 0119 is missing.');
    return fail(400, 'invalid_grant', error.message);
  }
  if (!data) return fail(400, 'invalid_grant', 'The code is wrong, expired or was already used. Connect again.');
  const d = data as { team: boolean; agentName: string | null; agentEmail: string; agencyName: string | null; webhook: boolean };
  return NextResponse.json({
    token_type: 'api_key',
    api_key: key.key,
    key_prefix: key.prefix,
    webhook_secret: d.webhook ? webhookSecret : null,
    scope: d.team ? 'team' : 'personal',
    account: { name: d.agentName ?? '', email: d.agentEmail ?? '', agency: d.team ? d.agencyName ?? '' : null },
  }, { headers: NO_STORE });
}
