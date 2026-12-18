import { NextResponse } from 'next/server';
import { currentUser } from '@/lib/session';

/**
 * Перевірка конфігурації середовища. Значень не віддає — лише імена змінних
 * і чи вони видимі рантайму, щоб ловити помилки в назвах і в scope на Vercel.
 */
/**
 * ?check=db|auth|storage — живая проверка для страницы статуса (/status, миграция 0114): 200 — работает, 503 — нет.
 * Только «да/нет» и время, без деталей конфигурации.
 */
async function probe(check: string) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '';
  if (!url || !key) return false;
  const signal = AbortSignal.timeout(8000);
  try {
    if (check === 'db') {
      const r = await fetch(`${url}/rest/v1/status_services?select=key&limit=1`, { headers: { apikey: key, Authorization: `Bearer ${key}` }, signal, cache: 'no-store' });
      return r.ok;
    }
    if (check === 'auth') {
      const r = await fetch(`${url}/auth/v1/health`, { headers: { apikey: key }, signal, cache: 'no-store' });
      return r.ok;
    }
    if (check === 'storage') {
      // бакета нет — сервис отвечает 400/404; падение хранилища — 5xx или нет ответа
      const r = await fetch(`${url}/storage/v1/object/public/__status__/ping`, { headers: { apikey: key }, signal, cache: 'no-store' });
      return r.status < 500;
    }
  } catch { return false; }
  return false;
}

export async function GET(req: Request) {
  const check = new URL(req.url).searchParams.get('check');
  if (check) {
    const t0 = Date.now();
    const ok = await probe(check);
    return NextResponse.json({ ok, ms: Date.now() - t0 }, { status: ok ? 200 : 503, headers: { 'Cache-Control': 'no-store' } });
  }
  // Деталі конфігурації — тільки адміну: стороннім достатньо знати, що сервіс живий
  const viewer = await currentUser().catch(() => null);
  if (!viewer?.isAdmin) {
    const configured = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
    return NextResponse.json({ ok: configured });
  }

  // Пряме звернення Next вшиває у бандл на збірці, обчислюване — читає рантайм.
  // Різниця між ними показує, чи змінна зʼявилась уже після складання деплою.
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '';
  const runtimeUrl = process.env['NEXT_PUBLIC_' + 'SUPABASE_URL'] ?? '';
  const runtimeKey = process.env['NEXT_PUBLIC_' + 'SUPABASE_ANON_KEY'] ?? '';

  // імена всіх змінних, що згадують Supabase, — щоб побачити друкарську помилку в назві
  const seen = Object.keys(process.env)
    .filter((k) => /SUPABASE/i.test(k))
    .sort();

  // сповіщення й лічильники мовчки вимикаються без цих змінних — показуємо лише «є / немає»
  const services = Object.fromEntries(
    ['PROMO_SECRET', 'RESEND_API_KEY', 'EMAIL_FROM', 'TELEGRAM_BOT_TOKEN', 'TELEGRAM_WEBHOOK_SECRET',
      'NEXT_PUBLIC_TELEGRAM_BOT', 'CRON_SECRET', 'PAYPAL_CLIENT_ID', 'PAYPAL_CLIENT_SECRET', 'PAYPAL_WEBHOOK_ID', 'STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET']
      .map((k) => [k, process.env[k] ? 'set' : 'missing']),
  );

  return NextResponse.json({
    ok: Boolean(url && key),
    services,
    env: process.env.VERCEL_ENV ?? 'local',
    commit: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? null,
    NEXT_PUBLIC_SUPABASE_URL: url ? new URL(url).host : null,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: key ? `set (${key.length} chars, starts “${key.slice(0, 3)}”)` : null,
    supabaseVarNamesVisible: seen,
    inlinedAtBuild: { url: url.length, key: key.length },
    presentAtRuntime: { url: runtimeUrl.length, key: runtimeKey.length },
    verdict: runtimeUrl && !url
      ? 'variables exist but this deployment was built before they were added — redeploy'
      : !runtimeUrl
        ? 'variables are missing or empty in this environment'
        : 'configured',
  });
}
