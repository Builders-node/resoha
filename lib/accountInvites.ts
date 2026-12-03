import { supabaseServer } from './supabase/server';
import { missingSchema } from './visitBookings';
import { slugify } from './units';
import type { AccountInvite, InviteKind, InviteOpen } from './accountInvitesShared';

/**
 * Акаунти «під ключ» (міграція 0080): адмін заводить ріелтора, агенцію чи забудовника, людина
 * активує все одноразовим посиланням /claim/<token>. Права перевіряє сама база (is_admin, пошта).
 */
const NEEDS_UPDATE = 'This needs the latest database update (migration 0080)';
const fail = (e: { code?: string; message?: string }) => (missingSchema(e) ? NEEDS_UPDATE : e.message ?? 'Failed');

type Row = Record<string, unknown> & { [k: string]: any }; // eslint-disable-line @typescript-eslint/no-explicit-any

const str = (v: unknown) => (typeof v === 'string' ? v : '');

function mapInvite(r: Row, names: Map<string, string>): AccountInvite {
  const status = r.accepted_at ? 'accepted' : r.revoked_at ? 'revoked'
    : Date.parse(r.expires_at) < Date.now() ? 'expired' : r.opened_at ? 'opened' : r.sent_at ? 'sent' : 'draft';
  const p = (r.profile ?? {}) as Row;
  return {
    id: r.id, kind: r.kind, email: r.email, lang: r.lang, token: r.token, status,
    profile: {
      name: str(p.name), phone: str(p.phone), whatsapp: str(p.whatsapp), avatar: str(p.avatar), about: str(p.about),
      experience: Number(p.experience) || 0, languages: Array.isArray(p.languages) ? p.languages.map(String) : [],
    },
    agency: r.agency ? { id: r.agency.id, name: r.agency.name, brand: r.agency.brand } : null,
    developer: r.developer ? { id: r.developer.id, name: r.developer.name, slug: r.developer.slug, logo: r.developer.logo ?? '' } : null,
    planId: r.plan_id ?? null, planUntil: r.plan_until ?? null, note: r.note ?? '',
    createdAt: r.created_at, sentAt: r.sent_at ?? null, sendCount: r.send_count ?? 0, openedAt: r.opened_at ?? null,
    expiresAt: r.expires_at, acceptedAt: r.accepted_at ?? null, revokedAt: r.revoked_at ?? null,
    acceptedBy: r.accepted_by ?? null, acceptedName: r.accepted_by ? names.get(r.accepted_by) ?? '' : '',
  };
}

/** Усе для розділу Accounts: запрошення, тарифи й наявні компанії для вибору «уже є на сайті». */
export async function adminAccountInvites() {
  const db = await supabaseServer();
  const [inv, plans, agencies, devs] = await Promise.all([
    db.from('account_invites')
      .select('*, agency:agencies(id, name, brand), developer:developers(id, name, slug, logo)')
      .order('created_at', { ascending: false }).limit(1000),
    db.from('billing_plans').select('id, audience, name, active, sort').neq('id', 'free').order('sort'),
    db.from('agencies').select('id, name, brand, owner_id').order('name').limit(2000),
    db.from('developers').select('id, name, slug, owner_id').order('name').limit(2000),
  ]);
  if (inv.error) return { ready: false, error: fail(inv.error), items: [], plans: [], agencies: [], developers: [] };

  const rows = (inv.data ?? []) as Row[];
  const ids = [...new Set(rows.map((r) => r.accepted_by).filter(Boolean))] as string[];
  const { data: people } = ids.length ? await db.from('profiles').select('id, name').in('id', ids) : { data: [] };
  const names = new Map(((people ?? []) as Row[]).map((p) => [p.id as string, p.name as string]));

  return {
    ready: true,
    items: rows.map((r) => mapInvite(r, names)),
    plans: ((plans.data ?? []) as Row[]).map((p) => ({ id: p.id, audience: p.audience, name: p.name, active: p.active })),
    agencies: ((agencies.data ?? []) as Row[]).map((a) => ({ id: a.id, name: a.name })),
    developers: ((devs.data ?? []) as Row[]).map((d) => ({ id: d.id, name: d.name, slug: d.slug })),
  };
}

export type InviteInput = {
  kind: InviteKind; email: string; lang: 'en' | 'es';
  profile: Record<string, unknown>;
  company?: Record<string, unknown>;
  agencyId?: string; developerId?: string;
  planId?: string; planUntil?: string; note?: string; send?: boolean;
};

export async function adminCreateInvite(input: InviteInput) {
  const company = input.company ? { ...input.company, slug: slugify(String(input.company.name ?? '')) } : undefined;
  const { data, error } = await (await supabaseServer()).rpc('admin_create_account_invite', {
    p: {
      kind: input.kind, email: input.email, lang: input.lang, profile: input.profile, company,
      agency_id: input.agencyId || null, developer_id: input.developerId || null,
      plan_id: input.planId || null, plan_until: input.planId ? input.planUntil || null : null,
      note: input.note ?? '', send: input.send !== false,
    },
  });
  if (error) return { error: fail(error) };
  return { invite: data as { id: string; token: string; status: string } };
}

export async function adminUpdateInvite(id: string, input: Partial<InviteInput>) {
  const p: Record<string, unknown> = {};
  if (input.email !== undefined) p.email = input.email;
  if (input.lang !== undefined) p.lang = input.lang;
  if (input.profile !== undefined) p.profile = input.profile;
  if (input.note !== undefined) p.note = input.note;
  if (input.planId !== undefined) { p.plan_id = input.planId || null; p.plan_until = input.planId ? input.planUntil || null : null; }
  const { data, error } = await (await supabaseServer()).rpc('admin_update_account_invite', { p_id: id, p });
  if (error) return { error: fail(error) };
  return { invite: data as { id: string; status: string; resent: boolean } };
}

export async function adminSendInvite(id: string) {
  const { data, error } = await (await supabaseServer()).rpc('admin_send_account_invite', { p_id: id });
  if (error) return { error: fail(error) };
  return { invite: data as { id: string; token: string } };
}

export async function adminRevokeInvite(id: string) {
  const { error } = await (await supabaseServer()).rpc('admin_revoke_account_invite', { p_id: id });
  return error ? { error: fail(error) } : { ok: true };
}

/** Сторінка активації: що за запрошення (перший перегляд позначає «відкрито»). */
export async function openInvite(token: string): Promise<InviteOpen | null> {
  if (!/^[0-9a-f]{32,128}$/i.test(token)) return null;
  const { data, error } = await (await supabaseServer()).rpc('account_invite_open', { p_token: token });
  if (error) {
    if (!missingSchema(error)) console.error('account_invite_open failed:', error.message);
    return null;
  }
  return (data as InviteOpen | null) ?? null;
}

export async function acceptInvite(token: string) {
  const { data, error } = await (await supabaseServer()).rpc('accept_account_invite', { p_token: token });
  if (error) return { error: fail(error) };
  return { done: data as { kind: InviteKind; slug?: string | null; listings?: number; projects?: number; lang?: string; already?: boolean } };
}
