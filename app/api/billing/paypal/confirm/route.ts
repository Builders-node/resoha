import { NextResponse } from 'next/server';
import { syncPayPal } from '@/lib/billing';
import { getSubscription, paypalEnabled } from '@/lib/paypal';

/**
 * Сюди PayPal повертає після погодження підписки (?subscription_id=I-…). Підписку перечитуємо
 * в самого PayPal і записуємо одразу; перше списання PayPal інколи проводить за кілька секунд —
 * тоді тариф допише вебхук.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const back = (q: string) => NextResponse.redirect(new URL(`/agent?tab=plan&${q}`, url.origin), 303);
  const id = url.searchParams.get('subscription_id');
  if (!id || !paypalEnabled()) return back('subscribed=0');
  try {
    const sub = await getSubscription(id);
    const saved = await syncPayPal(sub);
    if (saved && ['active', 'trialing'].includes(saved.status)) return back('subscribed=1');
    return back('subscribed=pending');
  } catch (e) {
    console.error('paypal confirm failed:', (e as Error).message);
    return back('subscribed=pending');
  }
}
