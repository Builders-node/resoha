import { NextResponse, after } from 'next/server';
import { createLead, listLeads } from '@/lib/db';
import { forwardLead } from '@/lib/leadForward';
import { captchaOk, clip, looksAutomated, withinLimit } from '@/lib/guard';
import { kickNotifications } from '@/lib/notify';
import { currentUser } from '@/lib/session';

/**
 * Один список для двох ролей: RLS віддає ріелтору його заявки (власнику — по всій агенції),
 * а покупцеві — ті, що він надіслав сам.
 */
export async function GET() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: 'Sign-in required' }, { status: 401 });
  return NextResponse.json({ items: await listLeads() });
}

/**
 * Два канали: форма на сторінці обʼєкта та перехід у WhatsApp. Другий — основний
 * для цього ринку; розмова йде в месенджері, а тут лишається відмітка, щоб ріелтор
 * і платформа бачили, за якими обʼєктами звертаються.
 */
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  if (!body.listingId) return NextResponse.json({ error: 'Listing not found' }, { status: 404 });

  // Ботові відповідаємо так само, як людині: відмова лише підказала б, що підправити
  if (looksAutomated(body)) return NextResponse.json({ ok: true }, { status: 201 });

  if (!(await withinLimit(req, 'lead', 8, 3600))) {
    return NextResponse.json(
      { error: 'Too many enquiries from this connection. Please try again in an hour.' }, { status: 429 },
    );
  }

  const user = await currentUser();
  const channel = body.channel === 'whatsapp' ? 'whatsapp' : 'form';
  // віджет ЖК на сайті забудовника (/embed/developments/<slug>): позначаємо джерело й сайт, де стоїть віджет
  const widget = body.source === 'widget';
  const site = widget ? clip(body.site, 120).replace(/^https?:\/\//, '').replace(/\/.*$/, '') : '';
  // капча лише для форми на нашому сайті: відмітка WhatsApp і віджет на чужому сайті її не мають
  if (channel === 'form' && !widget && !(await captchaOk(body.captcha, req))) {
    return NextResponse.json({ error: 'Please confirm you are not a robot and send again.' }, { status: 400 });
  }

  const name = channel === 'whatsapp' ? (user?.name || 'WhatsApp visitor') : clip(body.name, 120);
  const phone = channel === 'whatsapp' ? (user?.phone ?? '') : clip(body.phone, 40);
  if (channel === 'form' && (!name || !phone)) {
    return NextResponse.json({ error: 'Name and phone are required' }, { status: 400 });
  }

  try {
    const ok = await createLead({
      listingId: String(body.listingId),
      name,
      phone: clip(phone, 40),
      email: clip(body.email, 200) || user?.email || '',
      message: channel === 'whatsapp' ? 'Opened WhatsApp from the listing page.'
        : [clip(body.message, 1900), site && `Sent from the widget on ${site}`].filter(Boolean).join('\n\n'),
      userId: user?.id ?? null,   // залогінений бачитиме звернення у своєму кабінеті
      channel,
      source: widget ? 'widget' : undefined,
    });
    if (!ok) return NextResponse.json({ error: 'Listing not found' }, { status: 404 });
    // оголошення з фіда партнера — копія заявки в його систему (міграція 0098), після відповіді людині
    after(() => forwardLead({
      listingId: String(body.listingId), channel, name, phone: clip(phone, 40),
      email: clip(body.email, 200) || user?.email || '', message: clip(body.message, 1900),
    }));
    // ріелтор дізнається про заявку одразу, а не з наступним проходом черги
    if (channel === 'form') kickNotifications();
  } catch (e) {
    // межі з тригера leads_guard приходять готовим текстом
    const message = (e as { message?: string }).message ?? '';
    if (/too many/i.test(message)) return NextResponse.json({ error: message }, { status: 429 });
    return NextResponse.json({ error: 'Could not send the enquiry' }, { status: 400 });
  }

  return NextResponse.json({ ok: true }, { status: 201 });
}
