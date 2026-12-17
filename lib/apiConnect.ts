/**
 * «Connect Hogarli» в один клік (міграція 0119): OAuth 2.0 authorization code + PKCE.
 *
 * 1. Застосунок шле людину на /connect?app=…&redirect_uri=…&state=…&code_challenge=…&code_challenge_method=S256
 *    (+ webhook — куди слати заявки, + company — назва компанії в застосунку, лише для показу).
 * 2. Людина входить і тисне «Allow» → /api/connect/authorize записує одноразовий код і повертає її
 *    на redirect_uri?code=…&state=….
 * 3. Сервер застосунку → POST /api/connect/token { code, redirect_uri, code_verifier, app } → ключ API
 *    і секрет підпису заявок. Показуємо їх лише цей один раз.
 *
 * Застосунки й адреси, куди можна повертати людину, — у APPS: чужий сайт не отримає код.
 */
import { createHash, randomBytes } from 'node:crypto';

export interface ConnectApp {
  id: string;
  name: string;
  /** Чи можна повертати людину на цю адресу (і слати туди заявки) */
  allows: (u: URL) => boolean;
}

const extraOrigins = () =>
  (process.env.CONNECT_ALLOWED_ORIGINS ?? '').split(',').map((s) => s.trim().replace(/\/$/, '')).filter(Boolean);

const devHost = (u: URL) => process.env.NODE_ENV !== 'production' && u.protocol === 'http:' && /^(localhost|127\.0\.0\.1)$/.test(u.hostname);

/** Hestio Stay живе на *.hestio.net; свої домени компаній — через CONNECT_ALLOWED_ORIGINS */
const hestio = (u: URL) =>
  devHost(u) || (u.protocol === 'https:' && !u.username && !u.password && !u.port &&
    (/(^|\.)hestio\.net$/i.test(u.hostname) || /(^|\.)hestio\.app$/i.test(u.hostname) || extraOrigins().includes(u.origin)));

export const CONNECT_APPS: Record<string, ConnectApp> = {
  'hestio-stay': { id: 'hestio-stay', name: 'Hestio Stay', allows: hestio },
};

export interface ConnectRequest {
  app: ConnectApp;
  redirectUri: string;
  state: string;
  challenge: string;
  /** куди слати заявки; порожньо — не слати */
  webhook: string;
  /** назва компанії в застосунку — лише для показу людині */
  company: string;
}

const parseUrl = (v: string) => { try { return new URL(v); } catch { return null; } };

/** Перевіряє параметри /connect. Повертає запит або текст помилки (англійською, перекладається t()). */
export function parseConnect(q: Record<string, string | string[] | undefined>): ConnectRequest | { error: string } {
  const one = (k: string) => { const v = q[k]; return (Array.isArray(v) ? v[0] : v ?? '').trim(); };
  const app = CONNECT_APPS[one('app')];
  if (!app) return { error: 'This app is not known to Hogarli.' };
  const redirectUri = one('redirect_uri');
  const r = parseUrl(redirectUri);
  if (!r || redirectUri.length > 1000 || r.hash || !app.allows(r)) return { error: 'The return address of this link is not allowed.' };
  const state = one('state');
  if (!/^[A-Za-z0-9._~-]{8,200}$/.test(state)) return { error: 'This link is incomplete. Start again from {app}.' };
  const challenge = one('code_challenge');
  if (one('code_challenge_method') !== 'S256' || !/^[A-Za-z0-9_-]{43}$/.test(challenge)) {
    return { error: 'This link is incomplete. Start again from {app}.' };
  }
  const webhook = one('webhook');
  if (webhook) {
    const w = parseUrl(webhook);
    // заявки — лише на той самий сайт, куди повертаємо людину
    if (!w || webhook.length > 1000 || w.origin !== r.origin || (w.protocol !== 'https:' && !devHost(w))) {
      return { error: 'The enquiries address of this link is not allowed.' };
    }
  }
  return { app, redirectUri, state, challenge, webhook, company: one('company').slice(0, 80) };
}

/** Адреса повернення з параметрами (code / error) */
export function backTo(redirectUri: string, params: Record<string, string>) {
  const u = new URL(redirectUri);
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
  return u.toString();
}

export const sha256hex = (s: string) => createHash('sha256').update(s).digest('hex');
/** S256 з PKCE: base64url(sha256(verifier)) */
export const pkceChallenge = (verifier: string) => createHash('sha256').update(verifier).digest('base64url');
export const newCode = () => randomBytes(32).toString('base64url');
export const newWebhookSecret = () => randomBytes(24).toString('base64url');
