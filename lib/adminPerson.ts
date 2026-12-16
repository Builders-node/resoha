import { supabaseServer } from './supabase/server';
import { mapPlan, mapSubscription, NO_OVERRIDE, type BillingOverride } from './billingShared';
import type { AdminLogEntry } from './types';
import type { FirstTouch } from './firstTouch';

/**
 * «Account details» у People: усе про один акаунт одним запитом.
 * Більшість цифр адмін читає сам через RLS; вхід і чуже «Saved» — через admin_person_private (0093).
 * Кожен шматок падає окремо: немає таблиці чи міграції — поле просто null, вікно все одно відкривається.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;

export type PersonStats = {
  listings: { total: number; live: number; hidden: number; pending: number; featured: number; views: number };
  /** Події за 30 днів: перегляди оголошень і ЖК, натиски «подзвонити / WhatsApp / …» */
  last30: { views: number; contacts: number } | null;
  /** Заявки, що прийшли ріелтору */
  leads: { total: number; new: number; deals: number; lost: number; visits: number; last30: number;
    /** частка опрацьованих за 24 год і медіана годин до першої відповіді */
    answered24: number | null; medianHours: number | null; lastAt: string | null };
  /** Заявки, які людина сама надіслала як покупець */
  sent: number;
  reviews: { count: number; avg: number | null; written: number };
  promotions: { active: number; total: number; spentCents: number };
  verification: { status: string; at: string } | null;
  developers: { id: string; name: string; slug: string }[];
  plan: { name: string; status: string; until: string | null; manual: boolean; subject: 'agency' | 'agent';
    /** чий тариф (агенція або сам ріелтор) і виняток адміна — для перемикача «Unlimited publishing» */
    subjectId: string; override: BillingOverride } | null;
  /** null — міграція 0093 ще не застосована */
  private: { lastSignInAt: string | null; emailConfirmedAt: string | null; providers: string[];
    favorites: number; savedSearches: number;
    /** звідки прийшов (0094); null — зареєструвався до того, як ми почали це записувати */
    signupSource: FirstTouch | null } | null;
  history: AdminLogEntry[];
};

const safe = async <T>(p: PromiseLike<T>, fallback: T): Promise<T> => {
  try { return await p; } catch { return fallback; }
};
const CONTACT_KINDS = ['phone', 'whatsapp', 'viber', 'telegram', 'form_open'];

export async function adminPersonStats(id: string): Promise<PersonStats> {
  const client = await supabaseServer();
  const since = new Date(Date.now() - 30 * 86400e3).toISOString();
  const head = { count: 'exact' as const, head: true };

  const [profile, listings, leads, sent, reviews, written, views30, contacts30, promos, verif, devs, priv, log] = await Promise.all([
    client.from('profiles').select('agency_id').eq('id', id).maybeSingle(),
    client.from('listings').select('active, review, featured, views').eq('agent_id', id),
    client.from('leads').select('status, channel, created_at, handled_at').eq('agent_id', id)
      .order('created_at', { ascending: false }).limit(5000),
    client.from('leads').select('id', head).eq('user_id', id),
    client.from('reviews').select('rating').eq('agent_id', id),
    client.from('reviews').select('id', head).eq('author_id', id),
    client.from('listing_events').select('id', head).eq('agent_id', id).in('kind', ['view', 'dev_view']).gte('created_at', since),
    client.from('listing_events').select('id', head).eq('agent_id', id).in('kind', CONTACT_KINDS).gte('created_at', since),
    client.from('promo_campaigns').select('status, price_cents, paid_at').eq('owner_id', id),
    client.from('verification_requests').select('status, created_at, reviewed_at')
      .eq('subject_kind', 'agent').eq('subject_id', id).order('created_at', { ascending: false }).limit(1),
    client.from('developers').select('id, name, slug').eq('owner_id', id).order('name'),
    client.rpc('admin_person_private', { p_id: id }),
    client.from('admin_log').select('*').eq('target_id', id).order('created_at', { ascending: false }).limit(5),
  ]);

  const L = (listings.data ?? []) as Row[];
  const leadRows = (leads.data ?? []) as Row[];
  const handled = leadRows.filter((l) => l.handled_at);
  const hours = handled.map((l) => (Date.parse(l.handled_at) - Date.parse(l.created_at)) / 3600e3).filter((h) => h >= 0).sort((a, b) => a - b);
  const median = hours.length ? (hours.length % 2 ? hours[(hours.length - 1) / 2] : (hours[hours.length / 2 - 1] + hours[hours.length / 2]) / 2) : null;
  const ratings = ((reviews.data ?? []) as Row[]).map((r) => Number(r.rating) || 0);
  const promoRows = (promos.data ?? []) as Row[];
  const v = (verif.data ?? [])[0] as Row | undefined;
  const p = priv.error ? null : (priv.data as Row | null);

  // тариф: команди, якщо людина в агенції, інакше — її власний (як у кабінеті)
  const agencyId = (profile.data as Row | null)?.agency_id as string | null | undefined;
  const subject = agencyId ? { kind: 'agency' as const, id: agencyId } : { kind: 'agent' as const, id };
  const billing = await safe(client.rpc('billing_overview', { p_kind: subject.kind, p_id: subject.id }), { data: null, error: null } as never);
  const b = (billing as { data: Row | null; error: unknown }).error ? null : (billing as { data: Row | null }).data;
  const sub = b?.subscription ? mapSubscription(b.subscription) : null;

  return {
    listings: {
      total: L.length,
      live: L.filter((l) => l.active).length,
      hidden: L.filter((l) => !l.active).length,
      pending: L.filter((l) => l.review === 'pending').length,
      featured: L.filter((l) => l.featured).length,
      views: L.reduce((s, l) => s + (Number(l.views) || 0), 0),
    },
    last30: views30.error ? null : { views: views30.count ?? 0, contacts: contacts30.count ?? 0 },
    leads: {
      total: leadRows.length,
      new: leadRows.filter((l) => l.status === 'new').length,
      deals: leadRows.filter((l) => l.status === 'deal').length,
      lost: leadRows.filter((l) => l.status === 'lost').length,
      visits: leadRows.filter((l) => l.channel === 'visit').length,
      last30: leadRows.filter((l) => l.created_at >= since).length,
      answered24: leadRows.length
        ? leadRows.filter((l) => l.handled_at && Date.parse(l.handled_at) - Date.parse(l.created_at) <= 24 * 3600e3).length / leadRows.length
        : null,
      medianHours: median,
      lastAt: leadRows[0]?.created_at ?? null,
    },
    sent: sent.count ?? 0,
    reviews: {
      count: ratings.length,
      avg: ratings.length ? ratings.reduce((a, r) => a + r, 0) / ratings.length : null,
      written: written.count ?? 0,
    },
    promotions: {
      active: promoRows.filter((r) => r.status === 'active').length,
      total: promoRows.filter((r) => r.paid_at).length,
      spentCents: promoRows.filter((r) => r.paid_at).reduce((s, r) => s + (Number(r.price_cents) || 0), 0),
    },
    verification: v ? { status: v.status, at: v.reviewed_at ?? v.created_at } : null,
    developers: ((devs.data ?? []) as Row[]).map((d) => ({ id: d.id, name: d.name, slug: d.slug })),
    plan: b?.plan ? {
      name: mapPlan(b.plan).name, status: sub?.status ?? 'free', until: sub?.periodEnd ?? null,
      manual: !!sub?.manual, subject: subject.kind, subjectId: subject.id,
      override: b.override ? {
        unlimited: !!b.override.unlimited, listings: Number(b.override.listings) || 0,
        developments: Number(b.override.developments) || 0, seats: Number(b.override.seats) || 0,
      } : NO_OVERRIDE,
    } : null,
    private: p ? {
      lastSignInAt: p.last_sign_in_at ?? null, emailConfirmedAt: p.email_confirmed_at ?? null,
      providers: Array.isArray(p.providers) ? p.providers : [],
      favorites: Number(p.favorites) || 0, savedSearches: Number(p.saved_searches) || 0,
      signupSource: p.signup_source && typeof p.signup_source === 'object' ? p.signup_source as FirstTouch : null,
    } : null,
    history: ((log.data ?? []) as Row[]).map((r) => ({
      id: r.id, actorName: r.actor_name, action: r.action, targetKind: r.target_kind,
      targetId: r.target_id, targetName: r.target_name, reason: r.reason, createdAt: r.created_at,
    })),
  };
}
