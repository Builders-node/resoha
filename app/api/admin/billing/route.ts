import { NextResponse } from 'next/server';
import { adminLog } from '@/lib/db';
import { currentUser } from '@/lib/session';
import {
  BillingUnavailable, adminOverrides, adminPromoCodes, adminSubscriptions, clearOverride, deletePromoCode, grant, grantTargets, listPlans, revoke, savePlan, savePromoCode, setEnforce, setOverride, settings,
  type Plan, type SubjectKind,
} from '@/lib/billing';
import { isPromoProduct, PROMO_KINDS, PROMO_PRODUCTS } from '@/lib/promoShared';
import { normalizePromo, PROMO_CODE_RE, UNLIMITED_LISTINGS, unlimitedListings, type PromoCode } from '@/lib/billingShared';
import { stripeEnabled, stripeTestMode } from '@/lib/stripe';
import { paypalConfig, paypalEnabled } from '@/lib/paypal';

/** Вкладка Billing в адмінці: тарифи, підписки, ручні тарифи, перемикач лімітів. */
export async function GET() {
  const user = await currentUser();
  if (!user?.isAdmin) return NextResponse.json({ error: 'Admins only' }, { status: 403 });
  try {
    const [plans, subscriptions, config, targets, overrides, promoCodes] = await Promise.all([
      listPlans(true), adminSubscriptions(), settings(), grantTargets(), adminOverrides(), adminPromoCodes(),
    ]);
    return NextResponse.json({
      plans, subscriptions, ...config, targets, overrides, promoCodes,
      // как в кабинете: включённый PayPal принимает все новые оплаты, Stripe — только для старых подписок
      payments: paypalEnabled() ? (paypalConfig().env === 'sandbox' ? 'paypal-test' : 'paypal')
        : stripeEnabled() ? (stripeTestMode() ? 'stripe-test' : 'stripe') : 'manual',
      stripe: stripeEnabled() ? (stripeTestMode() ? 'test' : 'live') : null,
    });
  } catch (e) {
    const unavailable = e instanceof BillingUnavailable;
    return NextResponse.json({ error: (e as Error).message, unavailable }, { status: unavailable ? 503 : 500 });
  }
}

type Body =
  | { action: 'plan'; plan: Plan }
  | { action: 'grant'; kind: SubjectKind; id: string; planId: string; until: string; note?: string }
  | { action: 'revoke'; id: string }
  | { action: 'enforce'; on: boolean }
  | { action: 'override'; kind: SubjectKind; id: string; unlimited: boolean; listings: number; developments: number; seats: number; note?: string }
  | { action: 'clearOverride'; kind: SubjectKind; id: string }
  | { action: 'promo'; isNew: boolean; promo: PromoCode }
  | { action: 'promoDelete'; code: string };

const lim = (v: unknown) => (v === null || v === '' || v === undefined ? null : Math.max(0, Math.round(Number(v))));

export async function POST(req: Request) {
  const user = await currentUser();
  if (!user?.isAdmin) return NextResponse.json({ error: 'Admins only' }, { status: 403 });
  const body = await req.json().catch(() => ({})) as Body;
  const actor = { id: user.id, name: user.name };
  try {
    if (body.action === 'plan') {
      const p = body.plan;
      const credits = (Array.isArray(p.credits) ? p.credits : [])
        .filter((c) => isPromoProduct(c.product) && PROMO_KINDS.includes(c.kind) && PROMO_PRODUCTS[c.product].kinds.includes(c.kind))
        .map((c) => ({ product: c.product, kind: c.kind, days: Math.min(365, Math.max(1, Math.round(Number(c.days)) || 1)), count: Math.max(0, Math.round(Number(c.count)) || 0) }))
        .filter((c) => c.count > 0);
      const plan: Plan = {
        ...p, name: String(p.name ?? '').trim().slice(0, 60) || p.id, blurb: String(p.blurb ?? '').slice(0, 300),
        priceMonthCents: Math.max(0, Math.round(Number(p.priceMonthCents)) || 0),
        priceYearCents: Math.max(0, Math.round(Number(p.priceYearCents)) || 0),
        maxListings: lim(p.maxListings), maxDevelopments: lim(p.maxDevelopments),
        maxSeats: lim(p.maxSeats) === 0 ? 1 : lim(p.maxSeats),
        trialDays: Math.min(90, Math.max(0, Math.round(Number(p.trialDays)) || 0)),
        credits, active: p.active !== false,
      };
      await savePlan(plan);
      await adminLog(actor, { action: 'plan.update', targetKind: 'site', targetId: null, targetName: `${plan.name} (${plan.id})` });
      return NextResponse.json({ ok: true });
    }
    if (body.action === 'grant') {
      if ((body.kind !== 'agency' && body.kind !== 'agent') || Number.isNaN(Date.parse(body.until))) {
        return NextResponse.json({ error: 'Pick the account and an end date' }, { status: 400 });
      }
      const s = await grant(body.kind, body.id, body.planId, new Date(body.until).toISOString(), String(body.note ?? ''));
      await adminLog(actor, {
        action: 'plan.grant', targetKind: body.kind === 'agency' ? 'agency' : 'profile', targetId: body.id,
        targetName: `${s.planId} until ${s.periodEnd?.slice(0, 10)}`, reason: body.note ?? '',
      });
      return NextResponse.json({ ok: true });
    }
    if (body.action === 'revoke') {
      await revoke(body.id);
      await adminLog(actor, { action: 'plan.revoke', targetKind: 'site', targetId: null, targetName: body.id });
      return NextResponse.json({ ok: true });
    }
    if (body.action === 'enforce') {
      await setEnforce(!!body.on);
      await adminLog(actor, { action: body.on ? 'plan.limits_on' : 'plan.limits_off', targetKind: 'site', targetId: null });
      return NextResponse.json({ ok: true });
    }
    if (body.action === 'override' || body.action === 'clearOverride') {
      if ((body.kind !== 'agency' && body.kind !== 'agent') || !/^[0-9a-f-]{36}$/i.test(String(body.id))) {
        return NextResponse.json({ error: 'Pick the account' }, { status: 400 });
      }
      const targetKind = body.kind === 'agency' ? 'agency' : 'profile';
      if (body.action === 'clearOverride') {
        await clearOverride(body.kind, body.id);
        await adminLog(actor, { action: 'plan.override_clear', targetKind, targetId: body.id });
        return NextResponse.json({ ok: true });
      }
      const extra = (v: unknown, max = 1000) => Math.min(max, Math.max(0, Math.round(Number(v)) || 0));
      // оголошення — до UNLIMITED_LISTINGS: це «Unlimited publishing»
      const o = { unlimited: !!body.unlimited, listings: extra(body.listings, UNLIMITED_LISTINGS), developments: extra(body.developments), seats: extra(body.seats) };
      const note = String(body.note ?? '').slice(0, 300);
      await setOverride(body.kind, body.id, o, note);
      await adminLog(actor, {
        action: 'plan.override', targetKind, targetId: body.id, reason: note,
        targetName: o.unlimited ? 'no limits' : unlimitedListings(o) ? `unlimited publishing, +${o.developments} projects, +${o.seats} seats` : `+${o.listings} listings, +${o.developments} projects, +${o.seats} seats`,
      });
      return NextResponse.json({ ok: true });
    }
    if (body.action === 'promo') {
      const p = body.promo ?? ({} as PromoCode);
      const code = normalizePromo(p.code);
      if (!PROMO_CODE_RE.test(code)) return NextResponse.json({ error: 'Code: 3–32 letters, digits or dashes' }, { status: 400 });
      const plan = (await listPlans(true)).find((x) => x.id === p.planId && x.audience !== 'free');
      if (!plan) return NextResponse.json({ error: 'Pick a plan' }, { status: 400 });
      const expires = p.expiresAt && !Number.isNaN(Date.parse(p.expiresAt)) ? new Date(p.expiresAt).toISOString() : null;
      const promo = {
        code, planId: plan.id, days: Math.min(365, Math.max(1, Math.round(Number(p.days)) || 90)),
        audience: (['agency', 'agent'].includes(p.audience) ? p.audience : 'any') as PromoCode['audience'],
        maxUses: p.maxUses == null || String(p.maxUses) === '' ? null : Math.max(1, Math.round(Number(p.maxUses)) || 1),
        expiresAt: expires, active: p.active !== false, note: String(p.note ?? '').slice(0, 300),
      };
      await savePromoCode(promo, !!body.isNew, user.id);
      await adminLog(actor, { action: body.isNew ? 'promo.create' : 'promo.update', targetKind: 'site', targetId: null,
        targetName: `${code}: ${plan.name}, ${promo.days} days` });
      return NextResponse.json({ ok: true });
    }
    if (body.action === 'promoDelete') {
      const code = normalizePromo(body.code);
      await deletePromoCode(code);
      await adminLog(actor, { action: 'promo.delete', targetKind: 'site', targetId: null, targetName: code });
      return NextResponse.json({ ok: true });
    }
    return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: e instanceof BillingUnavailable ? 503 : 400 });
  }
}
