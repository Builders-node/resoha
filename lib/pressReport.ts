import { USD_MONEY } from './currency';
import { makeT, type Lang } from './i18n';
import { button, C, esc, layout, P, panel, rows, SMALL } from './notify/emailKit';
import { priceIndexFindings, type PriceIndex } from './priceIndex';
import { SITE_URL } from './site';

/**
 * Листи «Roatán Property Report» для преси (міграція 0107): привітання після підписки і щомісячний
 * випуск «Індексу Hogarli». Мова — та, якою людина підписалась (EN або ES), без змішування.
 */
const usd = USD_MONEY.amount;
const monthLabel = (iso: string, lang: Lang) =>
  new Date(iso).toLocaleDateString(lang === 'es' ? 'es-HN' : 'en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const base = (lang: Lang) => `${SITE_URL}${lang === 'es' ? '/es' : ''}`;
const unsubUrl = (token: string) => `${SITE_URL}/unsubscribe?t=${encodeURIComponent(token)}&what=press`;

function footer(lang: Lang, token: string) {
  const t = makeT(lang);
  return `${esc(t('You get this email because you subscribed to the Hogarli Price Index for the press.'))} `
    + `<a href="${esc(unsubUrl(token))}" style="color:${C.ink3}">${esc(t('Unsubscribe'))}</a>`;
}

export function pressWelcomeEmail(lang: Lang, name: string, token: string) {
  const t = makeT(lang);
  const url = `${base(lang)}/market/price-index`;
  const hi = name.trim() ? t('Hi {name},', { name: name.trim() }) : t('Hello,');
  const subject = t('You’re subscribed to the Hogarli Price Index');
  const body = `<p style="${P}">${esc(hi)}</p>`
    + `<p style="${P}">${esc(t('On the 1st of each month we’ll send you the final edition of the Hogarli Price Index: median prices per m², rents and rental yields in Roatán, San Pedro Sula and Tegucigalpa, with ready-to-quote findings and a CSV.'))}</p>`
    + `<p style="${P}">${esc(t('The data is free to quote. Please credit Hogarli and link to the index page.'))}</p>`
    + `<p style="margin:20px 0">${button(url, t('See this month’s index'), 'orange')}</p>`
    + `<p style="${SMALL}">${esc(t('Didn’t subscribe? Ignore this email or unsubscribe below.'))}</p>`;
  const text = [hi, '', t('On the 1st of each month we’ll send you the final edition of the Hogarli Price Index: median prices per m², rents and rental yields in Roatán, San Pedro Sula and Tegucigalpa, with ready-to-quote findings and a CSV.'), '', url, '', `${t('Unsubscribe')}: ${unsubUrl(token)}`].join('\n');
  return { subject, html: layout(body, footer(lang, token), { title: subject, lang }), text };
}

export function pressEditionEmail(ix: PriceIndex, lang: Lang, name: string, token: string) {
  const t = makeT(lang);
  const month = monthLabel(ix.month, lang);
  const path = `/market/price-index/${ix.month.slice(0, 7)}`;
  const url = `${base(lang)}${path}`;
  const csv = `${SITE_URL}${path}/data.csv`;
  const facts = priceIndexFindings(ix.cities, t, usd);
  const subject = t('Hogarli Price Index, {month}', { month });
  const hi = name.trim() ? t('Hi {name},', { name: name.trim() }) : t('Hello,');
  const cities = ix.cities.filter((c) => c.perM2 || c.saleMedian).map((c) => [
    c.name,
    [c.perM2 ? `${usd(c.perM2.value)} ${t('per m²')}` : '', c.perM2?.change != null ? `(${c.perM2.change > 0 ? '+' : ''}${c.perM2.change.toFixed(1)}%)` : '']
      .filter(Boolean).join(' ') || '—',
  ] as [string, string]);
  const body = `<p style="${P}">${esc(hi)}</p>`
    + `<p style="${P}">${esc(t('The {month} edition of the Hogarli Price Index is final. Key findings, ready to quote:', { month }))}</p>`
    + (facts.length ? `<ul style="margin:0 0 16px;padding-left:20px;font-size:15px;line-height:1.5;color:${C.ink}">${facts.map((f) => `<li style="margin:0 0 6px">${esc(f)}</li>`).join('')}</ul>` : '')
    + (cities.length ? panel(`<table role="presentation" style="border-collapse:collapse;width:100%;font-size:15px">${rows(cities)}</table>`) : '')
    + `<p style="margin:20px 0 8px">${button(url, t('Open the full index'), 'orange')}</p>`
    + `<p style="${SMALL}"><a href="${esc(csv)}" style="color:${C.ink}">${esc(t('Download the data (CSV)'))}</a></p>`
    + `<p style="${SMALL}">${esc(t('Source: Hogarli Price Index, {month} ({url}).', { month, url: url.replace(/^https?:\/\//, '') }))}</p>`
    + `<p style="${SMALL}">${esc(t('These are asking prices from open listings, not closed sales. Reply to this email for custom data for your story.'))}</p>`;
  const text = [hi, '', t('The {month} edition of the Hogarli Price Index is final. Key findings, ready to quote:', { month }), '',
    ...facts.map((f) => `• ${f}`), '', url, `CSV: ${csv}`, '', `${t('Unsubscribe')}: ${unsubUrl(token)}`].join('\n');
  return { subject, html: layout(body, footer(lang, token), { title: subject, preheader: facts[0], lang }), text };
}
