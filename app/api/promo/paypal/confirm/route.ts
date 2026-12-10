import { NextResponse } from 'next/server';
import { activateCampaign } from '@/lib/promo';
import { captureOrder, completedCapture, paypalEnabled, promoIdFromCustom } from '@/lib/paypal';

/**
 * Сюди PayPal повертає покупця (?token=<id замовлення>). Замовлення списуємо самі
 * (параметрам в адресі не віримо — перечитуємо в PayPal) і вмикаємо кампанію.
 * Якщо щось зірвалось, кампанію ввімкне вебхук або адмін: активація ідемпотентна.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const back = (q: string) => NextResponse.redirect(new URL(`/agent?tab=promote&${q}`, url.origin), 303);
  const orderId = url.searchParams.get('token');
  if (!orderId || !paypalEnabled()) return back('paid=0');

  try {
    const order = await captureOrder(orderId);
    const campaignId = promoIdFromCustom(order.purchase_units?.[0]?.custom_id);
    const capture = completedCapture(order);
    if (!campaignId) return back('paid=0');
    if (!capture) return back(order.status === 'COMPLETED' ? 'paid=pending' : 'paid=0');
    await activateCampaign(campaignId, 'paypal', capture.id, true);
    return back('paid=1');
  } catch (e) {
    console.error('PayPal promo confirm failed:', (e as Error).message);
    return back('paid=pending');
  }
}
