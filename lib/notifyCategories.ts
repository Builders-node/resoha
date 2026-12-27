/**
 * Види сповіщень і їхні перемикачі (міграція 0132). Один список на все: налаштування в профілі,
 * вимкнення для всього сайту в адмінці, відписка з листа і підвал листа.
 * Зіставлення «вид листа → категорія» в базі — private.notify_category, тримайте їх однаковими.
 */
import type { NotifySettings } from './types';

export type UserCategory = 'leads' | 'listings' | 'reports' | 'alerts' | 'reviews' | 'tips';
export type AdminCategory = 'admin_leads' | 'admin_moderation' | 'admin_reports' | 'admin_verification' | 'admin_signups';
/** Те, що адмін може вимкнути для всіх: усе вище + підтвердження заявок і нагадування покупцям */
export type SiteCategory = UserCategory | AdminCategory | 'receipts';

type Row<C extends string> = { key: C; field: keyof NotifySettings; label: string; hint: string; agentOnly?: boolean };

/** Перемикачі в профілі — для кожного акаунта (agentOnly — лише ріелтору) */
export const USER_CATEGORIES: Row<UserCategory>[] = [
  { key: 'leads', field: 'emailLeads', agentOnly: true, label: 'Enquiries and visit bookings',
    hint: 'The moment a buyer writes or books a visit, a reminder a day before the visit, and a nudge when an enquiry is still waiting.' },
  { key: 'listings', field: 'emailListings', agentOnly: true, label: 'Your listings and account',
    hint: 'A listing is about to expire, passed or failed review, your verification result, and when a promotion ends.' },
  { key: 'reports', field: 'emailReports', agentOnly: true, label: 'Weekly and monthly reports',
    hint: 'Views, contacts and enquiries for your listings every week, and the monthly report for your projects.' },
  { key: 'alerts', field: 'emailAlerts', label: 'Saved searches and price drops',
    hint: 'A daily email when new properties match a saved search, when a saved property gets cheaper, and news from projects you follow.' },
  { key: 'reviews', field: 'emailReviews', label: 'Requests to review an agent',
    hint: 'A short email after you contact an agent, asking how it went.' },
  { key: 'tips', field: 'emailTips', label: 'Tips and guides from Hogarli',
    hint: 'A short series of emails with tips for buying in Honduras or getting started on Hogarli.' },
];

/** Перемикачі лише для адміна: діють і на пошту, і на Telegram */
export const ADMIN_CATEGORIES: Row<AdminCategory>[] = [
  { key: 'admin_leads', field: 'adminLeads', label: 'Copies of every enquiry',
    hint: 'A copy of each enquiry buyers send to any agent on the site.' },
  { key: 'admin_moderation', field: 'adminModeration', label: 'Listings waiting for review',
    hint: 'Each time a listing goes to the moderation queue.' },
  { key: 'admin_reports', field: 'adminReports', label: 'Reports on listings',
    hint: 'When a visitor reports a listing as wrong, sold or a scam.' },
  { key: 'admin_verification', field: 'adminVerification', label: 'Verification requests',
    hint: 'When an agent, agency or developer sends documents to get verified.' },
  { key: 'admin_signups', field: 'adminSignups', label: 'New realtors on Hogarli',
    hint: 'When someone opens a realtor, agency or developer account.' },
];

/** Перемикачі «для всього сайту» в Admin → Settings */
export const SITE_CATEGORIES: { key: SiteCategory; label: string; hint: string }[] = [
  ...USER_CATEGORIES.map(({ key, label, hint }) => ({ key, label, hint })),
  { key: 'receipts', label: 'Enquiry receipts and visit reminders to buyers',
    hint: 'The copy of the enquiry a buyer gets right after sending it, and the reminder a day before a visit.' },
  ...ADMIN_CATEGORIES.map(({ key, label, hint }) => ({ key, label, hint })),
];

export const SITE_KEYS = new Set<string>(SITE_CATEGORIES.map((c) => c.key));

/** Вид листа → що підставити в посилання «Unsubscribe» (null — службовий лист без відписки) */
export function unsubWhat(kind: string, adminCopy = false): string | null {
  if (kind === 'lead_agent' && adminCopy) return 'admin_leads';
  if (['lead_agent', 'lead_remind_agent', 'visit_reminder_agent'].includes(kind)) return 'leads';
  if (['expiring', 'review_result', 'verification_result', 'promo_ending', 'promo_ended'].includes(kind)) return 'listings';
  if (['weekly_report', 'dev_month_report'].includes(kind)) return 'reports';
  if (['price_drop', 'saved_search', 'dev_news', 'dev_price_alert'].includes(kind)) return 'alerts';
  if (kind === 'review_request') return 'reviews';
  if (kind === 'moderation') return 'admin_moderation';
  if (kind === 'report') return 'admin_reports';
  if (kind === 'verification_request') return 'admin_verification';
  if (kind === 'admin_signup') return 'admin_signups';
  return null;
}

/** Що можна передати в /unsubscribe?what=… */
export const UNSUB_KEYS = new Set<string>([...USER_CATEGORIES.map((c) => c.key), ...ADMIN_CATEGORIES.map((c) => c.key)]);
