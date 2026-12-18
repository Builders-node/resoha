import { getAgent } from '@/lib/db';
import { isLang, makeT } from '@/lib/i18n';
import { agentCardPdf } from '@/lib/agentCardPdf';
import { cardDisplayUrl, cardUrl, fileSlug } from '@/lib/agentCard';

/**
 * Друкована візитка агента (PDF для друкарні, 85×55 мм + обріз): ?lang=en|es — мова підписів і адреса QR,
 * ?tone=orange|ink — колір «очей» QR і знака.
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const q = new URL(req.url).searchParams;
  const l = q.get('lang');
  const lang = isLang(l) ? l : 'en';
  const a = await getAgent(id).catch(() => null);
  if (!a || a.role !== 'agent') return new Response('Not found', { status: 404 });
  const bytes = await agentCardPdf(a, {
    url: cardUrl(id, lang), displayUrl: cardDisplayUrl(id, lang).split('/')[0], t: makeT(lang), tone: q.get('tone') === 'ink' ? 'ink' : 'orange',
  });
  return new Response(new Uint8Array(bytes), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="hogarli-business-card-${fileSlug(a.name)}${lang === 'es' ? '-es' : ''}.pdf"`,
      'Cache-Control': 'private, max-age=60',
    },
  });
}
