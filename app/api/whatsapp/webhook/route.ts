import { NextResponse } from 'next/server';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { notifySecret, sendWhatsApp } from '@/lib/notify';
import { SITE_URL } from '@/lib/site';
import { supabaseAnon } from '@/lib/supabase/anon';

/**
 * Вебхук WhatsApp Business Cloud API (міграція 0109).
 * GET — перевірка Meta при підключенні (hub.verify_token = WHATSAPP_VERIFY_TOKEN).
 * POST — вхідні повідомлення, підписані X-Hub-Signature-256 (HMAC SHA-256 тіла ключем WHATSAPP_APP_SECRET):
 *   «START <токен>» — людина натиснула «Connect WhatsApp» у налаштуваннях і надіслала готовий текст: привʼязуємо номер;
 *   «STOP» / «BAJA» — відʼєднуємо; решта — коротка підказка.
 */
export async function GET(req: Request) {
  const u = new URL(req.url);
  const expected = process.env.WHATSAPP_VERIFY_TOKEN ?? '';
  if (expected && u.searchParams.get('hub.mode') === 'subscribe' && u.searchParams.get('hub.verify_token') === expected) {
    return new Response(u.searchParams.get('hub.challenge') ?? '', { status: 200 });
  }
  return NextResponse.json({ error: 'Not allowed' }, { status: 403 });
}

function signed(raw: string, header: string) {
  const secret = process.env.WHATSAPP_APP_SECRET ?? '';
  if (!secret || !header.startsWith('sha256=')) return false;
  const want = Buffer.from(`sha256=${createHmac('sha256', secret).update(raw).digest('hex')}`);
  const got = Buffer.from(header);
  return got.length === want.length && timingSafeEqual(got, want);
}

type Incoming = { from?: string; type?: string; text?: { body?: string }; button?: { text?: string } };

export async function POST(req: Request) {
  const raw = await req.text();
  if (!signed(raw, req.headers.get('x-hub-signature-256') ?? '')) {
    return NextResponse.json({ error: 'Not allowed' }, { status: 401 });
  }
  let update: { entry?: { changes?: { value?: { messages?: Incoming[] } }[] }[] } = {};
  try { update = JSON.parse(raw); } catch { /* порожнє тіло — нічого робити */ }
  const messages = (update.entry ?? []).flatMap((e) => (e.changes ?? []).flatMap((c) => c.value?.messages ?? []));
  const db = supabaseAnon();
  const secret = notifySecret();

  // відповідаємо 200 завжди: інакше Meta повторюватиме ту саму подію
  for (const m of messages) {
    const phone = (m.from ?? '').replace(/\D/g, '');
    const text = (m.text?.body ?? m.button?.text ?? '').trim();
    if (!phone || !text) continue;
    try {
      const token = text.match(/\b(?:start|inicio|conectar)\s+([a-f0-9]{20,64})\b/i)?.[1];
      if (token) {
        const { data: name, error } = await db.rpc('whatsapp_link', { p_secret: secret, p_token: token, p_phone: phone });
        if (error) console.error('whatsapp_link failed:', error.message);
        await sendWhatsApp(phone, name !== null && name !== undefined && !error
          ? `Connected${name ? `, ${String(name).split(' ')[0]}` : ''}. Hogarli alerts will arrive here: new homes for your saved searches, price drops and, for agents, new enquiries. Reply STOP at any time to turn them off.\n\nConectado. Las alertas de Hogarli llegarán aquí. Responda BAJA para desactivarlas.`
          : `This link has expired. Open ${SITE_URL}/profile → Notifications and press “Connect WhatsApp” again.\n\nEste enlace ya no es válido. Abra ${SITE_URL}/profile → Notificaciones y pulse «Conectar WhatsApp» de nuevo.`);
        continue;
      }
      if (/^(stop|baja|parar|unsubscribe|cancelar)$/i.test(text)) {
        const { error } = await db.rpc('whatsapp_stop', { p_secret: secret, p_phone: phone });
        if (error) console.error('whatsapp_stop failed:', error.message);
        await sendWhatsApp(phone, 'Done: Hogarli will not send alerts to this number any more.\n\nListo: Hogarli ya no enviará alertas a este número.');
        continue;
      }
      await sendWhatsApp(phone, `Hi! This number sends Hogarli alerts. To get them, open ${SITE_URL}/profile → Notifications and press “Connect WhatsApp”. To talk to an agent, use the WhatsApp button on the listing.\n\nHola: este número envía alertas de Hogarli. Para recibirlas, abra ${SITE_URL}/profile → Notificaciones y pulse «Conectar WhatsApp».`);
    } catch (e) {
      console.error('whatsapp webhook failed:', (e as Error).message);
    }
  }
  return NextResponse.json({ ok: true });
}
