import { supabaseAnon } from '@/lib/supabase/anon';

/**
 * Страница статуса /status (миграция 0114): проверки делает база (pg_cron + pg_net, раз в 5 минут),
 * здесь — только чтение сводок и подсчёт, что показать. Инциденты пишет админ (Admin → Status).
 */

import { STATUS_DAYS, mapIncident, type Day, type Level, type Overall, type ServiceStatus, type StatusData } from './statusShared';

export * from './statusShared';

function utcDays(n: number, now = new Date()) {
  const out: string[] = [];
  const base = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  for (let i = n - 1; i >= 0; i--) out.push(new Date(base - i * 86400000).toISOString().slice(0, 10));
  return out;
}

export async function loadStatus(): Promise<StatusData> {
  const empty: StatusData = { services: [], incidents: [], overall: 'none', checkedAt: null, reachable: false };
  let client;
  try { client = supabaseAnon(); } catch { return empty; }
  const since = new Date(Date.now() - STATUS_DAYS * 86400000).toISOString();
  const [svc, daily, now, inc] = await Promise.all([
    client.from('status_services').select('key,name,sort,active').eq('active', true).order('sort'),
    client.rpc('status_daily', { p_days: STATUS_DAYS }),
    client.rpc('status_now'),
    client.from('status_incidents').select('*')
      .or(`started_at.gte.${since},resolved_at.is.null`).order('started_at', { ascending: false }).limit(200),
  ]);
  if (svc.error) return empty;

  const days = utcDays(STATUS_DAYS);
  const byKey = new Map<string, Map<string, NonNullable<Day>>>();
  for (const r of (daily.data ?? []) as Record<string, unknown>[]) {
    const k = String(r.service);
    if (!byKey.has(k)) byKey.set(k, new Map());
    byKey.get(k)!.set(String(r.day).slice(0, 10), {
      day: String(r.day).slice(0, 10), total: Number(r.total) || 0, failed: Number(r.failed) || 0,
      slow: Number(r.slow) || 0, ms: Number(r.avg_ms) || 0,
    });
  }
  const latest = new Map(((now.data ?? []) as Record<string, unknown>[]).map((r) => [String(r.service), r]));
  let checkedAt: string | null = null;

  const services: ServiceStatus[] = ((svc.data ?? []) as Record<string, unknown>[]).map((s) => {
    const key = String(s.key);
    const m = byKey.get(key);
    const list = days.map((d) => m?.get(d) ?? null);
    const total = list.reduce((a, d) => a + (d?.total ?? 0), 0);
    const failed = list.reduce((a, d) => a + (d?.failed ?? 0), 0);
    const l = latest.get(key);
    if (l && (!checkedAt || String(l.checked_at) > checkedAt)) checkedAt = String(l.checked_at);
    const level: Level = !l ? 'none'
      : !l.ok || Number(l.fails) >= 2 ? 'down'
        : Number(l.fails) === 1 || Number(l.ms) > 4000 ? 'slow' : 'ok';
    return {
      key, name: String(s.name), sort: Number(s.sort) || 0, active: true,
      days: list, uptime: total ? (total - failed) / total : null, now: level, ms: l ? Number(l.ms) || null : null,
    };
  });

  const incidents = ((inc.data ?? []) as Record<string, unknown>[]).map(mapIncident);
  const open = incidents.filter((i) => i.state !== 'resolved' && i.state !== 'scheduled');
  const maint = incidents.some((i) => i.state === 'scheduled' && new Date(i.startedAt) <= new Date() && !i.resolvedAt);
  const overall: Overall =
    services.some((s) => s.now === 'down') || open.some((i) => i.impact === 'major') ? 'down'
      : services.some((s) => s.now === 'slow') || open.some((i) => i.impact === 'minor') ? 'degraded'
        : maint || open.some((i) => i.impact === 'maintenance') ? 'maintenance'
          : services.some((s) => s.now === 'ok') ? 'ok' : 'none';
  return { services, incidents, overall, checkedAt, reachable: true };
}
