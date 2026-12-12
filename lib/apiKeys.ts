/**
 * Ключі відкритого API в кабінеті (міграція 0100) — від імені користувача: RLS пускає ріелтора
 * до своїх, адміна — до всіх. Сам ключ ніде не зберігається: його бачать один раз при створенні.
 */
import { API_KEYS_MAX, generateKey } from './publicApi';
import { supabaseServer } from './supabase/server';

export interface ApiKey {
  id: string;
  agentId: string;
  agentName: string;
  name: string;
  prefix: string;
  createdAt: string;
  lastUsedAt: string | null;
  revokedAt: string | null;
  listings: number;
  /** ключ команди (0101): усі оголошення команди; null — особистий */
  agencyId: string | null;
  agencyName: string;
  /** куди Hogarli шле заявки по оголошеннях цього ключа; секрет не показуємо — лише чи заданий */
  webhookUrl: string;
  webhookSecretSet: boolean;
}

export interface KeyInput { name?: string; webhookUrl?: string; webhookSecret?: string }

/** https-адреса до 1000 знаків або порожньо; інакше — текст помилки */
export function badWebhookUrl(v: string) {
  if (!v) return '';
  if (v.length > 1000) return 'The link is too long';
  try {
    const u = new URL(v);
    if (u.protocol !== 'https:') return 'The link has to start with https://';
  } catch { return 'This is not a link'; }
  return '';
}

export interface ApiRequestRow {
  id: string;
  at: string;
  method: string;
  path: string;
  status: number;
  /** created / updated / unchanged / errors — числа; sent і changed — поле → скільки оголошень */
  counts: Record<string, number | Record<string, number>>;
  errors: { ref: string; error: string }[];
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;

const missing = (code?: string) => code === '42P01' || code === 'PGRST205' || code === '42703';

const COLS = 'id, agent_id, name, prefix, created_at, last_used_at, revoked_at';
const COLS_0101 = `${COLS}, agency_id, webhook_url, webhook_secret_set`;

/**
 * Ключі, які бачить людина: свої й ключі команди, якщо вона веде оголошення команди (teamId); адмін з all — усі.
 * null — міграції 0100 ще немає.
 */
export async function listApiKeys(userId: string, all: boolean, teamId: string | null = null): Promise<ApiKey[] | null> {
  const db = await supabaseServer();
  const query = (cols: string, team: boolean) => {
    let sel = db.from('api_keys').select(cols).order('created_at', { ascending: false }).limit(500);
    if (!all) sel = team && teamId ? sel.or(`agent_id.eq.${userId},agency_id.eq.${teamId}`) : sel.eq('agent_id', userId);
    return sel;
  };
  let { data, error } = await query(COLS_0101, true);
  if (error && error.code === '42703') ({ data, error } = await query(COLS, false));   // до 0101
  if (error) {
    if (missing(error.code)) return null;
    throw error;
  }
  const rows = (data ?? []) as unknown as Row[];
  const ids = rows.map((r: Row) => r.id);
  const agents = [...new Set(rows.map((r: Row) => r.agent_id))];
  const teams = [...new Set(rows.map((r: Row) => r.agency_id).filter(Boolean))];
  const [{ data: people }, { data: linked }, { data: agencies }] = await Promise.all([
    agents.length ? db.from('profiles').select('id, name').in('id', agents) : Promise.resolve({ data: [] as Row[] }),
    ids.length ? db.from('listings').select('api_key_id').in('api_key_id', ids).limit(20000) : Promise.resolve({ data: [] as Row[] }),
    teams.length ? db.from('agencies').select('id, name').in('id', teams) : Promise.resolve({ data: [] as Row[] }),
  ]);
  const names = new Map((people ?? []).map((p: Row) => [p.id, p.name]));
  const teamNames = new Map((agencies ?? []).map((a: Row) => [a.id, a.name]));
  const counts = new Map<string, number>();
  for (const l of linked ?? []) counts.set(l.api_key_id, (counts.get(l.api_key_id) ?? 0) + 1);
  return rows.map((r: Row): ApiKey => ({
    id: r.id, agentId: r.agent_id, agentName: names.get(r.agent_id) ?? '', name: r.name, prefix: r.prefix,
    createdAt: r.created_at, lastUsedAt: r.last_used_at, revokedAt: r.revoked_at, listings: counts.get(r.id) ?? 0,
    agencyId: r.agency_id ?? null, agencyName: r.agency_id ? teamNames.get(r.agency_id) ?? '' : '',
    webhookUrl: r.webhook_url ?? '', webhookSecretSet: Boolean(r.webhook_secret_set),
  }));
}

export class KeyLimitError extends Error {}

/** Новий ключ (agencyId — ключ команди). Повертає його повністю — єдиний раз. */
export async function createApiKey(userId: string, input: KeyInput & { agencyId?: string | null }) {
  const db = await supabaseServer();
  const { count } = await db.from('api_keys').select('id', { count: 'exact', head: true })
    .eq('agent_id', userId).is('revoked_at', null);
  if ((count ?? 0) >= API_KEYS_MAX) throw new KeyLimitError(`Up to ${API_KEYS_MAX} active keys. Revoke one you no longer use.`);
  const { key, hash, prefix } = generateKey();
  const row: Record<string, unknown> = { agent_id: userId, name: input.name ?? '', prefix, key_hash: hash };
  if (input.agencyId) row.agency_id = input.agencyId;
  if (input.webhookUrl) row.webhook_url = input.webhookUrl;
  if (input.webhookSecret) row.webhook_secret = input.webhookSecret;
  const { data, error } = await db.from('api_keys').insert(row).select('id').single();
  if (error) throw error;
  return { id: data.id as string, key, prefix };
}

/** Назва, адреса для заявок, секрет (порожній секрет — лишити збережений) */
export async function updateApiKey(id: string, input: KeyInput) {
  const set: Record<string, unknown> = {};
  if (input.name !== undefined) set.name = input.name;
  if (input.webhookUrl !== undefined) set.webhook_url = input.webhookUrl;
  if (input.webhookSecret) set.webhook_secret = input.webhookSecret;
  if (input.webhookUrl === '') set.webhook_secret = '';   // вимкнули заявки — секрет більше не потрібен
  if (!Object.keys(set).length) return true;
  const { data, error } = await (await supabaseServer()).from('api_keys').update(set).eq('id', id).select('id');
  if (error) throw error;
  return Boolean(data?.length);
}

export async function revokeApiKey(id: string) {
  const { data, error } = await (await supabaseServer()).rpc('api_key_revoke', { p_id: id });
  if (error) throw error;
  return Boolean(data);
}

export async function apiKeyRequests(id: string): Promise<ApiRequestRow[]> {
  const { data, error } = await (await supabaseServer()).from('api_requests')
    .select('id, at, method, path, status, counts, errors').eq('key_id', id).order('at', { ascending: false }).limit(500);
  if (error) throw error;
  return (data ?? []) as ApiRequestRow[];
}

export type ApiAccess = { ok: boolean; plan: string };

/** Чи дає мій тариф API (міграція 0102). Без міграції — так, як було. */
export async function apiAccess(): Promise<ApiAccess> {
  const { data, error } = await (await supabaseServer()).rpc('api_access');
  if (error || !data) return { ok: true, plan: '' };
  const d = data as { ok?: boolean; plan?: string };
  return { ok: d.ok !== false, plan: d.plan ?? '' };
}
