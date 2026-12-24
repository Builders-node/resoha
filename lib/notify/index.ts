import { after } from 'next/server';
import type { SupabaseClient } from '@supabase/supabase-js';
import { newListingsSince } from '../db';
import { toListingQuery } from '../filters';
import { SITE_NAME } from '../site';
import { supabaseAnon } from '../supabase/anon';
import { render, type Card } from './templates';

/**
 * Відправка сповіщень із черги notify_outbox (міграція 0050).
 * Пошта — Resend (RESEND_API_KEY, EMAIL_FROM), Telegram — бот (TELEGRAM_BOT_TOKEN), WhatsApp — Cloud API (WHATSAPP_*).
 * Без ключа канал просто мовчить: рядок позначається відправленим з поміткою, щоб не копитись.
 * Секрет — той самий рядок, що в private.promo_config (NOTIFY_SECRET або PROMO_SECRET).
 */
export const notifySecret = () => process.env.NOTIFY_SECRET || process.env.PROMO_SECRET || '';

const EMAIL_FROM = () => process.env.EMAIL_FROM || `${SITE_NAME} <onboarding@resend.dev>`;

export type EmailOpts = {
  /** Свій відправник (маркетингові листи — MARKETING_EMAIL_FROM), інакше EMAIL_FROM */
  from?: string;
  /** Додаткові заголовки, напр. List-Unsubscribe для розсилок */
  headers?: Record<string, string>;
};

export async function sendEmail(to: string, subject: string, html: string, text: string, ics?: string, opts: EmailOpts = {}) {
  const key = process.env.RESEND_API_KEY;
  if (!key) return 'email: RESEND_API_KEY is not set';
  const post = (withIcs: boolean) => fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: opts.from || EMAIL_FROM(), to: [to], subject, html, text,
      ...(opts.headers ? { headers: opts.headers } : {}),
      // календарний файл візиту — вкладенням (Resend приймає base64)
      ...(withIcs && ics ? { attachments: [{ filename: 'visit.ics', content: Buffer.from(ics).toString('base64') }] } : {}),
    }),
  });
  let res = await post(true);
  // вкладення відхилили (4xx) — лист без нього кращий, ніж жодного
  if (!res.ok && ics && res.status >= 400 && res.status < 500 && res.status !== 429) res = await post(false);
  return res.ok ? null : `email ${res.status}: ${(await res.text()).slice(0, 200)}`;
}

/**
 * Лист про візит із календарним файлом: дописуємо адресу офісу й id заявки з visit_lookup (0055),
 * щоб у календарі був правильний UID і місце. Без міграції чи токена — лист іде як був.
 */
async function withVisitDetails(client: SupabaseClient, r: Claimed) {
  const p = r.payload;
  const visit = (r.kind === 'lead_receipt' && p.channel === 'visit') || (r.kind === 'visit_reminder' && p.event === 'rescheduled');
  if (!visit || typeof p.manageToken !== 'string' || !r.email) return p;
  try {
    const { data } = await client.rpc('visit_lookup', { p_token: p.manageToken });
    const v = data as {
      leadId?: string; development?: { office?: string; address?: string; neighborhood?: string; name?: string } | null;
      viewing?: { address?: string; neighborhood?: string } | null;
    } | null;
    if (!v?.leadId) return p;
    const d = v.development;
    // перегляд вторинки (0069) — адреса самого обʼєкта
    const location = d ? d.office || [d.name, d.address, d.neighborhood].filter(Boolean).join(', ')
      : [v.viewing?.address, v.viewing?.neighborhood].filter(Boolean).join(', ');
    return { ...p, leadId: v.leadId, ...(location ? { location } : {}) };
  } catch {
    return p;
  }
}

export async function sendTelegram(chatId: number | string, text: string) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) return 'telegram: TELEGRAM_BOT_TOKEN is not set';
  const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, text: text.slice(0, 4000), disable_web_page_preview: true }),
  });
  return res.ok ? null : `telegram ${res.status}: ${(await res.text()).slice(0, 200)}`;
}

/**
 * WhatsApp Business Cloud API (міграція 0111): WHATSAPP_TOKEN — постійний токен системного користувача,
 * WHATSAPP_PHONE_ID — id номера відправника. Поза 24-годинним вікном Meta пропускає лише схвалені шаблони:
 * якщо задано WHATSAPP_TEMPLATE (категорія Utility, одна змінна {{1}} у тілі), шлемо ним, інакше — звичайним текстом.
 */
export const whatsappReady = () => Boolean(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_ID);

export async function sendWhatsApp(phone: string, text: string) {
  const token = process.env.WHATSAPP_TOKEN;
  const from = process.env.WHATSAPP_PHONE_ID;
  if (!token || !from) return 'whatsapp: WHATSAPP_TOKEN is not set';
  const template = process.env.WHATSAPP_TEMPLATE;
  // у змінній шаблону не можна переносів рядка й довгих пробілів
  const flat = text.replace(/\s*\n+\s*/g, ' · ').replace(/\s{2,}/g, ' ').slice(0, 1000);
  const body = template
    ? { type: 'template', template: { name: template, language: { code: process.env.WHATSAPP_TEMPLATE_LANG || 'en' },
        components: [{ type: 'body', parameters: [{ type: 'text', text: flat }] }] } }
    : { type: 'text', text: { preview_url: true, body: text.slice(0, 4000) } };
  const res = await fetch(`https://graph.facebook.com/${process.env.WHATSAPP_API_VERSION || 'v26.0'}/${from}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ messaging_product: 'whatsapp', recipient_type: 'individual', to: phone, ...body }),
  });
  return res.ok ? null : `whatsapp ${res.status}: ${(await res.text()).slice(0, 200)}`;
}

/** Покупцю в WhatsApp іде короткий текст листа; ріелтору — той самий, що в Telegram */
const WA_ALERTS = new Set(['price_drop', 'saved_search', 'dev_news', 'dev_price_alert']);
const waText = (kind: string, m: { text: string; telegram: string }) =>
  m.telegram || (WA_ALERTS.has(kind) ? `${m.text.split(/\nUnsubscribe:/)[0].trim()}\n\nReply STOP to turn off WhatsApp alerts.` : '');

type Claimed = {
  id: number; kind: string; email: string; name: string;
  telegram_chat_id: number | null; unsub_token: string | null; payload: Record<string, unknown>;
  whatsapp_phone?: string | null;
};

/**
 * Одна партія з черги. Помилка одного каналу не губить інший: якщо хоч один дійшов — рядок
 * закритий; якщо всі впали — функція спробує ще (до 5 разів, див. notify_claim).
 */
export async function processOutbox(client: SupabaseClient = supabaseAnon(), batches = 4) {
  const secret = notifySecret();
  if (!secret) return { sent: 0, failed: 0, skipped: 'NOTIFY_SECRET/PROMO_SECRET is not set' };
  let sent = 0, failed = 0;
  for (let b = 0; b < batches; b++) {
    const { data, error } = await client.rpc('notify_claim', { p_secret: secret, p_limit: 25 });
    if (error) {
      // до міграції 0050 функції немає — тихо виходимо
      if (!/notify_claim/.test(error.message)) console.error('notify_claim failed:', error.message);
      break;
    }
    const rows = (data ?? []) as Claimed[];
    if (!rows.length) break;
    await Promise.all(rows.map(async (r) => {
      const msg = render(r.kind, await withVisitDetails(client, r), r.unsub_token);
      const errors: string[] = [];
      let delivered = false;
      if (msg && r.email && msg.html) {
        const e = await sendEmail(r.email, msg.subject, msg.html, msg.text, msg.ics).catch((x) => `email: ${(x as Error).message}`);
        if (e) errors.push(e); else delivered = true;
      }
      if (msg && r.telegram_chat_id && msg.telegram) {
        const e = await sendTelegram(r.telegram_chat_id, msg.telegram).catch((x) => `telegram: ${(x as Error).message}`);
        if (e) errors.push(e); else delivered = true;
      }
      const wa = msg && r.whatsapp_phone ? waText(r.kind, msg) : '';
      if (wa && r.whatsapp_phone) {
        const e = await sendWhatsApp(r.whatsapp_phone, wa).catch((x) => `whatsapp: ${(x as Error).message}`);
        if (e) errors.push(e); else delivered = true;
      }
      // нема куди слати (вимкнено, немає адреси, немає ключа) — закриваємо, щоб не повторювати
      const retry = !delivered && errors.some((e) => !/is not set/.test(e));
      const { error: doneErr } = await client.rpc('notify_done', {
        p_secret: secret, p_id: r.id, p_error: retry ? errors.join('; ') : null,
      });
      if (doneErr) console.error('notify_done failed:', doneErr.message);
      if (retry) failed++; else sent++;
    }));
    if (rows.length < 25) break;
  }
  return { sent, failed };
}

/** Добірки за збереженими пошуками: раз на добу, лише якщо зʼявились нові обʼєкти. */
export async function runSavedSearchAlerts(client: SupabaseClient = supabaseAnon()) {
  const secret = notifySecret();
  if (!secret) return 0;
  const { data, error } = await client.rpc('alerts_due', { p_secret: secret });
  if (error) {
    if (!/alerts_due/.test(error.message)) console.error('alerts_due failed:', error.message);
    return 0;
  }
  let queued = 0;
  for (const s of (data ?? []) as { id: string; title: string; query: string; since: string }[]) {
    try {
      const { items, count } = await newListingsSince(client, toListingQuery(new URLSearchParams(s.query)), s.since, 5);
      const payload = count > 0 ? {
        title: s.title, query: s.query, count,
        items: items.map((l): Card => ({
          id: l.id, title: l.title, price: l.price, deal: l.deal, type: l.type, neighborhood: l.neighborhood,
          photo: l.photos[0] ?? '', development: l.development?.name ?? '', developmentSlug: l.development?.slug ?? '',
        })),
      } : null;
      const { error: markErr } = await client.rpc('alerts_mark', { p_secret: secret, p_search: s.id, p_payload: payload });
      if (markErr) console.error('alerts_mark failed:', markErr.message);
      else if (payload) queued++;
    } catch (e) {
      console.error('saved search alert failed:', (e as Error).message);
    }
  }
  return queued;
}

/**
 * Відправити чергу одразу після відповіді — щоб ріелтор дізнався про заявку за секунди,
 * а не з наступним проходом cron. Падіння тут ні на що не впливає: рядок лишиться в черзі.
 */
export function kickNotifications() {
  if (!notifySecret()) return;
  try {
    after(async () => {
      try { await processOutbox(supabaseAnon(), 1); } catch (e) { console.error('notify kick failed:', (e as Error).message); }
    });
  } catch {
    // поза запитом after() недоступний — черга дочекається cron
  }
}
