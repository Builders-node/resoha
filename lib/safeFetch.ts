/**
 * Завантаження чужих фідів на сервері: лише публічні http(s)-адреси (без localhost, приватних мереж
 * і метаданих хмари), переадресації перевіряємо так само, розмір і час обмежені.
 */
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

export const FEED_MAX_BYTES = 30 * 1024 * 1024;

/** Внутрішні адреси (localhost, приватні мережі, метадані хмари) не тягнемо */
function privateIp(ip: string): boolean {
  if (isIP(ip) === 6) {
    const v = ip.toLowerCase();
    if (v.startsWith('::ffff:')) return privateIp(v.slice(7));
    return v === '::1' || v === '::' || v.startsWith('fc') || v.startsWith('fd') || v.startsWith('fe80');
  }
  const [a, b] = ip.split('.').map(Number);
  return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31)
    || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
}

export async function safeTarget(raw: string): Promise<URL | null> {
  let url: URL;
  try { url = new URL(raw); } catch { return null; }
  if (!/^https?:$/.test(url.protocol) || url.username || url.password) return null;
  if (url.port && !['80', '443', '8080', '8443'].includes(url.port)) return null;
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (/^localhost$|\.local$|\.internal$/i.test(host)) return null;
  const addrs = isIP(host) ? [{ address: host }] : await lookup(host, { all: true }).catch(() => []);
  if (!addrs.length || addrs.some((a) => privateIp(a.address))) return null;
  return url;
}

/** GET з перевіркою кожної переадресації. null — адреса не публічна або сервер не відповів. */
export async function fetchPublic(raw: string, timeoutMs = 25_000): Promise<Response | null> {
  let target = await safeTarget(raw);
  for (let hop = 0; hop < 4 && target; hop++) {
    const res = await fetch(target, {
      redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(timeoutMs),
      headers: { Accept: 'application/xml, text/xml, */*', 'User-Agent': 'Hogarli feed import' },
    }).catch(() => null);
    if (!res || res.status < 300 || res.status >= 400) return res;
    const next = res.headers.get('location');
    target = next ? await safeTarget(new URL(next, target).toString()) : null;
  }
  return null;
}

/** Тіло відповіді з обмеженням розміру. Кидає помилку, якщо більше за ліміт. */
export async function readCapped(res: Response, max = FEED_MAX_BYTES): Promise<ArrayBuffer> {
  if (Number(res.headers.get('content-length')) > max) throw new Error('The feed is over 30 MB');
  if (!res.body) return new ArrayBuffer(0);
  const reader = res.body.getReader();
  const parts: Uint8Array[] = [];
  let seen = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    seen += value.byteLength;
    if (seen > max) { await reader.cancel(); throw new Error('The feed is over 30 MB'); }
    parts.push(value);
  }
  const out = new Uint8Array(seen);
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.byteLength; }
  return out.buffer;
}

/** Файл фіда може бути не в UTF-8: кодування беремо з XML-декларації */
export function decodeXml(buf: ArrayBuffer) {
  const head = new TextDecoder('latin1').decode(buf.slice(0, 200));
  const enc = head.match(/encoding=["']([\w-]+)["']/i)?.[1] ?? 'utf-8';
  try { return new TextDecoder(enc).decode(buf); } catch { return new TextDecoder().decode(buf); }
}
