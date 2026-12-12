import { supabaseServer } from './supabase/server';
import { listingCols, mapAgency, mapAgent, mapListing } from './db';
import { mapPlan, mapSubscription, NO_OVERRIDE, type BillingOverride, type Plan, type Subscription, type Usage } from './billingShared';
import { isAgencyRole, type AgencyRole } from './teamRoles';
import type { Agency, AgencyOffice, Agent, Listing } from './types';

/**
 * Адмінка → Agencies → олівець: усе про одну агенцію в одному вікні —
 * профіль, команда з ролями, оголошення й тариф. Права перевіряє база (is_admin у RLS і RPC 0103).
 */

const PROFILE_COLS = 'id, name, brand, phone, email, about, verified, owner_id, created_at, featured, featured_rank, '
  + 'logo, cover, website, whatsapp, address, offices';
const BASE_COLS = 'id, name, brand, phone, email, about, verified, owner_id, created_at, featured, featured_rank';

export type AdminAgencyMember = Agent & { teamRole: AgencyRole; joinedAt: string; listings: number };
export type AdminAgencyBilling = {
  plan: Plan; subscription: Subscription | null; usage: Usage; override: BillingOverride;
} | null;
export type AdminAgency = {
  agency: Agency;
  /** до міграції 0103 нових полів профілю немає — форма показує лише старі */
  profileReady: boolean;
  members: AdminAgencyMember[];
  listings: Listing[];
  billing: AdminAgencyBilling;
};

type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const missingColumn = (e: { code?: string } | null) => Boolean(e && (e.code === '42703' || e.code === 'PGRST204'));

/** Усі оголошення агенції: у RE/MAX їх сотні, тож беремо сторінками по 1000 (стеля PostgREST). */
async function agencyListings(id: string): Promise<Listing[]> {
  const client = await supabaseServer();
  const out: Listing[] = [];
  for (let from = 0; from < 5000; from += 1000) {
    const { data, error } = await client.from('listings').select(listingCols({}))
      .eq('agency_id', id).order('created_at', { ascending: false }).range(from, from + 999);
    if (error) throw error;
    out.push(...(data ?? []).map(mapListing));
    if ((data ?? []).length < 1000) break;
  }
  return out;
}

async function agencyBilling(id: string): Promise<AdminAgencyBilling> {
  const { data, error } = await (await supabaseServer()).rpc('billing_overview', { p_kind: 'agency', p_id: id });
  if (error || !data) return null;   // до міграції 0072 тарифів немає
  const d = data as Row;
  return {
    plan: mapPlan(d.plan),
    subscription: d.subscription ? mapSubscription(d.subscription) : null,
    usage: { listings: Number(d.usage?.listings) || 0, developments: Number(d.usage?.developments) || 0, seats: Number(d.usage?.seats) || 0 },
    override: d.override ? {
      unlimited: !!d.override.unlimited, listings: Number(d.override.listings) || 0,
      developments: Number(d.override.developments) || 0, seats: Number(d.override.seats) || 0,
    } : NO_OVERRIDE,
  };
}

export async function adminAgency(id: string): Promise<AdminAgency | null> {
  const client = await supabaseServer();
  let profileReady = true;
  let res = await client.from('agencies').select(PROFILE_COLS).eq('id', id).maybeSingle();
  if (missingColumn(res.error)) {
    profileReady = false;
    res = await client.from('agencies').select(BASE_COLS).eq('id', id).maybeSingle();
  }
  if (res.error) throw res.error;
  if (!res.data) return null;

  const [members, listings, billing] = await Promise.all([
    client.from('agency_members')
      .select('is_owner, role, joined_at, profile:profiles!agency_members_profile_id_fkey(*)')
      .eq('agency_id', id).order('joined_at'),
    agencyListings(id),
    agencyBilling(id),
  ]);
  if (members.error) throw members.error;

  const count = new Map<string, number>();
  for (const l of listings) count.set(l.agentId, (count.get(l.agentId) ?? 0) + 1);

  return {
    agency: mapAgency(res.data),
    profileReady,
    members: (members.data ?? []).filter((m: Row) => m.profile).map((m: Row) => ({
      ...mapAgent(m.profile),
      isOwner: m.is_owner,
      teamRole: m.is_owner ? 'owner' : isAgencyRole(m.role) ? m.role : 'agent',
      joinedAt: m.joined_at,
      listings: count.get(m.profile.id) ?? 0,
    })),
    listings,
    billing,
  };
}

/* ---------- правка профілю ---------- */

const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : undefined);
const url = (v: unknown, max: number) => {
  const s = text(v, max);
  if (!s) return s;
  return /^https?:\/\//i.test(s) ? s : `https://${s}`;
};

function cleanOffices(v: unknown): AgencyOffice[] | undefined {
  if (!Array.isArray(v)) return undefined;
  return v.slice(0, 60).map((o: Row) => ({
    name: text(o?.name, 120) ?? '', city: text(o?.city, 80) ?? '', address: text(o?.address, 300) ?? '',
    phone: text(o?.phone, 40) ?? '', email: text(o?.email, 160) ?? '', website: url(o?.website, 300) ?? '',
  })).filter((o) => o.name || o.address || o.phone);
}

/** Перевіряє й обрізає те, що прийшло з форми. Порожня назва — помилка, решту можна стерти. */
export function cleanAgencyPatch(b: Row): { row: Row } | { error: string } {
  const row: Row = {};
  const name = text(b.name, 120);
  if (name === '') return { error: 'Agency name cannot be empty' };
  if (name !== undefined) row.name = name;
  for (const [k, max] of [['phone', 40], ['email', 160], ['about', 4000], ['whatsapp', 40], ['address', 300]] as const) {
    const v = text(b[k], max);
    if (v !== undefined) row[k] = v;
  }
  const website = url(b.website, 300);
  if (website !== undefined) row.website = website;
  for (const k of ['logo', 'cover'] as const) {
    const v = text(b[k], 1000);
    if (v !== undefined) {
      if (v && !/^https:\/\//i.test(v)) return { error: `The ${k} must be an uploaded picture` };
      row[k] = v;
    }
  }
  if (typeof b.brand === 'string') {
    if (!/^#[0-9a-f]{6}$/i.test(b.brand)) return { error: 'Pick a brand colour' };
    row.brand = b.brand.toLowerCase();
  }
  if (typeof b.verified === 'boolean') row.verified = b.verified;
  const offices = cleanOffices(b.offices);
  if (offices) row.offices = offices;
  return { row };
}

export async function adminUpdateAgency(id: string, row: Row): Promise<Agency | null> {
  if (!Object.keys(row).length) return null;
  const { data, error } = await (await supabaseServer()).from('agencies').update(row).eq('id', id).select(BASE_COLS).maybeSingle();
  if (error) throw error;
  return data ? mapAgency(data) : null;
}

/* ---------- команда ---------- */

export async function adminSetMember(agencyId: string, memberId: string, role: AgencyRole) {
  const { error } = await (await supabaseServer()).rpc('admin_agency_member', { p_agency: agencyId, p_member: memberId, p_role: role });
  return error?.message ?? null;
}

export async function adminRemoveMember(agencyId: string, memberId: string) {
  const { error } = await (await supabaseServer()).rpc('admin_agency_remove_member', { p_agency: agencyId, p_member: memberId });
  return error?.message ?? null;
}

/** Знайти акаунт за поштою, щоб додати в команду */
export async function profileByEmail(email: string): Promise<{ id: string; name: string; role: string } | null> {
  const { data } = await (await supabaseServer()).from('profiles').select('id, name, role')
    .ilike('email', email.trim().replace(/[\\%_]/g, (c) => `\\${c}`)).limit(1).maybeSingle();
  return data ?? null;
}
