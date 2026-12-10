import { supabaseServer } from './supabase/server';
import type { Agent } from './types';
import {
  NO_OVERRIDE, mapPlan, mapSubscription, type BillingOverride, type BillingInterval, type BillingOverview, type Plan, type PromoCode, type SubjectKind, type Subscription,
} from './billingShared';
import { createProduct, type StripeSubscription } from './stripe';
import { cancelSubscription, createBillingPlan, getSubscription as getPayPalSubscription, paypalConfig, type PayPalSubscription } from './paypal';

/**
 * Тарифи й підписки (міграція 0072). Писати в таблиці можна лише через RPC:
 * сервер — із секретом PROMO_SECRET після перевірки в Stripe, адмін — від свого імені.
 */

export * from './billingShared';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;

const missing = (e: { code?: string; message?: string }) =>
  e.code === '42P01' || e.code === 'PGRST202' || e.code === 'PGRST205' || e.code === '42883';

export class BillingUnavailable extends Error {}
const fail = (e: { code?: string; message: string }): never => {
  if (missing(e)) throw new BillingUnavailable('Run migration 0072 to turn on plans');
  throw new Error(e.message);
};

/** Чий тариф у кабінеті: активної команди, а без неї — самого ріелтора. */
export const subjectOf = (user: Agent): { kind: SubjectKind; id: string } =>
  user.agencyId ? { kind: 'agency', id: user.agencyId } : { kind: 'agent', id: user.id };

export async function listPlans(includeInactive = false): Promise<Plan[]> {
  let sel = (await supabaseServer()).from('billing_plans').select('*');
  if (!includeInactive) sel = sel.eq('active', true);
  const { data, error } = await sel.order('sort');
  if (error) fail(error);
  return (data ?? []).map(mapPlan);
}

export async function getPlanRow(id: string): Promise<(Plan & { stripeProduct: string }) | null> {
  const { data } = await (await supabaseServer()).from('billing_plans').select('*').eq('id', id).maybeSingle();
  return data ? { ...mapPlan(data), stripeProduct: data.stripe_product ?? '' } : null;
}

export async function overview(user: Agent): Promise<BillingOverview & { customer: string }> {
  const subject = subjectOf(user);
  const { data, error } = await (await supabaseServer()).rpc('billing_overview', { p_kind: subject.kind, p_id: subject.id });
  if (error) fail(error);
  const d = data as Row;
  return {
    subject: { ...subject, name: subject.kind === 'agency' ? user.agency : user.name },
    plan: mapPlan(d.plan),
    subscription: d.subscription ? mapSubscription(d.subscription) : null,
    usage: { listings: Number(d.usage?.listings) || 0, developments: Number(d.usage?.developments) || 0, seats: Number(d.usage?.seats) || 0 },
    credits: (d.credits ?? []).map((c: Row) => ({
      product: c.product, kind: c.kind, days: Number(c.days) || 1, count: Number(c.count) || 0, used: Number(c.used) || 0,
    })),
    enforce: !!d.enforce, canManage: !!d.canManage, hadTrial: !!d.hadTrial,
    hasCustomer: !!d.customer, customer: d.customer ?? '',
    // до міграції 0080 цих полів немає
    override: d.override ? {
      unlimited: !!d.override.unlimited, listings: Number(d.override.listings) || 0,
      developments: Number(d.override.developments) || 0, seats: Number(d.override.seats) || 0,
    } : NO_OVERRIDE,
    waiting: { listings: Number(d.waiting?.listings) || 0, developments: Number(d.waiting?.developments) || 0 },
  };
}

/** Продукт Stripe для тарифу: є — беремо, немає — створюємо й запамʼятовуємо. */
export async function ensureProduct(plan: Plan & { stripeProduct: string }) {
  if (plan.stripeProduct) return plan.stripeProduct;
  const product = await createProduct(`Hogarli ${plan.name}`, plan.id);
  const { error } = await (await supabaseServer())
    .rpc('billing_set_product', { p_secret: process.env.PROMO_SECRET ?? null, p_plan: plan.id, p_product: product.id });
  if (error) console.error('billing_set_product failed:', error.message);
  return product.id;
}

const ts = (s?: number | null) => (s ? new Date(s * 1000).toISOString() : null);

/**
 * Записати стан підписки зі Stripe. Кому вона й який тариф — з metadata, які ми
 * ставимо при оформленні (subject_kind, subject_id, plan_id). Чужі підписки — пропускаємо.
 */
export async function syncSubscription(sub: StripeSubscription): Promise<Subscription | null> {
  const m = sub.metadata ?? {};
  if ((m.subject_kind !== 'agency' && m.subject_kind !== 'agent') || !m.subject_id || !m.plan_id) return null;
  const item = sub.items?.data?.[0];
  const { data, error } = await (await supabaseServer()).rpc('billing_sync', {
    p_secret: process.env.PROMO_SECRET ?? null,
    p_kind: m.subject_kind, p_id: m.subject_id, p_plan: m.plan_id,
    p_interval: item?.price?.recurring?.interval === 'year' ? 'year'
      : item?.price?.recurring?.interval_count === 3 ? 'quarter' : 'month',
    p_status: sub.status, p_customer: typeof sub.customer === 'string' ? sub.customer : '',
    p_subscription: sub.id, p_item: item?.id ?? '',
    p_price: item?.price?.unit_amount ?? 0, p_currency: item?.price?.currency ?? 'usd',
    p_start: ts(sub.current_period_start ?? item?.current_period_start),
    p_end: ts(sub.current_period_end ?? item?.current_period_end),
    p_trial_end: ts(sub.trial_end), p_cancel_at_end: !!sub.cancel_at_period_end, p_canceled_at: ts(sub.canceled_at),
  });
  if (error) fail(error);
  return mapSubscription(data as Row);
}

/* ---------- PayPal (міграція 0096) ---------- */

const secret = () => process.env.PROMO_SECRET ?? null;

/** План PayPal для тарифу з цією ціною й періодом: є — беремо, немає — створюємо й запамʼятовуємо. */
export async function ensurePayPalPlan(plan: Plan, interval: BillingInterval, priceCents: number): Promise<string> {
  const { env } = paypalConfig();
  const client = await supabaseServer();
  const key = { p_secret: secret(), p_env: env, p_plan: plan.id, p_interval: interval, p_price: priceCents, p_currency: plan.currency };
  const { data: found, error } = await client.rpc('billing_paypal_plan', key);
  if (error) {
    if (missing(error)) throw new BillingUnavailable('Run migration 0096 to turn on PayPal');
    throw new Error(error.message);
  }
  if (found) return found as string;
  const made = await createBillingPlan({ planId: plan.id, name: plan.name, priceCents, currency: plan.currency, interval });
  const { data: saved, error: e2 } = await client.rpc('billing_paypal_plan_save', { ...key, p_product: made.product, p_paypal_plan: made.plan });
  if (e2) throw new Error(e2.message);
  return (saved as string) || made.plan;
}

/** Кому підписка, який тариф, період і ціна — у custom_id, який ми ставимо при оформленні. */
export const paypalCustomId = (kind: SubjectKind, id: string, planId: string, interval: BillingInterval, priceCents: number) =>
  `hg:${kind}:${id}:${planId}:${interval}:${priceCents}`;

function parseCustomId(v?: string) {
  const m = /^hg:(agency|agent):([0-9a-f-]{36}):([a-z0-9_]{2,40}):(month|quarter|year):(\d+)$/.exec(v ?? '');
  return m ? { kind: m[1] as SubjectKind, id: m[2], planId: m[3], interval: m[4] as BillingInterval, priceCents: Number(m[5]) } : null;
}

/**
 * Стан підписки PayPal → наші статуси (як у Stripe):
 *  ACTIVE без оплати й зі стартом у майбутньому — trialing до start_time;
 *  ACTIVE — active (past_due, якщо остання оплата не пройшла), період — від останньої оплати до наступної;
 *  SUSPENDED — past_due (діє ще grace_days);
 *  CANCELLED — оплачений період дочитується до кінця, як cancel_at_period_end у Stripe;
 *  EXPIRED — canceled. Неоплачені (APPROVAL_PENDING, APPROVED) не записуємо.
 */
export async function syncPayPal(sub: PayPalSubscription): Promise<Subscription | null> {
  const meta = parseCustomId(sub.custom_id);
  if (!meta || sub.status === 'APPROVAL_PENDING' || sub.status === 'APPROVED') return null;
  const bi = sub.billing_info ?? {};
  const paid = !!bi.last_payment?.time;
  const futureStart = !!sub.start_time && Date.parse(sub.start_time) > Date.now();
  let status: string;
  let start: string | null = bi.last_payment?.time ?? null;
  let end: string | null = bi.next_billing_time ?? null;
  let trialEnd: string | null = null;
  let cancelAtEnd = false;
  let canceledAt: string | null = null;
  if (sub.status === 'ACTIVE') {
    if (!paid && futureStart) { status = 'trialing'; trialEnd = sub.start_time!; end = end ?? sub.start_time!; }
    else status = (bi.failed_payments_count ?? 0) > 0 ? 'past_due' : 'active';
  } else if (sub.status === 'SUSPENDED') {
    status = 'past_due'; end = null;
  } else if (sub.status === 'CANCELLED') {
    status = paid ? 'active' : futureStart ? 'trialing' : 'canceled';
    if (status === 'trialing') { trialEnd = sub.start_time!; end = sub.start_time!; } else end = null;
    start = null; cancelAtEnd = true; canceledAt = sub.status_update_time ?? new Date().toISOString();
  } else {
    status = 'canceled'; end = null; canceledAt = sub.status_update_time ?? new Date().toISOString();
  }
  const { data, error } = await (await supabaseServer()).rpc('billing_sync_paypal', {
    p_secret: secret(), p_kind: meta.kind, p_id: meta.id, p_plan: meta.planId, p_interval: meta.interval,
    p_status: status, p_subscription: sub.id, p_price: meta.priceCents,
    p_currency: (bi.last_payment?.amount?.currency_code ?? 'usd').toLowerCase(),
    p_start: start, p_end: end, p_trial_end: trialEnd, p_cancel_at_end: cancelAtEnd, p_canceled_at: canceledAt,
  });
  if (error) fail(error);
  const d = data as Row;
  // новий тариф оплачено — старі підписки PayPal цього акаунта зупиняємо, щоб не платити двічі
  for (const old of (d.others ?? []) as string[]) {
    try {
      await cancelSubscription(old, 'Switched to another Hogarli plan');
      await syncPayPal(await getPayPalSubscription(old));
    } catch (e) {
      console.error('paypal: could not cancel the old subscription', old, (e as Error).message);
    }
  }
  return mapSubscription(d.row as Row);
}

/** Бонусне просування з тарифу. */
export async function spendCredit(kind: string, targetId: string, product: string, days: number) {
  const { data, error } = await (await supabaseServer())
    .rpc('billing_use_credit', { p_kind: kind, p_target: targetId, p_product: product, p_days: days });
  if (error) fail(error);
  return data as Row;
}

/* ---------- адмін ---------- */

export async function adminSubscriptions(): Promise<Subscription[]> {
  const client = await supabaseServer();
  const { data, error } = await client.from('billing_subscriptions').select('*')
    .order('created_at', { ascending: false }).limit(500);
  if (error) fail(error);
  const rows = (data ?? []) as Row[];
  const ids = (k: SubjectKind) => [...new Set(rows.filter((r) => r.subject_kind === k).map((r) => r.subject_id as string))];
  const [ag, pr] = await Promise.all([
    ids('agency').length ? client.from('agencies').select('id, name').in('id', ids('agency')) : Promise.resolve({ data: [] as Row[] }),
    ids('agent').length ? client.from('profiles').select('id, name').in('id', ids('agent')) : Promise.resolve({ data: [] as Row[] }),
  ]);
  const name = new Map([...(ag.data ?? []), ...(pr.data ?? [])].map((r: Row) => [r.id as string, r.name as string]));
  return rows.map((r) => mapSubscription({ ...r, subject_name: name.get(r.subject_id) ?? '' }));
}

export async function settings(): Promise<{ enforce: boolean; graceDays: number }> {
  const { data, error } = await (await supabaseServer()).rpc('billing_settings');
  if (error) fail(error);
  return { enforce: !!(data as Row)?.enforce, graceDays: Number((data as Row)?.graceDays) || 0 };
}

export async function setEnforce(on: boolean) {
  const { error } = await (await supabaseServer()).rpc('billing_set_enforce', { p_enforce: on });
  if (error) fail(error);
}

export async function grant(kind: SubjectKind, id: string, planId: string, until: string, note: string) {
  const { data, error } = await (await supabaseServer())
    .rpc('billing_grant', { p_kind: kind, p_id: id, p_plan: planId, p_until: until, p_note: note });
  if (error) fail(error);
  return mapSubscription(data as Row);
}

export async function revoke(id: string) {
  const { error } = await (await supabaseServer()).rpc('billing_revoke', { p_id: id });
  if (error) fail(error);
}

export async function savePlan(p: Plan) {
  const { error } = await (await supabaseServer()).from('billing_plans').update({
    name: p.name, blurb: p.blurb, price_month_cents: p.priceMonthCents, price_year_cents: p.priceYearCents,
    max_listings: p.maxListings, max_developments: p.maxDevelopments, max_seats: p.maxSeats,
    credits: p.credits, trial_days: p.trialDays, active: p.active,
  }).eq('id', p.id);
  if (error) fail(error);
}

/** Для вибору акаунта, якому адмін видає тариф. */
export async function grantTargets(): Promise<{ kind: SubjectKind; id: string; name: string }[]> {
  const client = await supabaseServer();
  const [ag, pr] = await Promise.all([
    client.from('agencies').select('id, name').order('name').limit(500),
    client.from('profiles').select('id, name, agency_id, role').eq('role', 'agent').is('agency_id', null).order('name').limit(500),
  ]);
  return [
    ...(ag.data ?? []).map((r: Row) => ({ kind: 'agency' as const, id: r.id, name: r.name })),
    ...(pr.data ?? []).map((r: Row) => ({ kind: 'agent' as const, id: r.id, name: r.name })),
  ];
}

/* ---------- винятки з лімітів (міграція 0080) ---------- */

export type OverrideRow = BillingOverride & { kind: SubjectKind; id: string; name: string; note: string; updatedAt: string };

/** Акаунти з винятком: «без лімітів» або докуплені місця. Порожні рядки (знятий виняток) не показуємо. */
export async function adminOverrides(): Promise<OverrideRow[]> {
  const client = await supabaseServer();
  const { data, error } = await client.from('billing_overrides').select('*').order('updated_at', { ascending: false });
  if (error) {
    if (missing(error)) return [];
    fail(error);
  }
  const rows = ((data ?? []) as Row[]).filter((r) => r.unlimited || r.extra_listings || r.extra_developments || r.extra_seats);
  const ids = (k: SubjectKind) => [...new Set(rows.filter((r) => r.subject_kind === k).map((r) => r.subject_id as string))];
  const [ag, pr] = await Promise.all([
    ids('agency').length ? client.from('agencies').select('id, name').in('id', ids('agency')) : Promise.resolve({ data: [] as Row[] }),
    ids('agent').length ? client.from('profiles').select('id, name').in('id', ids('agent')) : Promise.resolve({ data: [] as Row[] }),
  ]);
  const name = new Map([...(ag.data ?? []), ...(pr.data ?? [])].map((r: Row) => [r.id as string, r.name as string]));
  return rows.map((r) => ({
    kind: r.subject_kind, id: r.subject_id, name: name.get(r.subject_id) ?? '',
    unlimited: !!r.unlimited, listings: r.extra_listings ?? 0, developments: r.extra_developments ?? 0, seats: r.extra_seats ?? 0,
    note: r.note ?? '', updatedAt: r.updated_at,
  }));
}

export async function setOverride(kind: SubjectKind, id: string, o: BillingOverride, note: string) {
  const { error } = await (await supabaseServer()).rpc('billing_set_override', {
    p_kind: kind, p_id: id, p_unlimited: o.unlimited, p_listings: o.listings,
    p_developments: o.developments, p_seats: o.seats, p_note: note,
  });
  if (error) fail(error);
}

export async function clearOverride(kind: SubjectKind, id: string) {
  const { error } = await (await supabaseServer()).rpc('billing_clear_override', { p_kind: kind, p_id: id });
  if (error) fail(error);
}

/** Новые оплаты — только за 3 месяца или за год (SALE_INTERVALS); помесячно больше не продаём. */
export const intervalOf = (v: unknown): BillingInterval => (v === 'year' ? 'year' : 'quarter');

/* ---------- промокоди (міграція 0095) ---------- */

/** Усі коди з кількістю використань — для адмінки. Без міграції — порожній список. */
export async function adminPromoCodes(): Promise<PromoCode[] | null> {
  const client = await supabaseServer();
  const { data, error } = await client.from('billing_promo_codes').select('*').order('created_at', { ascending: false });
  if (error) {
    if (missing(error)) return null;
    fail(error);
  }
  const { data: used } = await client.from('billing_promo_redemptions').select('code');
  const uses = new Map<string, number>();
  for (const r of (used ?? []) as Row[]) uses.set(r.code, (uses.get(r.code) ?? 0) + 1);
  return ((data ?? []) as Row[]).map((r) => ({
    code: r.code, planId: r.plan_id, days: r.days, audience: r.audience, maxUses: r.max_uses ?? null,
    expiresAt: r.expires_at ?? null, active: r.active !== false, note: r.note ?? '', uses: uses.get(r.code) ?? 0, createdAt: r.created_at,
  }));
}

export async function savePromoCode(p: Omit<PromoCode, 'uses' | 'createdAt'>, isNew: boolean, by: string) {
  const row = {
    code: p.code, plan_id: p.planId, days: p.days, audience: p.audience, max_uses: p.maxUses,
    expires_at: p.expiresAt, active: p.active, note: p.note, updated_at: new Date().toISOString(),
  };
  const client = await supabaseServer();
  const { error } = isNew
    ? await client.from('billing_promo_codes').insert({ ...row, created_by: by })
    : await client.from('billing_promo_codes').update(row).eq('code', p.code);
  if (error) {
    if (error.code === '23505') throw new Error('This code already exists');
    if (missing(error)) throw new BillingUnavailable('Run migration 0095 to turn on promo codes');
    fail(error);
  }
}

export async function deletePromoCode(code: string) {
  const { error } = await (await supabaseServer()).from('billing_promo_codes').delete().eq('code', code);
  if (error) fail(error);
}

/** Ввести промокод від імені акаунта, яким людина керує. */
export async function redeemPromo(kind: SubjectKind, id: string, code: string) {
  const { data, error } = await (await supabaseServer()).rpc('billing_redeem_promo', { p_kind: kind, p_id: id, p_code: code });
  if (error) {
    if (missing(error)) throw new BillingUnavailable('Promo codes are not turned on yet');
    throw new Error(error.message);
  }
  return mapSubscription(data as Row);
}
