/**
 * Копія заявки на оголошення з фіда — у систему партнера (міграція 0098). Ріелтор вказує адресу вебхука
 * в правці фіда; ми шлемо POST JSON з підписом, як Stripe: заголовок
 *   X-Hogarli-Signature: t=<unix>,v1=<hex HMAC-SHA256(secret, "<t>.<тіло>")>
 * Партнер перевіряє підпис і час (±5 хв). Помилка доставки заявку не ламає — лише пишеться в фід.
 */
import { createHmac } from 'node:crypto';
import { notifySecret } from './notify';
import { safeTarget } from './safeFetch';
import { supabaseAnon } from './supabase/anon';

export interface ForwardedLead {
  listingId: string;
  channel: 'form' | 'whatsapp' | 'visit';
  name: string;
  phone: string;
  email: string;
  message: string;
  visitAt?: string;
}

export function signPayload(secret: string, body: string, t = Math.floor(Date.now() / 1000)) {
  return `t=${t},v1=${createHmac('sha256', secret).update(`${t}.${body}`).digest('hex')}`;
}

/** Не кидає: що б не сталося з партнером, людина вже отримала відповідь «надіслано» */
export async function forwardLead(lead: ForwardedLead): Promise<void> {
  const secret = notifySecret();
  if (!secret) return;
  const client = supabaseAnon();
  const { data: target, error } = await client.rpc('lead_forward_target', { p_secret: secret, p_listing: lead.listingId });
  // до міграції 0098 функції немає — тихо нічого не робимо
  if (error || !target?.url) return;

  let failure = '';
  try {
    if (!await safeTarget(target.url)) throw new Error('The webhook address is not a public https link');
    const body = JSON.stringify({
      type: 'lead.created',
      createdAt: new Date().toISOString(),
      listing: { id: lead.listingId, externalId: target.externalId ?? '', title: target.title ?? '' },
      lead: {
        channel: lead.channel, name: lead.name, phone: lead.phone, email: lead.email,
        message: lead.message, visitAt: lead.visitAt ?? null,
      },
    });
    const res = await fetch(target.url, {
      method: 'POST', redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(8000),
      headers: {
        'Content-Type': 'application/json', 'User-Agent': 'Hogarli lead webhook',
        'X-Hogarli-Signature': signPayload(target.secret, body),
      },
      body,
    });
    if (!res.ok) failure = `The webhook answered ${res.status}`;
  } catch (e) {
    failure = (e as Error).message || 'The webhook did not answer';
  }
  await client.rpc('lead_forward_result', { p_secret: secret, p_source: target.sourceId, p_error: failure });
}
