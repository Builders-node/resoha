import { parseIndexMonth, priceIndexCsv } from '@/lib/priceIndex';
import { indexSnapshot } from '@/lib/priceIndexArchive';

/** CSV замороженого випуску — ті самі цифри, що на сторінці місяця */
export async function GET(_req: Request, { params }: { params: Promise<{ month: string }> }) {
  const iso = parseIndexMonth((await params).month);
  const ix = iso ? await indexSnapshot(iso) : null;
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
