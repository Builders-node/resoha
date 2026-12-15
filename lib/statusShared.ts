/** Типы и константы страницы статуса — общие для сервера и клиента (админка), без Supabase. */
export const STATUS_DAYS = 90;

export type Impact = 'minor' | 'major' | 'maintenance';
export type IncidentState = 'investigating' | 'identified' | 'monitoring' | 'resolved' | 'scheduled';
export const IMPACTS: Impact[] = ['minor', 'major', 'maintenance'];
export const INCIDENT_STATES: IncidentState[] = ['investigating', 'identified', 'monitoring', 'resolved', 'scheduled'];
export const IMPACT_LABEL: Record<Impact, string> = { minor: 'Minor', major: 'Major outage', maintenance: 'Maintenance' };
export const STATE_LABEL: Record<IncidentState, string> = {
  investigating: 'Investigating', identified: 'Identified', monitoring: 'Monitoring', resolved: 'Resolved', scheduled: 'Scheduled',
};

export type Incident = {
  id: number; title: string; message: string; impact: Impact; state: IncidentState;
  services: string[]; startedAt: string; resolvedAt: string | null;
};
export type Service = { key: string; name: string; sort: number; active: boolean };
/** День полосы: нет данных — null; иначе доля упавших проверок и медленных */
export type Day = { day: string; total: number; failed: number; slow: number; ms: number } | null;
export type Level = 'ok' | 'slow' | 'down' | 'none';
export type ServiceStatus = Service & { days: Day[]; uptime: number | null; now: Level; ms: number | null };
export type Overall = 'ok' | 'degraded' | 'down' | 'maintenance' | 'none';
export type StatusData = {
  services: ServiceStatus[]; incidents: Incident[]; overall: Overall; checkedAt: string | null; reachable: boolean;
};

export const mapIncident = (r: Record<string, unknown>): Incident => ({
  id: Number(r.id), title: String(r.title ?? ''), message: String(r.message ?? ''),
  impact: (r.impact as Impact) ?? 'minor', state: (r.state as IncidentState) ?? 'investigating',
  services: (r.services as string[]) ?? [], startedAt: String(r.started_at), resolvedAt: (r.resolved_at as string) ?? null,
});

/** Цвет дня: упало больше 5% проверок — красный, хоть одна — жёлтый, медленно — жёлтый. */
export function dayLevel(d: Day): Level {
  if (!d || d.total === 0) return 'none';
  if (d.failed / d.total > 0.05) return 'down';
  if (d.failed > 0 || d.slow / d.total > 0.2) return 'slow';
  return 'ok';
}
