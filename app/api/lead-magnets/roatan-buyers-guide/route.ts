import { buyersGuidePdf } from '@/lib/buyersGuidePdf';

export const maxDuration = 60;

/** PDF «Roatán Buyer’s Guide 2027» (лід-магніт). ?lang=es — іспанською. Не для пошуку: сам гайд живе на сторінках /guides. */
export async function GET(req: Request) {
  const lang = new URL(req.url).searchParams.get('lang') === 'es' ? 'es' : 'en';
  const res = await buyersGuidePdf(lang);
  res.headers.set('X-Robots-Tag', 'noindex');
  res.headers.set('Cache-Control', 'public, max-age=3600, s-maxage=3600');
  return res;
}
