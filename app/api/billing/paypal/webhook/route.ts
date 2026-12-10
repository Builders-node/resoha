import { NextResponse } from 'next/server';
import { syncPayPal } from '@/lib/billing';
import { activateCampaign, markRefunded } from '@/lib/promo';
import { captureOrder, completedCapture, getSubscription, paypalEnabled, promoIdFromCustom, verifyWebhook } from '@/lib/paypal';

/**
 * Вебхук PayPal для тарифів. У developer.paypal.com → застосунок (той самий, що в EverySub) → Webhooks →
 * https://hogarli.com/api/billing/paypal/webhook (і окремий у sandbox для Preview), події:
 *  BILLING.SUBSCRIPTION.ACTIVATED, .UPDATED, .CANCELLED, .SUSPENDED, .EXPIRED, .PAYMENT.FAILED,
 *  PAYMENT.SALE.COMPLETED — кожне продовження.
 * Разові оплати просування (Orders v2): CHECKOUT.ORDER.APPROVED (покупець погодив, але не повернувся —
 *  списуємо самі), PAYMENT.CAPTURE.COMPLETED (вмикаємо кампанію), PAYMENT.CAPTURE.REFUNDED (знімаємо).
 * Id вебхука — у PAYPAL_WEBHOOK_ID. Підпис перевіряє PayPal; стан підписки завжди перечитуємо в нього.
 * Чужі підписки того ж акаунта (EverySub) мають інший custom_id — їх пропускаємо.
 */
export async function POST(req: Request) {
  if (!paypalEnabled()) return NextResponse.json({ error: 'PayPal is off' }, { status: 503 });
  const raw = await req.text();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let event: any;
  try { event = JSON.parse(raw); } catch { return NextResponse.json({ error: 'Bad JSON' }, { status: 400 }); }
  if (!(await verifyWebhook(req.headers, event))) {
    console.warn('paypal webhook: signature not verified', event?.id);
    return NextResponse.json({ error: 'Bad signature' }, { status: 401 });
  }
  const type = String(event.event_type ?? '');
  const resource = event.resource ?? {};
  if (type.startsWith('CHECKOUT.ORDER.') || type.startsWith('PAYMENT.CAPTURE.')) {
    try {
      await promoEvent(type, resource);
    } catch (e) {
      console.error(`paypal webhook ${type} ${event.id} failed:`, (e as Error).message);
      return NextResponse.json({ error: 'Promo sync failed' }, { status: 500 });
    }
    return NextResponse.json({ received: true });
  }
  const id = type.startsWith('BILLING.SUBSCRIPTION.') ? String(resource.id ?? '')
    : type === 'PAYMENT.SALE.COMPLETED' ? String(resource.billing_agreement_id ?? '') : '';
  if (!id) return NextResponse.json({ received: true });
  try {
    await syncPayPal(await getSubscription(id));
  } catch (e) {
    console.error(`paypal webhook ${type} ${event.id} failed:`, (e as Error).message);
    // PayPal повторить — і стан перечитається ще раз
    return NextResponse.json({ error: 'Sync failed' }, { status: 500 });
  }
  return NextResponse.json({ received: true });
}

/** Події разових оплат просування. Чужі замовлення (без «hgpromo:») пропускаємо. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function promoEvent(type: string, resource: any) {
  if (type === 'CHECKOUT.ORDER.APPROVED') {
    if (!promoIdFromCustom(resource.purchase_units?.[0]?.custom_id)) return;
    const order = await captureOrder(String(resource.id));
    const capture = completedCapture(order);
    const id = promoIdFromCustom(order.purchase_units?.[0]?.custom_id);
    if (id && capture) await activateCampaign(id, 'paypal', capture.id, true);
    return;
  }
  if (type === 'PAYMENT.CAPTURE.COMPLETED') {
    const id = promoIdFromCustom(resource.custom_id);
    if (id) await activateCampaign(id, 'paypal', String(resource.id), true);
    return;
  }
  if (type === 'PAYMENT.CAPTURE.REFUNDED') {
    // ресурс — повернення; списання, до якого воно належить, — у посиланні «up»
    const up = (resource.links ?? []).find((l: { rel: string; href: string }) => l.rel === 'up')?.href as string | undefined;
    const captureId = up?.match(/\/captures\/([^/?]+)/)?.[1] ?? String(resource.id ?? '');
    const value = Number(resource.amount?.value);
    await markRefunded({ paymentRef: captureId }, {
      amountCents: Number.isFinite(value) ? Math.round(value * 100) : null,
      refundRef: String(resource.id ?? ''),
      withSecret: true,
    });
  }
}
