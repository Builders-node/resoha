/** Типи й дрібниці тарифів (міграція 0072), потрібні і серверу, і браузеру. */
import type { PromoKind, PromoProduct } from './promoShared';

export type PlanAudience = 'free' | 'agency' | 'developer';
export type SubjectKind = 'agency' | 'agent';
/**
 * Период оплаты. Помесячной оплаты в продаже нет (решение Edward 10.12.2026): платят за 3 месяца или за год.
 * 'month' остаётся для подписок, оформленных раньше.
 */
export type BillingInterval = 'month' | 'quarter' | 'year';
/** Что показываем в переключателе периода — по порядку. */
export const SALE_INTERVALS: BillingInterval[] = ['quarter', 'year'];
/** Скидка за оплату 3 месяцев сразу, % от трёх помесячных цен. */
export const QUARTER_OFF_PCT = 0;
/** Цена тарифа за период (без учёта числа проектов). */
export function periodCents(p: Pick<Plan, 'priceMonthCents' | 'priceYearCents'>, interval: BillingInterval): number {
  if (interval === 'year') return p.priceYearCents;
  if (interval === 'quarter') return Math.round(p.priceMonthCents * 3 * (1 - QUARTER_OFF_PCT / 100));
  return p.priceMonthCents;
}
/** Сколько месяцев в периоде — для «в месяц выходит …». */
export const PERIOD_MONTHS: Record<BillingInterval, number> = { month: 1, quarter: 3, year: 12 };

/** Бонусне просування на кожен місяць підписки. */
export type PlanCredit = { product: PromoProduct; kind: PromoKind; days: number; count: number };

export type Plan = {
  id: string; audience: PlanAudience; name: string; blurb: string;
  priceMonthCents: number; priceYearCents: number; currency: string;
  /** null — без ліміту */
  maxListings: number | null; maxDevelopments: number | null; maxSeats: number | null;
  credits: PlanCredit[]; trialDays: number; sort: number; active: boolean;
  /** ціна за кожен ЖК (тарифи забудовника, міграція 0076) */
  perDevelopment: boolean;
  /** API для PMS / CRM (міграція 0102) */
  api?: boolean;
};

export type SubStatus = 'trialing' | 'active' | 'past_due' | 'unpaid' | 'canceled' | 'incomplete' | 'incomplete_expired' | 'paused';

export type Subscription = {
  id: string; subjectKind: SubjectKind; subjectId: string; subjectName?: string;
  planId: string; interval: BillingInterval | 'manual'; status: SubStatus;
  priceCents: number; currency: string;
  periodStart: string | null; periodEnd: string | null; trialEnd: string | null;
  cancelAtPeriodEnd: boolean; canceledAt: string | null;
  manual: boolean; note: string; stripeSubscription: string; createdAt: string;
  /** хто списує гроші (міграція 0096); stripeSubscription — id підписки в нього */
  provider: PaymentProvider;
};

/** Промокод на тариф (міграція 0095): ручний тариф на `days` днів без картки. */
export type PromoCode = {
  code: string; planId: string; days: number; audience: 'any' | SubjectKind; maxUses: number | null;
  expiresAt: string | null; active: boolean; note: string; uses: number; createdAt: string;
};
/** Код: латиниця, цифри, дефіс, 3–32 символи, великими. */
export const normalizePromo = (v: unknown) => String(v ?? '').trim().toUpperCase().replace(/\s+/g, '');
export const PROMO_CODE_RE = /^[A-Z0-9-]{3,32}$/;
export type PaymentProvider = 'stripe' | 'paypal';

export type Usage = { listings: number; developments: number; seats: number };
export type LimitKey = keyof Usage;

/** Виняток від адміна (міграція 0080): «без лімітів» або докуплені місця понад тариф. */
export type BillingOverride = { unlimited: boolean; listings: number; developments: number; seats: number };
export const NO_OVERRIDE: BillingOverride = { unlimited: false, listings: 0, developments: 0, seats: 0 };

/**
 * «Unlimited publishing» — лише оголошення без ліміту; проєкти й команда лишаються за тарифом.
 * Без нової колонки: це extra_listings = 10000 (максимум, який дозволяє база, міграція 0080).
 */
export const UNLIMITED_LISTINGS = 10000;
export const unlimitedListings = (o: BillingOverride) => o.unlimited || o.listings >= UNLIMITED_LISTINGS;

export type BillingOverview = {
  subject: { kind: SubjectKind; id: string; name: string };
  plan: Plan; subscription: Subscription | null; usage: Usage;
  credits: (PlanCredit & { used: number })[];
  enforce: boolean; canManage: boolean; hadTrial: boolean; hasCustomer: boolean;
  override: BillingOverride;
  /** Збережене понад ліміт, що чекає тарифу */
  waiting: { listings: number; developments: number };
};

/** Ціна разового «+1 місця» понад тариф, поки воно ставиться вручну (оплата — через нас). */
export const ADDON_SLOT_CENTS = 1900;

const MAX_KEY: Record<LimitKey, 'maxListings' | 'maxDevelopments' | 'maxSeats'> = {
  listings: 'maxListings', developments: 'maxDevelopments', seats: 'maxSeats',
};

/** Скільки можна з урахуванням винятку; null — без ліміту. */
export function limitOf(o: Pick<BillingOverview, 'plan' | 'override'>, what: LimitKey): number | null {
  if (o.override.unlimited) return null;
  if (what === 'listings' && unlimitedListings(o.override)) return null;
  const max = o.plan[MAX_KEY[what]];
  return max == null ? null : max + (o.override[what] || 0);
}

/** Що понад ліміт зараз (used > max) — для банера. */
export function overLimits(o: Pick<BillingOverview, 'plan' | 'override' | 'usage'>): { what: LimitKey; used: number; max: number }[] {
  return (['developments', 'listings', 'seats'] as LimitKey[]).flatMap((what) => {
    const max = limitOf(o, what);
    return max != null && o.usage[what] > max ? [{ what, used: o.usage[what], max }] : [];
  });
}

/** Чи вміститься ще один обʼєкт цього виду. */
export const hasRoom = (o: Pick<BillingOverview, 'plan' | 'override' | 'usage'>, what: LimitKey) => {
  const max = limitOf(o, what);
  return max == null || o.usage[what] < max;
};

/**
 * Найменший тариф, де вміститься все, що є, і ще один обʼєкт того виду, що вперся.
 * Тарифи «за проєкт» ЖК не обмежують. Лінійку беремо з поточного тарифу або з кабінету.
 */
export function fittingPlan(plans: Plan[], o: Pick<BillingOverview, 'plan' | 'usage'>, audience: Exclude<PlanAudience, 'free'>, what?: LimitKey): Plan | null {
  const need = (k: LimitKey) => o.usage[k] + (k === what ? 1 : 0);
  const fits = (p: Plan) => (['listings', 'developments', 'seats'] as LimitKey[])
    .every((k) => p[MAX_KEY[k]] == null || (p[MAX_KEY[k]] as number) >= need(k));
  const line = o.plan.audience === 'free' ? audience : o.plan.audience;
  const pool = plans.filter((p) => p.active && p.audience !== 'free' && p.id !== o.plan.id).sort((a, b) => a.sort - b.sort);
  return pool.find((p) => p.audience === line && fits(p)) ?? pool.find(fits) ?? null;
}

export const LIMIT_NOUN: Record<LimitKey, [string, string]> = {
  listings: ['published listing', 'published listings'],
  developments: ['project', 'projects'],
  seats: ['team member', 'team members'],
};

export type Invoice = {
  id: string; number: string; date: string; amountCents: number; currency: string; status: string;
  url: string; pdf: string;
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;

const num = (v: unknown) => (v == null ? null : Number(v));

export const mapPlan = (r: Row): Plan => ({
  id: r.id, audience: r.audience, name: r.name, blurb: r.blurb ?? '',
  priceMonthCents: r.price_month_cents ?? 0, priceYearCents: r.price_year_cents ?? 0, currency: r.currency ?? 'usd',
  maxListings: num(r.max_listings), maxDevelopments: num(r.max_developments), maxSeats: num(r.max_seats),
  credits: Array.isArray(r.credits) ? r.credits.map((c: Row) => ({
    product: c.product, kind: c.kind, days: Number(c.days) || 1, count: Number(c.count) || 0,
  })) : [],
  trialDays: r.trial_days ?? 0, sort: r.sort ?? 0, active: r.active !== false,
  perDevelopment: !!r.per_development,
  api: r.api == null ? undefined : !!r.api,
});

export const mapSubscription = (r: Row): Subscription => ({
  id: r.id, subjectKind: r.subject_kind, subjectId: r.subject_id, subjectName: r.subject_name,
  planId: r.plan_id, interval: r.billing_interval, status: r.status,
  priceCents: r.price_cents ?? 0, currency: r.currency ?? 'usd',
  periodStart: r.current_period_start, periodEnd: r.current_period_end, trialEnd: r.trial_end,
  cancelAtPeriodEnd: !!r.cancel_at_period_end, canceledAt: r.canceled_at,
  manual: !!r.manual, note: r.note ?? '', stripeSubscription: r.stripe_subscription ?? '', createdAt: r.created_at,
  provider: r.provider === 'paypal' ? 'paypal' : 'stripe',
});

/** Ціна за місяць при оплаті за рік — щоб порівнювати з помісячною. */
/** «В месяц выходит …» — целыми долларами. */
export const perMonth = (p: Pick<Plan, 'priceMonthCents' | 'priceYearCents'>, interval: BillingInterval) =>
  Math.round(periodCents(p, interval) / PERIOD_MONTHS[interval] / 100) * 100;

/** Подпись периода для «$447 / 3 months» (ключ перевода). */
export const PERIOD_LABEL: Record<BillingInterval, string> = { month: 'month', quarter: '3 months', year: 'year' };

/** З якого ЖК діє знижка і яка вона — для тарифів «за проєкт». */
export const PROJECT_DISCOUNT_FROM = 3;
export const PROJECT_DISCOUNT_PCT = 20;

/**
 * Сума підписки за період. Тариф «за проєкт» множиться на кількість ЖК (щонайменше 1),
 * а кожен ЖК, починаючи з третього, дешевший на 20%.
 */
export function planTotalCents(p: Plan, interval: BillingInterval, projects: number): number {
  const unit = periodCents(p, interval);
  if (!p.perDevelopment) return unit;
  const n = Math.max(1, Math.floor(projects) || 0);
  const full = Math.min(n, PROJECT_DISCOUNT_FROM - 1);
  const discounted = n - full;
  return Math.round(unit * full + unit * (1 - PROJECT_DISCOUNT_PCT / 100) * discounted);
}

/** Насколько год дешевле четырёх оплат по 3 месяца, %. */
export const yearSavingPct = (p: Plan) => {
  const q = periodCents(p, 'quarter') * 4;
  return q && p.priceYearCents ? Math.max(0, Math.round((1 - p.priceYearCents / q) * 100)) : 0;
};

export const limitLabel = (n: number | null) => (n == null ? 'Unlimited' : String(n));

export const STATUS_LABEL: Record<SubStatus, string> = {
  trialing: 'Free trial', active: 'Active', past_due: 'Payment failed', unpaid: 'Unpaid', canceled: 'Cancelled',
  incomplete: 'Awaiting payment', incomplete_expired: 'Expired', paused: 'Paused',
};

/** Тарифи з API, поки в базі немає колонки api (міграція 0102) */
export const API_PLAN_IDS = ['agency_business', 'developer', 'developer_plus', 'developer_ventas'];
export const planHasApi = (p: Pick<Plan, 'id' | 'api'>) => p.api ?? API_PLAN_IDS.includes(p.id);
