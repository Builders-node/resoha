import { NextResponse } from 'next/server';
import { currentUser } from '@/lib/session';
import {
  BillingUnavailable, ensurePayPalPlan, ensureProduct, getPlanRow, intervalOf, listPlans, overview, paypalCustomId, planTotalCents,
  redeemPromo, spendCredit, syncPayPal, syncSubscription, type Invoice,
} from '@/lib/billing';
import { cancelSubscription, createSubscription, getSubscription as getPayPalSubscription, paypalConfig, paypalEnabled } from '@/lib/paypal';
import { isPromoProduct, PROMO_KINDS, type PromoKind } from '@/lib/promoShared';
import { normalizePromo } from '@/lib/billingShared';
import {
  changeSubscriptionPrice, createPortalSession, createSubscriptionCheckout, getSubscription, listInvoices, setCancelAtPeriodEnd, stripeEnabled, stripeTestMode,
} from '@/lib/stripe';

/** Вкладка Plan у кабінеті: тариф акаунта, що зайнято, бонуси, тарифи на вибір і рахунки Stripe. */
export async function GET() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: 'Sign in first' }, { status: 401 });
  try {
    const [o, plans] = await Promise.all([overview(user), listPlans()]);
    let invoices: Invoice[] = [];
    if (o.canManage && o.customer && stripeEnabled()) {
      try {
        invoices = (await listInvoices(o.customer)).data
          .filter((i) => i.status !== 'draft')
          .map((i) => ({
            id: i.id, number: i.number ?? '', date: new Date(i.created * 1000).toISOString(),
            amountCents: i.amount_paid || i.amount_due, currency: i.currency, status: i.status ?? '',
            url: i.hosted_invoice_url ?? '', pdf: i.invoice_pdf ?? '',
          }));
      } catch (e) {
        console.error('stripe invoices failed:', (e as Error).message);
      }
    }
    // id клієнта Stripe браузеру не потрібен
    const rest: Partial<typeof o> = { ...o };
    delete rest.customer;
    return NextResponse.json({
      ...rest, plans, invoices,
      // увімкнений PayPal — усі нові оплати йдуть через нього; Stripe лишається для вже оформлених підписок
      payments: paypalEnabled() ? 'paypal' : stripeEnabled() ? (stripeTestMode() ? 'stripe-test' : 'stripe') : 'manual',
      // PayPal — другий спосіб оплати (міграція 0096): той самий акаунт, що в EverySub
      paypal: paypalEnabled() ? paypalConfig().env : null,
    });
  } catch (e) {
    const unavailable = e instanceof BillingUnavailable;
    return NextResponse.json({ error: (e as Error).message, unavailable }, { status: unavailable ? 503 : 500 });
  }
}

type Body =
  | { action: 'checkout' | 'switch'; planId: string; interval: 'quarter' | 'year'; method?: 'stripe' | 'paypal' }
  | { action: 'cancel' | 'resume' | 'portal' }
  | { action: 'credit'; kind: PromoKind; targetId: string; product: string; days: number }
  | { action: 'redeem'; code: string };

/**
 * Оформити тариф (Stripe Checkout або PayPal), змінити його, скасувати наприкінці періоду,
 * відкрити портал Stripe або взяти бонусне просування.
 */
export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: 'Sign in first' }, { status: 401 });
  const body = await req.json().catch(() => ({})) as Body;
  const origin = new URL(req.url).origin;
  const back = `${origin}/agent?tab=plan`;

  try {
    if (body.action === 'credit') {
      if (!PROMO_KINDS.includes(body.kind) || typeof body.targetId !== 'string' || !isPromoProduct(body.product)) {
        return NextResponse.json({ error: 'Pick what to promote' }, { status: 400 });
      }
      const campaign = await spendCredit(body.kind, body.targetId, body.product, Math.round(Number(body.days)) || 1);
      return NextResponse.json({ ok: true, campaignId: campaign.id });
    }

    const o = await overview(user);
    if (!o.canManage) {
      return NextResponse.json({ error: o.subject.kind === 'agency' ? 'Only the agency owner can change the plan' : 'Not allowed' }, { status: 403 });
    }
    // промокод не потребує Stripe: це ручний тариф на N днів
    if (body.action === 'redeem') {
      const s = await redeemPromo(o.subject.kind, o.subject.id, normalizePromo(body.code));
      return NextResponse.json({ ok: true, planId: s.planId, until: s.periodEnd });
    }
    const sub = o.subscription && !o.subscription.manual ? o.subscription : null;
    const viaPayPal = sub ? sub.provider === 'paypal' : paypalEnabled();
    if (viaPayPal ? !paypalEnabled() : !stripeEnabled()) {
      return NextResponse.json({ error: 'Online payments are not set up yet. Write to us and we will switch your plan by hand.' }, { status: 503 });
    }

    if (sub?.provider === 'paypal' && (body.action === 'cancel' || body.action === 'resume')) {
      // PayPal не вміє «передумати»: скасовану підписку відновлюють новою оплатою
      if (body.action === 'resume') {
        return NextResponse.json({ error: 'A cancelled PayPal plan cannot be resumed. Choose the plan again after it ends.' }, { status: 400 });
      }
      await cancelSubscription(sub.stripeSubscription, 'Cancelled on Hogarli');
      await syncPayPal(await getPayPalSubscription(sub.stripeSubscription));
      return NextResponse.json({ ok: true });
    }
    if (sub?.provider === 'paypal' && body.action === 'portal') {
      return NextResponse.json({ url: 'https://www.paypal.com/myaccount/autopay/' });
    }

    if (body.action === 'portal') {
      if (!o.customer) return NextResponse.json({ error: 'No billing account yet' }, { status: 400 });
      const portal = await createPortalSession(o.customer, back);
      return NextResponse.json({ url: portal.url });
    }

    if (body.action === 'cancel' || body.action === 'resume') {
      if (!sub) return NextResponse.json({ error: 'No paid plan to change' }, { status: 400 });
      await syncSubscription(await setCancelAtPeriodEnd(sub.stripeSubscription, body.action === 'cancel'));
      return NextResponse.json({ ok: true });
    }

    if (body.action === 'checkout' || body.action === 'switch') {
      const plan = await getPlanRow(String(body.planId));
      if (!plan || !plan.active || plan.audience === 'free') {
        return NextResponse.json({ error: 'This plan is not available' }, { status: 400 });
      }
      const interval = intervalOf(body.interval);
      // тариф забудовника — за кожен ЖК акаунта (з третього −20%); перерахунок — повторним «switch»
      const projects = Math.max(1, o.usage.developments);
      const priceCents = planTotalCents(plan, interval, projects);
      if (!priceCents) return NextResponse.json({ error: 'This plan has no price for that period' }, { status: 400 });
      if (viaPayPal) {
        // уже діє пробний чи виданий Hogarli тариф — перше списання наприкінці нього;
        // перший платний тариф із пробним періодом — через trialDays, як у Stripe
        const live = o.subscription;
        const liveEnd = live && (live.manual || live.status === 'trialing') ? (live.trialEnd ?? live.periodEnd) : null;
        const trialDays = o.hadTrial ? 0 : plan.trialDays;
        const startMs = liveEnd && Date.parse(liveEnd) > Date.now() + 60_000 ? Date.parse(liveEnd)
          : trialDays > 0 ? Date.now() + trialDays * 86_400_000 : 0;
        const paypalPlan = await ensurePayPalPlan(plan, interval, priceCents);
        const created = await createSubscription({
          plan: paypalPlan,
          customId: paypalCustomId(o.subject.kind, o.subject.id, plan.id, interval, priceCents),
          startTime: startMs ? new Date(startMs).toISOString().replace(/\.\d{3}Z$/, 'Z') : undefined,
          email: user.email || undefined,
          returnUrl: `${origin}/api/billing/paypal/confirm`,
          cancelUrl: `${back}&canceled=1`,
        });
        return NextResponse.json({ checkoutUrl: created.approveUrl });
      }

      const product = await ensureProduct(plan);
      const metadata: Record<string, string> = { subject_kind: o.subject.kind, subject_id: o.subject.id, plan_id: plan.id };
      if (plan.perDevelopment) metadata.projects = String(projects);

      // уже є підписка Stripe — міняємо ціну в ній, а не оформлюємо другу
      if (sub && ['active', 'trialing', 'past_due'].includes(sub.status)) {
        const live = await getSubscription(sub.stripeSubscription);
        const itemId = live.items.data[0]?.id;
        if (!itemId) throw new Error('Subscription has no items');
        await syncSubscription(await changeSubscriptionPrice({ id: live.id, item: itemId },
          { product, priceCents, currency: plan.currency, interval, metadata }));
        return NextResponse.json({ ok: true });
      }

      const session = await createSubscriptionCheckout({
        product, priceCents, currency: plan.currency, interval, metadata,
        trialDays: o.hadTrial ? 0 : plan.trialDays,
        customer: o.customer || undefined, email: user.email || undefined,
        successUrl: `${origin}/api/billing/confirm?session_id={CHECKOUT_SESSION_ID}`,
        cancelUrl: `${back}&canceled=1`,
      });
      return NextResponse.json({ checkoutUrl: session.url });
    }
    return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
  } catch (e) {
    if (e instanceof BillingUnavailable) return NextResponse.json({ error: e.message, unavailable: true }, { status: 503 });
    console.error('billing action failed:', (e as Error).message);
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}
