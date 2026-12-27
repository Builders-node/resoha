import { NextResponse } from 'next/server';
import { getNotifySettings, getSiteSettings, updateNotifySettings, type NotifyPatch } from '@/lib/db';
import { currentUser } from '@/lib/session';
import { whatsappReady } from '@/lib/notify';

/** Свої налаштування сповіщень: листи вкл/викл і привʼязка Telegram (лише ріелторам). */
export async function GET() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: 'Sign-in required' }, { status: 401 });
  const settings = await getNotifySettings(user.id);
  const bot = process.env.NEXT_PUBLIC_TELEGRAM_BOT ?? '';
  const wa = (process.env.WHATSAPP_NUMBER ?? '').replace(/\D/g, '');
  return NextResponse.json({
    settings: settings && {
      emailLeads: settings.emailLeads, emailAlerts: settings.emailAlerts, telegramLinked: settings.telegramLinked,
      emailListings: settings.emailListings, emailReports: settings.emailReports, emailReviews: settings.emailReviews,
      emailTips: settings.emailTips,
      // адмінські перемикачі бачить лише адмін
      ...(user.isAdmin ? {
        adminLeads: settings.adminLeads, adminModeration: settings.adminModeration, adminReports: settings.adminReports,
        adminVerification: settings.adminVerification, adminSignups: settings.adminSignups,
      } : {}),
      // посилання на бота — лише ріелтору й лише коли бот налаштований
      telegramLink: (user.role === 'agent' || user.isAdmin) && bot ? `https://t.me/${bot.replace(/^@/, '')}?start=${settings.telegramToken}` : '',
      // WhatsApp (0111) — усім: людина сама пише нашому номеру готовий текст, це й є згода
      whatsappLinked: settings.whatsappLinked,
      whatsappLink: wa && whatsappReady() && settings.whatsappToken
        ? `https://wa.me/${wa}?text=${encodeURIComponent(`START ${settings.whatsappToken}`)}` : '',
    },
    email: user.email,
    admin: Boolean(user.isAdmin),
    // що адмін вимкнув для всього сайту — у профілі покажемо «Turned off for everyone»
    siteOff: (await getSiteSettings()).notifyOff,
  });
}

export async function PATCH(req: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: 'Sign-in required' }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  try {
    const patch: NotifyPatch = { unlinkTelegram: body.unlinkTelegram === true, unlinkWhatsapp: body.unlinkWhatsapp === true };
    const keys = ['emailLeads', 'emailAlerts', 'emailListings', 'emailReports', 'emailReviews', 'emailTips',
      ...(user.isAdmin ? ['adminLeads', 'adminModeration', 'adminReports', 'adminVerification', 'adminSignups'] : [])] as const;
    for (const k of keys) if (typeof body[k] === 'boolean') (patch as Record<string, boolean>)[k] = body[k];
    await updateNotifySettings(user.id, patch);
  } catch {
    return NextResponse.json({ error: 'Could not save' }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
}
