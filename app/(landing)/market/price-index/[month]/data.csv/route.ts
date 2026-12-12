import { MONTH_RE, priceIndexCsv } from '@/lib/priceIndex';
import { indexHistory } from '@/lib/priceIndexArchive';

/** CSV випуску за місяць — ті самі цифри, що на сторінці місяця */
export async function GET(_req: Request, { params }: { params: Promise<{ month: string }> }) {
  const { month } = await params;
  const ix = MONTH_RE.test(month) ? (await indexHistory()).find((h) => h.month.slice(0, 7) === month) : null;
  if (!ix) return new Response('Not found', { status: 404 });
  const cell = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const body = priceIndexCsv(ix).map((r) => r.map(cell).join(',')).join('\n');
  return new Response(`${body}\n`, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="hogarli-price-index-${ix.month.slice(0, 7)}.csv"`,
    },
  });
}
