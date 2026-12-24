import { USD_MONEY } from './currency';
import { getGuide } from './content/store';
import { localizeContent } from './content/localize';
import type { Block, Guide } from './content/guides';
import { priceHistoryListings } from './db';
import { makeT, type Lang } from './i18n';
import { roatanPrices } from './marketing';
import { Booklet, MUTED } from './pdf';
import { buildPriceIndex, type PriceIndex } from './priceIndex';
import { rowsBefore } from './priceIndexHistory';
import { SITE_URL } from './site';

/**
 * Лід-магніт «Roatán Buyer’s Guide 2027» (PDF): зібраний з гайдів Hogarli про Роатан (ті самі тексти й джерела,
 * що на сайті, EN або ES) і живих цін з «Індексу Hogarli». Нових фактів тут немає — лише те, що вже перевірено в гайдах.
 */

/** Розділи книжки — гайди в порядку, в якому їх читає покупець */
const CHAPTERS = [
  'can-foreigners-buy-property-in-roatan',
  'how-to-buy-property-in-roatan',
  'roatan-closing-costs',
  'how-to-check-land-title-in-roatan',
  'best-areas-to-live-in-roatan',
  'roatan-rental-income',
];

const strip = (s: string) => s.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1').replace(/\*\*([^*]+)\*\*/g, '$1');

export async function liveIndex(): Promise<PriceIndex | null> {
  try {
    const now = new Date();
    const ix = buildPriceIndex(rowsBefore(await priceHistoryListings(), now.toISOString()), now);
    return ix.total ? ix : null;
  } catch {
    return null;
  }
}

function blocks(b: Booklet, body: Block[]) {
  for (const x of body) {
    if (typeof x === 'string') b.paragraph(strip(x));
    else if ('list' in x) {
      x.list.forEach((li, i) => b.paragraph(`${x.ordered ? `${i + 1}.` : '-'} ${strip(li)}`, 10.5, { gap: 4 }));
      b.y -= 6;
    } else if ('note' in x) b.paragraph(strip(x.note), 10, { color: MUTED });
    else if ('table' in x) {
      const n = x.table.head.length;
      b.table(x.table.head.map((h) => ({ label: strip(h), width: 1 / n })), x.table.rows.map((r) => ({ cells: r.map(strip) })));
    } else if ('quote' in x) b.paragraph(`"${strip(x.quote.text)}" - ${x.quote.by}, ${x.quote.role}`, 10, { color: MUTED });
    // фото в PDF не вставляємо: книжка має бути легкою для пошти й телефону
  }
}

export async function buyersGuidePdf(lang: Lang) {
  const t = makeT(lang);
  const base = `${SITE_URL}${lang === 'es' ? '/es' : ''}`;
  const b = await Booklet.create(t('Roatán Buyer’s Guide 2027'), t('Buyer’s guide 2027'));
  const [guides, ix] = await Promise.all([
    Promise.all(CHAPTERS.map(async (s) => { const g = await getGuide(s); return g ? localizeContent(g, t) as Guide : null; })),
    liveIndex(),
  ]);

  b.heading(t('Roatán Buyer’s Guide 2027'), 24);
  b.paragraph(t('Everything a foreign buyer needs before a deposit on the island: who can buy, the steps, the costs on top of the price, how to check a land title, the main areas and today’s asking prices.'), 12);
  b.paragraph(t('Compiled from the Hogarli guides, with their sources. General information, not legal or tax advice: confirm every step with a Honduran attorney before you pay.'), 10, { color: MUTED });

  b.heading(t('What’s inside'), 14);
  guides.forEach((g, i) => { if (g) b.paragraph(`${i + 1}. ${strip(g.short ?? g.title)}`, 11, { gap: 4 }); });
  b.y -= 12;

  const pr = roatanPrices(ix);
  if (pr) {
    const usd = USD_MONEY.amount;
    b.heading(t('Asking prices in Roatán this month'), 16);
    b.tiles([
      ...(pr.saleMedian ? [[t('Median asking price'), usd(pr.saleMedian)] as [string, string]] : []),
      ...(pr.perM2 ? [[t('Per m²'), usd(pr.perM2)] as [string, string]] : []),
      ...(pr.rentMedian ? [[t('Median rent a month'), usd(pr.rentMedian)] as [string, string]] : []),
    ]);
    if (pr.areas.length) b.table([{ label: t('Area'), width: 2 }, { label: t('Per m²'), width: 1, align: 'right' }], pr.areas.map((a) => ({ cells: [a.name, usd(a.perM2)] })));
    b.paragraph(t('Source: Hogarli Price Index ({url}). Asking prices from open listings, not closed sales.', { url: `${base}/market/price-index`.replace(/^https?:\/\//, '') }), 9, { color: MUTED });
  }

  guides.forEach((g, i) => {
    if (!g) return;
    b.addPage();
    b.paragraph(t('Chapter {n}', { n: i + 1 }).toUpperCase(), 9, { color: MUTED, font: b.bold, gap: 4 });
    b.paragraph(strip(g.title), 18, { font: b.bold, gap: 8 });
    b.paragraph(strip(g.answer), 11.5);
    if (g.keyFacts?.length) {
      b.heading(t('Key facts'), 12);
      g.keyFacts.forEach((f) => b.paragraph(`- ${strip(f)}`, 10.5, { gap: 4 }));
      b.y -= 6;
    }
    for (const s of g.sections) {
      b.paragraph(strip(s.h), 13, { font: b.bold, gap: 6 });
      blocks(b, s.body);
    }
    if (g.sources?.length) {
      b.heading(t('Sources'), 11);
      g.sources.slice(0, 8).forEach((s) => b.paragraph(`- ${[s.name, s.title].filter(Boolean).join(': ')}`, 9, { color: MUTED, gap: 2 }));
      b.y -= 6;
    }
    b.paragraph(t('Read online: {url}', { url: `${base}/guides/${g.slug}`.replace(/^https?:\/\//, '') }), 9, { color: MUTED });
  });

  b.addPage();
  b.heading(t('Next steps'), 18);
  [
    t('See homes for sale in Roatán: {url}', { url: `${base}/for-sale/roatan`.replace(/^https?:\/\//, '') }),
    t('Check which developers deliver on time: {url}', { url: `${base}/developers/track-record`.replace(/^https?:\/\//, '') }),
    t('Find a verified agent: {url}', { url: `${base}/agents`.replace(/^https?:\/\//, '') }),
    t('Work out your costs: {url}', { url: `${base}/tools/closing-costs-calculator`.replace(/^https?:\/\//, '') }),
  ].forEach((s) => b.paragraph(`- ${s}`, 11, { gap: 6 }));

  const stamp = new Date().toISOString().slice(0, 10);
  return b.response(`hogarli-roatan-buyers-guide-2027${lang === 'es' ? '-es' : ''}.pdf`,
    `${t('Hogarli - Roatán Buyer’s Guide 2027. General information, not legal advice.')} ${stamp}`);
}
