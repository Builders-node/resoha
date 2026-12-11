/**
 * Підключені фіди (міграція 0097) від імені користувача: RLS пускає ріелтора до своїх, адміна — до всіх.
 */
import { supabaseServer } from './supabase/server';

export interface ImportSource {
  id: string;
  agentId: string;
  agentName: string;
  name: string;
  url: string;
  format: 'kyero';
  schedule: 'daily' | 'manual';
  unpublishMissing: boolean;
  active: boolean;
  lastRunAt: string | null;
  lastStatus: '' | 'ok' | 'partial' | 'failed' | 'guarded';
  lastCounts: Record<string, number>;
  lastError: string;
  listings: number;
  createdAt: string;
  /** Міграція 0098: копія заявок у систему партнера */
  leadWebhookUrl: string;
  leadWebhookSecret: string;
  leadWebhookLastAt: string | null;
  leadWebhookLastError: string;
}

export interface ImportRun {
  id: string;
  startedAt: string;
  finishedAt: string;
  trigger: 'cron' | 'manual' | 'admin';
  status: 'ok' | 'partial' | 'failed' | 'guarded';
  counts: Record<string, number>;
  errors: { ref: string; error: string }[];
  message: string;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;

/** null — міграції 0097 ще немає */
export async function listImportSources(all: boolean): Promise<ImportSource[] | null> {
  const db = await supabaseServer();
  const { data: auth } = await db.auth.getUser();
  let sel = db.from('import_sources').select('*').order('created_at', { ascending: false }).limit(500);
  if (!all && auth.user) sel = sel.eq('agent_id', auth.user.id);
  const { data, error } = await sel;
  if (error) {
    if (error.code === '42P01' || error.code === 'PGRST205') return null;
    throw error;
  }
  const rows = data ?? [];
  const ids = rows.map((r: Row) => r.id);
  const agents = [...new Set(rows.map((r: Row) => r.agent_id))];
  const [{ data: people }, { data: linked }] = await Promise.all([
    agents.length ? db.from('profiles').select('id, name').in('id', agents) : Promise.resolve({ data: [] as Row[] }),
    ids.length ? db.from('listings').select('import_source_id').in('import_source_id', ids).eq('active', true).limit(20000)
      : Promise.resolve({ data: [] as Row[] }),
  ]);
  const names = new Map((people ?? []).map((p: Row) => [p.id, p.name]));
  const counts = new Map<string, number>();
  for (const l of linked ?? []) counts.set(l.import_source_id, (counts.get(l.import_source_id) ?? 0) + 1);
  return rows.map((r: Row): ImportSource => ({
    id: r.id, agentId: r.agent_id, agentName: names.get(r.agent_id) ?? '', name: r.name, url: r.url, format: r.format,
    schedule: r.schedule, unpublishMissing: r.unpublish_missing, active: r.active, lastRunAt: r.last_run_at,
    lastStatus: r.last_status, lastCounts: r.last_counts ?? {}, lastError: r.last_error ?? '',
    listings: counts.get(r.id) ?? 0, createdAt: r.created_at,
    leadWebhookUrl: r.lead_webhook_url ?? '', leadWebhookSecret: r.lead_webhook_secret ?? '',
    leadWebhookLastAt: r.lead_webhook_last_at ?? null, leadWebhookLastError: r.lead_webhook_last_error ?? '',
  }));
}

/** Фід видно поточному користувачу (свій або він адмін) */
export async function canSeeSource(id: string) {
  const { data } = await (await supabaseServer()).from('import_sources').select('id, agent_id').eq('id', id).maybeSingle();
  return data as { id: string; agent_id: string } | null;
}

export async function createImportSource(input: { agentId: string; name: string; url: string; schedule: string; unpublishMissing: boolean; leadWebhookUrl?: string }) {
  const { data, error } = await (await supabaseServer()).from('import_sources').insert({
    agent_id: input.agentId, name: input.name, url: input.url, schedule: input.schedule, unpublish_missing: input.unpublishMissing,
    ...(input.leadWebhookUrl ? { lead_webhook_url: input.leadWebhookUrl } : {}),
  }).select('id').single();
  if (error) throw error;
  return data.id as string;
}

export async function updateImportSource(id: string, patch: Partial<{ name: string; url: string; schedule: string; unpublishMissing: boolean; active: boolean; leadWebhookUrl: string }>) {
  const row: Row = {};
  if (patch.name !== undefined) row.name = patch.name;
  if (patch.url !== undefined) row.url = patch.url;
  if (patch.schedule !== undefined) row.schedule = patch.schedule;
  if (patch.unpublishMissing !== undefined) row.unpublish_missing = patch.unpublishMissing;
  if (patch.active !== undefined) row.active = patch.active;
  if (patch.leadWebhookUrl !== undefined) row.lead_webhook_url = patch.leadWebhookUrl;
  const { data, error } = await (await supabaseServer()).from('import_sources').update(row).eq('id', id).select('id').maybeSingle();
  if (error) throw error;
  return Boolean(data);
}

export async function deleteImportSource(id: string) {
  const { error, count } = await (await supabaseServer()).from('import_sources').delete({ count: 'exact' }).eq('id', id);
  if (error) throw error;
  return (count ?? 0) > 0;
}

export async function listImportRuns(sourceId: string): Promise<ImportRun[]> {
  const { data, error } = await (await supabaseServer()).from('import_runs').select('*')
    .eq('source_id', sourceId).order('started_at', { ascending: false }).limit(30);
  if (error) throw error;
  return (data ?? []).map((r: Row): ImportRun => ({
    id: r.id, startedAt: r.started_at, finishedAt: r.finished_at, trigger: r.trigger, status: r.status,
    counts: r.counts ?? {}, errors: r.errors ?? [], message: r.message ?? '',
  }));
}

/** Новий секрет вебхука заявок (старий одразу перестає діяти) */
export async function rotateLeadWebhookSecret(id: string) {
  const { data, error } = await (await supabaseServer()).rpc('lead_webhook_rotate', { p_source: id });
  if (error) throw error;
  return data as string;
}

/** Адреса вебхука: порожньо — вимкнено; інакше лише публічний https. undefined — адреса не годиться. */
export async function cleanWebhookUrl(raw: unknown, safe: (u: string) => Promise<URL | null>): Promise<string | undefined> {
  const url = String(raw ?? '').trim().slice(0, 1000);
  if (!url) return '';
  if (!/^https:\/\//i.test(url) || !await safe(url)) return undefined;
  return url;
}
