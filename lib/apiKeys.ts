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
}

export interface ApiRequestRow {
  id: string;
  at: string;
  method: string;
  path: string;
  status: number;
  counts: Record<string, number>;
  errors: { ref: string; error: string }[];
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;

const missing = (code?: string) => code === '42P01' || code === 'PGRST205' || code === '42703';

/** null — міграції 0100 ще немає */
export async function listApiKeys(userId: string, all: boolean): Promise<ApiKey[] | null> {
  const db = await supabaseServer();
  let sel = db.from('api_keys').select('id, agent_id, name, prefix, created_at, last_used_at, revoked_at')
    .order('created_at', { ascending: false }).limit(500);
  if (!all) sel = sel.eq('agent_id', userId);
  const { data, error } = await sel;
  if (error) {
    if (missing(error.code)) return null;
    throw error;
  }
  const rows = data ?? [];
  const ids = rows.map((r: Row) => r.id);
  const agents = [...new Set(rows.map((r: Row) => r.agent_id))];
  const [{ data: people }, { data: linked }] = await Promise.all([
    all && agents.length ? db.from('profiles').select('id, name').in('id', agents) : Promise.resolve({ data: [] as Row[] }),
    ids.length ? db.from('listings').select('api_key_id').in('api_key_id', ids).limit(20000) : Promise.resolve({ data: [] as Row[] }),
  ]);
  const names = new Map((people ?? []).map((p: Row) => [p.id, p.name]));
  const counts = new Map<string, number>();
  for (const l of linked ?? []) counts.set(l.api_key_id, (counts.get(l.api_key_id) ?? 0) + 1);
  return rows.map((r: Row): ApiKey => ({
    id: r.id, agentId: r.agent_id, agentName: names.get(r.agent_id) ?? '', name: r.name, prefix: r.prefix,
    createdAt: r.created_at, lastUsedAt: r.last_used_at, revokedAt: r.revoked_at, listings: counts.get(r.id) ?? 0,
  }));
}

export class KeyLimitError extends Error {}

/** Новий ключ. Повертає його повністю — єдиний раз. */
export async function createApiKey(userId: string, name: string) {
  const db = await supabaseServer();
  const { count } = await db.from('api_keys').select('id', { count: 'exact', head: true })
    .eq('agent_id', userId).is('revoked_at', null);
  if ((count ?? 0) >= API_KEYS_MAX) throw new KeyLimitError(`Up to ${API_KEYS_MAX} active keys. Revoke one you no longer use.`);
  const { key, hash, prefix } = generateKey();
  const { data, error } = await db.from('api_keys').insert({ agent_id: userId, name, prefix, key_hash: hash }).select('id').single();
  if (error) throw error;
  return { id: data.id as string, key, prefix };
}

export async function renameApiKey(id: string, name: string) {
  const { data, error } = await (await supabaseServer()).from('api_keys').update({ name }).eq('id', id).select('id');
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
