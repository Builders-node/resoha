import sharp from 'sharp';
import { getAgent } from '@/lib/db';
import { isLang } from '@/lib/i18n';
import { qrSvg } from '@/lib/qr';
import { cardUrl, fileSlug } from '@/lib/agentCard';

/**
 * QR електронної візитки агента: веде на /c/<id> (або /es/c/<id> для ?lang=es).
 * ?format=svg|png (PNG — 1200px, для друку й соцмереж), ?tone=orange|ink, ?download=1 — віддати файлом.
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const q = new URL(req.url).searchParams;
  const l = q.get('lang');
  const lang = isLang(l) ? l : 'en';
  const tone = q.get('tone') === 'ink' ? 'ink' : 'orange';
  const png = q.get('format') === 'png';
  const agent = await getAgent(id).catch(() => null);
  if (!agent || agent.role !== 'agent') return new Response('Not found', { status: 404 });

  const svg = qrSvg(cardUrl(id, lang), { tone, px: png ? 1200 : 512 });
  const name = `hogarli-card-${fileSlug(agent.name)}${lang === 'es' ? '-es' : ''}.${png ? 'png' : 'svg'}`;
  const headers: Record<string, string> = {
    'Content-Type': png ? 'image/png' : 'image/svg+xml',
    'Cache-Control': 'public, max-age=86400, s-maxage=604800',
    ...(q.get('download') ? { 'Content-Disposition': `attachment; filename="${name}"` } : {}),
  };
  if (!png) return new Response(svg, { headers });
  const buf = await sharp(Buffer.from(svg)).png().toBuffer();
  return new Response(new Uint8Array(buf), { headers });
}
