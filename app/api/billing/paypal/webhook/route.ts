import { NextResponse } from 'next/server';
import { syncPayPal } from '@/lib/billing';
import { getSubscription, paypalEnabled, verifyWebhook } from '@/lib/paypal';

/**
 * Вебхук PayPal для тарифів. У developer.paypal.com → застосунок (той самий, що в EverySub) → Webhooks →
 * https://hogarli.com/api/billing/paypal/webhook, події:
 *  BILLING.SUBSCRIPTION.ACTIVATED, .UPDATED, .CANCELLED, .SUSPENDED, .EXPIRED, .PAYMENT.FAILED,
 *  PAYMENT.SALE.COMPLETED — кожне продовження.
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
