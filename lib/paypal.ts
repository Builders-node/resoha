/**
 * PayPal Subscriptions без SDK — той самий підхід і той самий акаунт PayPal, що в EverySub
 * (backend/supabase/functions/api/lib/paypal.ts там). Ключі — у змінних оточення:
 *  PAYPAL_CLIENT_ID, PAYPAL_CLIENT_SECRET — REST-застосунок у developer.paypal.com
 *  PAYPAL_ENV         — live (за замовчуванням) або sandbox
 *  PAYPAL_WEBHOOK_ID  — id вебхука https://<домен>/api/billing/paypal/webhook у тому ж застосунку
 * Без ключів кнопки PayPal просто немає.
 */

export type PayPalEnv = 'live' | 'sandbox';

export function paypalConfig() {
  const env: PayPalEnv = (process.env.PAYPAL_ENV ?? 'live').trim() === 'sandbox' ? 'sandbox' : 'live';
  return {
    env,
    clientId: process.env.PAYPAL_CLIENT_ID ?? '',
    secret: process.env.PAYPAL_CLIENT_SECRET ?? '',
    webhookId: process.env.PAYPAL_WEBHOOK_ID ?? '',
    base: env === 'sandbox' ? 'https://api-m.sandbox.paypal.com' : 'https://api-m.paypal.com',
  };
}

export const paypalEnabled = () => {
  const c = paypalConfig();
  return Boolean(c.clientId && c.secret);
};

/** Перевірка налаштувань без секретів: чи задані ключі, яке середовище, чи PayPal пускає з ними. */
export async function paypalHealth() {
  const c = paypalConfig();
  const out = { enabled: paypalEnabled(), env: c.env, webhook: Boolean(c.webhookId), auth: false };
  if (out.enabled) out.auth = await token().then(() => true, () => false);
  return out;
}

let cached: { token: string; until: number; key: string } | null = null;

async function token(): Promise<string> {
  const c = paypalConfig();
  if (!c.clientId || !c.secret) throw new Error('PayPal is not set up');
  if (cached && cached.key === c.clientId && cached.until > Date.now() + 60_000) return cached.token;
  const res = await fetch(`${c.base}/v1/oauth2/token`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${Buffer.from(`${c.clientId}:${c.secret}`).toString('base64')}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: 'grant_type=client_credentials',
    cache: 'no-store',
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok || !j.access_token) throw new Error('PayPal sign-in failed');
  cached = { token: j.access_token, until: Date.now() + (Number(j.expires_in) || 300) * 1000, key: c.clientId };
  return cached.token;
}

async function call<T>(path: string, init: { method?: string; body?: unknown; requestId?: string } = {}): Promise<T> {
  const c = paypalConfig();
  const res = await fetch(`${c.base}${path}`, {
    method: init.method ?? 'GET',
    headers: {
      Authorization: `Bearer ${await token()}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
      ...(init.requestId ? { 'PayPal-Request-Id': init.requestId.slice(0, 108) } : {}),
    },
    ...(init.body !== undefined ? { body: JSON.stringify(init.body) } : {}),
    cache: 'no-store',
  });
  if (res.status === 204) return {} as T;
  const j = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.error(`[paypal] ${init.method ?? 'GET'} ${path} → ${res.status}`, JSON.stringify(j).slice(0, 500));
    throw new Error(j?.details?.[0]?.description || j?.message || `PayPal error ${res.status}`);
  }
  return j as T;
}

const money = (cents: number) => (cents / 100).toFixed(2);

/** Продукт і план PayPal для тарифу з цією ціною. Ціна інша — план інший (PayPal не бере ціну в самій оплаті). */
export async function createBillingPlan(opts: {
  planId: string; name: string; priceCents: number; currency: string; interval: 'month' | 'quarter' | 'year';
}): Promise<{ product: string; plan: string }> {
  const { env } = paypalConfig();
  const currency = opts.currency.toUpperCase();
  const product = await call<{ id: string }>('/v1/catalogs/products', {
    method: 'POST',
    requestId: `hogarli-prod-${opts.planId}-${env}`,
    body: { name: `Hogarli ${opts.name}`.slice(0, 127), type: 'SERVICE', category: 'SOFTWARE' },
  });
  const plan = await call<{ id: string }>('/v1/billing/plans', {
    method: 'POST',
    requestId: `hogarli-plan-${opts.planId}-${env}-${opts.priceCents}-${currency}-${opts.interval}`,
    body: {
      product_id: product.id,
      name: `Hogarli ${opts.name} · ${opts.interval === 'year' ? 'yearly' : opts.interval === 'quarter' ? 'every 3 months' : 'monthly'}`.slice(0, 127),
      status: 'ACTIVE',
      billing_cycles: [{
        frequency: { interval_unit: opts.interval === 'year' ? 'YEAR' : 'MONTH', interval_count: opts.interval === 'quarter' ? 3 : 1 },
        tenure_type: 'REGULAR',
        sequence: 1,
        total_cycles: 0, // до скасування
        pricing_scheme: { fixed_price: { value: money(opts.priceCents), currency_code: currency } },
      }],
      payment_preferences: { auto_bill_outstanding: true, payment_failure_threshold: 2 },
    },
  });
  return { product: product.id, plan: plan.id };
}

export type PayPalSubscription = {
  id: string;
  status: 'APPROVAL_PENDING' | 'APPROVED' | 'ACTIVE' | 'SUSPENDED' | 'CANCELLED' | 'EXPIRED';
  plan_id: string;
  custom_id?: string;
  start_time?: string;
  status_update_time?: string;
  billing_info?: {
    next_billing_time?: string;
    failed_payments_count?: number;
    last_payment?: { amount?: { value: string; currency_code: string }; time?: string };
  };
  links?: { href: string; rel: string }[];
};

/**
 * Нова підписка. Покупець погоджує її на сайті PayPal за посиланням approve і повертається на returnUrl.
 * startTime у майбутньому — перше списання тоді (пробний період, що вже йде).
 */
export async function createSubscription(opts: {
  plan: string; customId: string; returnUrl: string; cancelUrl: string; startTime?: string; email?: string;
}): Promise<{ id: string; approveUrl: string }> {
  const sub = await call<PayPalSubscription>('/v1/billing/subscriptions', {
    method: 'POST',
    body: {
      plan_id: opts.plan,
      custom_id: opts.customId.slice(0, 127),
      ...(opts.startTime ? { start_time: opts.startTime } : {}),
      ...(opts.email ? { subscriber: { email_address: opts.email } } : {}),
      application_context: {
        brand_name: 'Hogarli',
        shipping_preference: 'NO_SHIPPING',
        user_action: 'SUBSCRIBE_NOW',
        return_url: opts.returnUrl,
        cancel_url: opts.cancelUrl,
      },
    },
  });
  const approveUrl = sub.links?.find((l) => l.rel === 'approve')?.href;
  if (!approveUrl) throw new Error('PayPal did not return a payment link');
  return { id: sub.id, approveUrl };
}

export const getSubscription = (id: string) =>
  call<PayPalSubscription>(`/v1/billing/subscriptions/${encodeURIComponent(id)}`);

/** Скасувати: PayPal більше не списує; оплачений період ми дочитуємо до кінця. */
export const cancelSubscription = (id: string, reason: string) =>
  call(`/v1/billing/subscriptions/${encodeURIComponent(id)}/cancel`, { method: 'POST', body: { reason: reason.slice(0, 127) } });

/** Вебхук перевіряє сам PayPal. Навіть після цього рішення беремо з перечитаної підписки, а не з тіла події. */
export async function verifyWebhook(headers: Headers, event: unknown): Promise<boolean> {
  const { webhookId } = paypalConfig();
  if (!webhookId) return false;
  const res = await call<{ verification_status?: string }>('/v1/notifications/verify-webhook-signature', {
    method: 'POST',
    body: {
      auth_algo: headers.get('paypal-auth-algo'),
      cert_url: headers.get('paypal-cert-url'),
      transmission_id: headers.get('paypal-transmission-id'),
      transmission_sig: headers.get('paypal-transmission-sig'),
      transmission_time: headers.get('paypal-transmission-time'),
      webhook_id: webhookId,
      webhook_event: event,
    },
  }).catch(() => ({ verification_status: 'FAILURE' }));
  return res.verification_status === 'SUCCESS';
}

/* ---------- разові оплати: просування (Orders v2) ---------- */

export type PayPalCapture = { id: string; status: string; custom_id?: string; amount?: { value: string; currency_code: string } };
export type PayPalOrder = {
  id: string;
  status: 'CREATED' | 'SAVED' | 'APPROVED' | 'VOIDED' | 'COMPLETED' | 'PAYER_ACTION_REQUIRED';
  purchase_units?: { custom_id?: string; payments?: { captures?: PayPalCapture[] } }[];
  links?: { href: string; rel: string }[];
};

/** id кампанії з custom_id замовлення («hgpromo:<uuid>»); чужі замовлення (EverySub) — null. */
export const promoIdFromCustom = (custom?: string | null) => /^hgpromo:([0-9a-f-]{36})$/i.exec(custom ?? '')?.[1] ?? null;

/** Замовлення на одну оплату. Покупець платить на сайті PayPal і повертається на returnUrl (?token=<id замовлення>). */
export async function createOrder(opts: {
  customId: string; name: string; description: string; amountCents: number; currency: string; returnUrl: string; cancelUrl: string;
}): Promise<{ id: string; approveUrl: string }> {
  const currency = opts.currency.toUpperCase();
  const value = money(opts.amountCents);
  const order = await call<PayPalOrder>('/v2/checkout/orders', {
    method: 'POST',
    requestId: `hogarli-order-${opts.customId}`,
    body: {
      intent: 'CAPTURE',
      purchase_units: [{
        custom_id: opts.customId.slice(0, 127),
        description: opts.description.slice(0, 127),
        amount: { currency_code: currency, value, breakdown: { item_total: { currency_code: currency, value } } },
        items: [{ name: opts.name.slice(0, 127), quantity: '1', category: 'DIGITAL_GOODS', unit_amount: { currency_code: currency, value } }],
      }],
      payment_source: {
        paypal: {
          experience_context: {
            brand_name: 'Hogarli', shipping_preference: 'NO_SHIPPING', user_action: 'PAY_NOW',
            return_url: opts.returnUrl, cancel_url: opts.cancelUrl,
          },
        },
      },
    },
  });
  const approveUrl = order.links?.find((l) => l.rel === 'payer-action' || l.rel === 'approve')?.href;
  if (!approveUrl) throw new Error('PayPal did not return a payment link');
  return { id: order.id, approveUrl };
}

export const getOrder = (id: string) => call<PayPalOrder>(`/v2/checkout/orders/${encodeURIComponent(id)}`);

/** Списати погоджене замовлення. Повторний виклик для вже списаного — просто перечитуємо його. */
export async function captureOrder(id: string): Promise<PayPalOrder> {
  try {
    return await call<PayPalOrder>(`/v2/checkout/orders/${encodeURIComponent(id)}/capture`, { method: 'POST', body: {}, requestId: `hogarli-capture-${id}` });
  } catch (e) {
    const order = await getOrder(id);
    if (order.status === 'COMPLETED') return order;
    throw e;
  }
}

/** Оплачене списання замовлення (є лише після capture). */
export const completedCapture = (o: PayPalOrder) =>
  o.purchase_units?.[0]?.payments?.captures?.find((c) => c.status === 'COMPLETED') ?? null;

export const refundCapture = (captureId: string, requestId: string) =>
  call<{ id: string; status: string }>(`/v2/payments/captures/${encodeURIComponent(captureId)}/refund`, {
    method: 'POST', body: {}, requestId,
  });
