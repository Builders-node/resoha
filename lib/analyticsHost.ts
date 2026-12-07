/**
 * Де дозволено збирати статистику (GA4, Clarity, власні події кабінету): лише бойовий сайт.
 * Прев'ю-деплої (hogarli-git-*.vercel.app), унікальні адреси продакшен-збірок (*.vercel.app)
 * і localhost статистику не засмічують — навіть якщо збірка продакшенова.
 * NEXT_PUBLIC_ANALYTICS_HOSTS (через кому) додає хости, наприклад localhost для перевірки.
 */
export const ANALYTICS_HOSTS: string[] = [
  'hogarli.com',
  'www.hogarli.com',
  ...(process.env.NEXT_PUBLIC_ANALYTICS_HOSTS ?? '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean),
];

/** Хост із заголовка Host / x-forwarded-host, без порту. */
export function isAnalyticsHost(host: string | null | undefined): boolean {
  if (!host) return false;
  return ANALYTICS_HOSTS.includes(host.split(',')[0].trim().toLowerCase().replace(/:\d+$/, ''));
}

/** Умова для вбудованих скриптів: виконати лише на дозволеному хості. */
export const analyticsHostCheck = `${JSON.stringify(ANALYTICS_HOSTS)}.indexOf(location.hostname)>-1`;
