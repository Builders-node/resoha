import { priceIndexCsv } from '@/lib/priceIndex';
import { indexHistory } from '@/lib/priceIndexArchive';

/**
 * Дані «Індексу Hogarli» одним CSV — журналістам і дослідникам для власних графіків:
 * усі місяці від першого, поточний — наживо. Колонка month розрізняє випуски.
 */
export async function GET() {
  const history = await indexHistory();
  const cell = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const rows = history.flatMap((ix, i) => priceIndexCsv(ix).slice(i ? 1 : 0));
  const body = rows.map((r) => r.map(cell).join(',')).join('\n');
  const last = history[history.length - 1]?.month.slice(0, 7) ?? new Date().toISOString().slice(0, 7);
  return new Response(`${body}\n`, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="hogarli-price-index-to-${last}.csv"`,
    },
  });
}
