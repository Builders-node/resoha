import { IMPACTS, INCIDENT_STATES, type Impact, type IncidentState } from './statusShared';

/** Проверка формы инцидента из админки; строка — текст ошибки. */
export function cleanIncident(b: Record<string, unknown>) {
  const title = String(b.title ?? '').trim().slice(0, 160);
  if (title.length < 3) return 'Add a short title';
  const impact = String(b.impact) as Impact;
  const state = String(b.state) as IncidentState;
  if (!IMPACTS.includes(impact) || !INCIDENT_STATES.includes(state)) return 'Pick the impact and the state';
  const started = new Date(String(b.startedAt ?? ''));
  if (Number.isNaN(started.getTime())) return 'Pick when it started';
  let resolved: Date | null = b.resolvedAt ? new Date(String(b.resolvedAt)) : null;
  if (resolved && Number.isNaN(resolved.getTime())) resolved = null;
  // решённый без времени окончания — заканчиваем сейчас; открытый — без времени окончания
  if (state === 'resolved' && !resolved) resolved = new Date();
  if (state !== 'resolved') resolved = null;
  if (resolved && resolved < started) return 'It can’t end before it started';
  return {
    title, impact, state,
    message: String(b.message ?? '').trim().slice(0, 4000),
    services: Array.isArray(b.services) ? (b.services as unknown[]).map(String).slice(0, 20) : [],
    started_at: started.toISOString(),
    resolved_at: resolved ? resolved.toISOString() : null,
  };
}
