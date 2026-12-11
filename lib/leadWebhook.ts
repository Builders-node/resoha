/**
 * Заявка назад у систему, з якої прийшов фід (міграція 0100) або яка створила оголошення через API (0101). Ріелтор, що веде обʼєкти
 * в Stayboard чи своїй CRM, бачить звернення з Hogarli там само, де веде обʼєкт.
 * Доставка — найкраща спроба: заявка в Hogarli вже збережена, помилка тут її не зупиняє.
 */
import { createHmac } from 'node:crypto';
import { notifySecret } from './notify';
import { safeTarget } from './safeFetch';
import { supabaseAnon } from './supabase/anon';

export interface LeadPayload {
  channel: 'form' | 'whatsapp' | 'visit';
  name: string;
  phone: string;
  email: string;
  message: string;
  visitAt?: string | null;
}

/** Підпис як у Stripe: t=<unix>,v1=<hex hmac-sha256 від "t.body"> */
export function signLeadWebhook(body: string, secret: string, t = Math.floor(Date.now() / 1000)) {
  return `t=${t},v1=${createHmac('sha256', secret).update(`${t}.${body}`).digest('hex')}`;
}

export async function sendLeadWebhook(listingId: string, lead: LeadPayload): Promise<void> {
  try {
    const secret = notifySecret();
    if (!secret) return;
    const { data, error } = await supabaseAnon().rpc('lead_webhook_target', { p_secret: secret, p_listing: listingId });
    if (error || !data?.url) return;   // до міграції 0100 функції немає — тихо пропускаємо
    const target = await safeTarget(String(data.url));
    if (!target || target.protocol !== 'https:') return;
    const body = JSON.stringify({
      type: 'lead.created',
      createdAt: new Date().toISOString(),
      listing: { id: data.listingId, externalId: data.externalId },
      // ріелтор оголошення (0101) — щоб CRM команди віддала заявку тому, хто веде обʼєкт
      ...(data.agentId ? { agent: { id: data.agentId, name: data.agentName ?? '' } } : {}),
      lead: { ...lead, visitAt: lead.visitAt ?? null },
    });
    await fetch(target, {
      method: 'POST', redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(5000),
      headers: { 'content-type': 'application/json', 'x-hogarli-signature': signLeadWebhook(body, String(data.secret)) },
      body,
    });
  } catch {
    /* мережа чи чужий сервер — заявка все одно лишається в Hogarli */
  }
}
