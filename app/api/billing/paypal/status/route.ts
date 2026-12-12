import { NextResponse } from 'next/server';
import { paypalHealth } from '@/lib/paypal';

export const dynamic = 'force-dynamic';

/** Чи налаштований PayPal на цьому середовищі: ключі, sandbox/live, вебхук, вхід у PayPal. Секретів не віддає. */
export async function GET() {
  return NextResponse.json(await paypalHealth(), { headers: { 'Cache-Control': 'no-store' } });
}
