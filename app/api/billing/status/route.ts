import { NextResponse } from 'next/server';
import { currentUser } from '@/lib/session';
import { BillingUnavailable, listPlans, overview } from '@/lib/billing';

/**
 * Лімітів тарифу досить, щоб перед «Додати» показати вікно «ліміт вичерпано»:
 * без рахунків Stripe, тож відповідь швидка.
 */
export async function GET() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: 'Sign in first' }, { status: 401 });
  try {
    const [o, plans] = await Promise.all([overview(user), listPlans()]);
    const rest: Partial<typeof o> = { ...o };
    delete rest.customer;
    return NextResponse.json({ ...rest, plans });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: e instanceof BillingUnavailable ? 503 : 500 });
  }
}
