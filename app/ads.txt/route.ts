import { ADSENSE_CLIENT } from '@/lib/ads';

/** /ads.txt — офіційний список продавців реклами сайту (IAB). Без ID видавця сторінки немає. */
export function GET() {
  if (!ADSENSE_CLIENT) return new Response('Not found', { status: 404 });
  // f08c47fec0942fa0 — постійний ідентифікатор Google у реєстрі TAG, однаковий для всіх видавців
  const body = `google.com, ${ADSENSE_CLIENT.replace(/^ca-/, '')}, DIRECT, f08c47fec0942fa0\n`;
  return new Response(body, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=3600, s-maxage=86400' },
  });
}
