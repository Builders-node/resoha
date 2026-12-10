import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Stripe Checkout без SDK: нам потрібні три виклики — створити сесію оплати,
 * прочитати її після повернення і перевірити підпис вебхука. Ключі — у змінних оточення:
 *  STRIPE_SECRET_KEY      — sk_test_… або sk_live_…
 *  STRIPE_WEBHOOK_SECRET  — whsec_… (необовʼязково: без нього оплату підтверджує повернення зі Stripe)
 * Без STRIPE_SECRET_KEY просування працює як заявка: адмін позначає її оплаченою вручну.
 */

const API = 'https://api.stripe.com/v1';

export const stripeEnabled = () => Boolean(process.env.STRIPE_SECRET_KEY);
export const stripeTestMode = () => (process.env.STRIPE_SECRET_KEY ?? '').startsWith('sk_test_');

export type CheckoutSession = {
  id: string;
  url: string | null;
  payment_status: 'paid' | 'unpaid' | 'no_payment_required';
  status: 'open' | 'complete' | 'expired';
  amount_total: number | null;
  currency: string | null;
  payment_intent: string | null;
  metadata: Record<string, string>;
};

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${process.env.STRIPE_SECRET_KEY}`,
      'Content-Type': 'application/x-www-form-urlencoded',
      ...init.headers,
    },
    cache: 'no-store',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error?.message ?? `Stripe error ${res.status}`);
  return data as T;
}

export async function createCheckout(opts: {
  campaignId: string; name: string; description: string; amountCents: number; currency: string;
  email?: string; successUrl: string; cancelUrl: string;
}): Promise<CheckoutSession> {
  const form = new URLSearchParams({
    mode: 'payment',
    success_url: opts.successUrl,
    cancel_url: opts.cancelUrl,
    client_reference_id: opts.campaignId,
    'metadata[campaign_id]': opts.campaignId,
    'payment_intent_data[metadata][campaign_id]': opts.campaignId,
    'line_items[0][quantity]': '1',
    'line_items[0][price_data][currency]': opts.currency,
    'line_items[0][price_data][unit_amount]': String(opts.amountCents),
    'line_items[0][price_data][product_data][name]': opts.name.slice(0, 250),
    'line_items[0][price_data][product_data][description]': opts.description.slice(0, 500),
  });
  if (opts.email) form.set('customer_email', opts.email);
  return call<CheckoutSession>('/checkout/sessions', { method: 'POST', body: form });
}

export const getCheckout = (id: string) =>
  call<CheckoutSession>(`/checkout/sessions/${encodeURIComponent(id)}`);

/** Перевірка заголовка Stripe-Signature: t=…,v1=… — HMAC-SHA256 від "t.payload". */
export function verifyWebhook(payload: string, header: string | null, toleranceSec = 300): boolean {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret || !header) return false;
  const parts = header.split(',').map((p) => p.split('=') as [string, string]);
  const t = parts.find(([k]) => k === 't')?.[1];
  const sigs = parts.filter(([k]) => k === 'v1').map(([, v]) => v);
  if (!t || sigs.length === 0) return false;
  if (Math.abs(Date.now() / 1000 - Number(t)) > toleranceSec) return false;
  const expected = createHmac('sha256', secret).update(`${t}.${payload}`).digest();
  return sigs.some((s) => {
    const got = Buffer.from(s, 'hex');
    return got.length === expected.length && timingSafeEqual(got, expected);
  });
}

/* ---------- повернення й чеки (міграція 0060) ---------- */

export type Refund = { id: string; amount: number; status: string; payment_intent: string | null };
export type Charge = {
  id: string; payment_intent: string | null; amount: number; amount_refunded: number;
  refunded: boolean; receipt_url: string | null;
};

/**
 * Повернути платіж повністю. Ключ ідемпотентності — id кампанії: подвійний клік
 * чи повтор після збою не поверне гроші двічі.
 */
export async function createRefund(paymentIntent: string, idempotencyKey: string) {
  return call<Refund>('/refunds', {
    method: 'POST',
    body: new URLSearchParams({
      payment_intent: paymentIntent, reason: 'requested_by_customer', 'metadata[campaign_id]': idempotencyKey,
    }),
    headers: { 'Idempotency-Key': `refund-${idempotencyKey}` },
  });
}

/** Платіж разом з останнім списанням — звідти беремо посилання на чек Stripe. */
export const getPaymentIntent = (id: string) =>
  call<{ id: string; status: string; latest_charge: Charge | null }>(
    `/payment_intents/${encodeURIComponent(id)}?expand[]=latest_charge`,
  );

/** pay_ref кампанії — це payment_intent (pi_…), а зрідка лише сесія Checkout (cs_…). */
export async function paymentIntentOf(ref: string): Promise<string | null> {
  if (ref.startsWith('pi_')) return ref;
  if (ref.startsWith('cs_')) return (await getCheckout(ref)).payment_intent;
  return null;
}

/* ---------- підписки, Stripe Billing (міграція 0072) ---------- */

export type BillingInterval = 'month' | 'quarter' | 'year';
/** В Stripe «3 месяца» — это month × 3. */
const stripeRecurring = (i: BillingInterval) => (i === 'quarter' ? { interval: 'month', count: '3' } : { interval: i, count: '1' });

/** Те з підписки Stripe, що ми зберігаємо. Новіші версії API тримають період у позиції, старіші — у самій підписці. */
export type StripeSubscription = {
  id: string; status: string; customer: string; metadata: Record<string, string>;
  cancel_at_period_end: boolean; canceled_at: number | null; trial_end: number | null;
  current_period_start?: number; current_period_end?: number;
  items: { data: {
    id: string; current_period_start?: number; current_period_end?: number;
    price: { unit_amount: number | null; currency: string; recurring: { interval: string; interval_count?: number } | null };
  }[] };
};

export type StripeInvoice = {
  id: string; number: string | null; created: number; amount_paid: number; amount_due: number; currency: string;
  status: string | null; hosted_invoice_url: string | null; invoice_pdf: string | null;
};

/** Продукт для тарифу: створюємо раз, далі ціна задається в кожній оплаті (price_data), тож каталог у Stripe вести не треба. */
export const createProduct = (name: string, planId: string) =>
  call<{ id: string }>('/products', {
    method: 'POST',
    body: new URLSearchParams({ name: name.slice(0, 250), 'metadata[plan_id]': planId }),
    headers: { 'Idempotency-Key': `product-${planId}-${name}`.slice(0, 255) },
  });

export async function createSubscriptionCheckout(opts: {
  product: string; priceCents: number; currency: string; interval: BillingInterval;
  metadata: Record<string, string>; trialDays: number;
  customer?: string; email?: string; successUrl: string; cancelUrl: string;
}): Promise<CheckoutSession> {
  const form = new URLSearchParams({
    mode: 'subscription',
    success_url: opts.successUrl,
    cancel_url: opts.cancelUrl,
    allow_promotion_codes: 'true',
    'line_items[0][quantity]': '1',
    'line_items[0][price_data][currency]': opts.currency,
    'line_items[0][price_data][unit_amount]': String(opts.priceCents),
    'line_items[0][price_data][product]': opts.product,
    'line_items[0][price_data][recurring][interval]': stripeRecurring(opts.interval).interval,
    'line_items[0][price_data][recurring][interval_count]': stripeRecurring(opts.interval).count,
  });
  for (const [k, v] of Object.entries(opts.metadata)) {
    form.set(`metadata[${k}]`, v);
    form.set(`subscription_data[metadata][${k}]`, v);
  }
  if (opts.trialDays > 0) {
    form.set('subscription_data[trial_period_days]', String(opts.trialDays));
    // триал без картки: Stripe не просить її на старті; не додав картку до кінця триалу — підписка
    // скасовується, і акаунт тихо повертається на Free (нічого не списуємо без згоди)
    form.set('payment_method_collection', 'if_required');
    form.set('subscription_data[trial_settings][end_behavior][missing_payment_method]', 'cancel');
  }
  if (opts.customer) form.set('customer', opts.customer);
  else if (opts.email) form.set('customer_email', opts.email);
  return call<CheckoutSession>('/checkout/sessions', { method: 'POST', body: form });
}

/** Сесія Checkout разом із підпискою — після повернення зі Stripe. */
export const getCheckoutWithSubscription = (id: string) =>
  call<CheckoutSession & { mode: string; subscription: StripeSubscription | string | null }>(
    `/checkout/sessions/${encodeURIComponent(id)}?expand[]=subscription`,
  );

export const getSubscription = (id: string) =>
  call<StripeSubscription>(`/subscriptions/${encodeURIComponent(id)}`);

/** Інший тариф чи інший період оплати: різницю Stripe порахує пропорційно. */
export function changeSubscriptionPrice(sub: { id: string; item: string }, opts: {
  product: string; priceCents: number; currency: string; interval: BillingInterval; metadata: Record<string, string>;
}) {
  const form = new URLSearchParams({
    'items[0][id]': sub.item,
    'items[0][price_data][currency]': opts.currency,
    'items[0][price_data][unit_amount]': String(opts.priceCents),
    'items[0][price_data][product]': opts.product,
    'items[0][price_data][recurring][interval]': stripeRecurring(opts.interval).interval,
    'items[0][price_data][recurring][interval_count]': stripeRecurring(opts.interval).count,
    proration_behavior: 'create_prorations',
    cancel_at_period_end: 'false',
  });
  for (const [k, v] of Object.entries(opts.metadata)) form.set(`metadata[${k}]`, v);
  return call<StripeSubscription>(`/subscriptions/${encodeURIComponent(sub.id)}`, { method: 'POST', body: form });
}

/** Скасувати наприкінці оплаченого періоду (або передумати). */
export const setCancelAtPeriodEnd = (id: string, cancel: boolean) =>
  call<StripeSubscription>(`/subscriptions/${encodeURIComponent(id)}`, {
    method: 'POST', body: new URLSearchParams({ cancel_at_period_end: String(cancel) }),
  });

/** Портал Stripe: картка, рахунки, адреса. Вмикається раз у Stripe → Settings → Billing → Customer portal. */
export const createPortalSession = (customer: string, returnUrl: string) =>
  call<{ url: string }>('/billing_portal/sessions', {
    method: 'POST', body: new URLSearchParams({ customer, return_url: returnUrl }),
  });

export const listInvoices = (customer: string, limit = 24) =>
  call<{ data: StripeInvoice[] }>(`/invoices?customer=${encodeURIComponent(customer)}&limit=${limit}`);
