import { USD_MONEY } from './currency';
import { catalogLink } from './catalogPaths';
import { makeT, type Lang } from './i18n';
import { button, C, esc, layout, P, panel, rows, SMALL } from './notify/emailKit';
import type { PriceIndex } from './priceIndex';
import { SITE_URL } from './site';

/**
 * Маркетингові ланцюжки листів (міграція 0129, план «Маркетинг Hogarli» від 24.12.2026).
 *   A · buyer_roatan      — хто скачав «Roatán Buyer’s Guide 2027»: 6 листів за 21 день.
 *   D · agent_onboarding  — новий ріелтор: 6 листів за 14 днів; крок, який людина вже зробила, пропускаємо.
 * step у базі — останній відправлений або пропущений крок. Лист 1 ланцюжка A іде одразу з форми (/api/lead-magnets),
 * решту шле /api/cron/marketing. Мова листа — EN або ES цілком.
 */

export type Sequence = 'buyer_roatan' | 'agent_onboarding';

/** Рядок з marketing_due */
export type DueContact = {
  id: number;
  email: string;
  lang: string;
  sequence: Sequence;
  step: number;
  token: string;
  area: string;
  created_at: string;
  user_id: string | null;
  name: string;
  has_avatar: boolean;
  has_contacts: boolean;
  verified: boolean;
  listings_total: number;
  listings_active: number;
  leads_total: number;
};

export type Email = { subject: string; html: string; text: string };

/** Через скільки днів після попереднього кроку йде крок N (індекс = номер кроку). */
const DELAYS: Record<Sequence, number[]> = {
  //            1  2  3  4  5  6
  buyer_roatan: [0, 0, 2, 3, 4, 5, 7],
  agent_onboarding: [0, 0, 1, 2, 3, 3, 5],
};
export const LAST_STEP: Record<Sequence, number> = { buyer_roatan: 6, agent_onboarding: 6 };

/** Коли слати крок, що йде після `step`; null — ланцюжок закінчився. */
export function nextAt(seq: Sequence, step: number, from = new Date()): Date | null {
  if (step >= LAST_STEP[seq]) return null;
  return new Date(from.getTime() + DELAYS[seq][step + 1] * 86_400_000);
}

/** У ці дні розсилок немає: Святвечір, Різдво, 31 грудня і Новий рік (у Гондурасі пошту майже не читають). */
export function quietDay(d = new Date()): boolean {
  const md = `${d.getUTCMonth() + 1}-${d.getUTCDate()}`;
  return md === '12-24' || md === '12-25' || md === '12-31' || md === '1-1';
}

/** Чи вмикати планові листи: без MARKETING_EMAILS=on крон лише рахує, кому б пішло (сухий прогін). */
export const marketingLive = () => process.env.MARKETING_EMAILS === 'on';

export const MARKETING_FROM = () => process.env.MARKETING_EMAIL_FROM || process.env.EMAIL_FROM || '';

export const unsubscribeUrl = (token: string) => `${SITE_URL}/unsubscribe?t=${encodeURIComponent(token)}&what=marketing`;
/** Відписка в один клік з поштового клієнта (RFC 8058) */
export const unsubscribeHeaders = (token: string): Record<string, string> => ({
  'List-Unsubscribe': `<${SITE_URL}/api/marketing/unsubscribe?t=${encodeURIComponent(token)}>`,
  'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
});

/** Мітки UTM на всі посилання з листів: видно в аналітиці й у «Came from» (hg_ft). */
function utm(path: string, seq: Sequence, step: number) {
  const url = new URL(path.startsWith('http') ? path : `${SITE_URL}${path}`);
  url.searchParams.set('utm_source', 'email');
  url.searchParams.set('utm_medium', 'lifecycle');
  url.searchParams.set('utm_campaign', seq === 'buyer_roatan' ? 'buyer-roatan' : 'agent-onboarding');
  url.searchParams.set('utm_content', `${seq === 'buyer_roatan' ? 'a' : 'd'}${step}`);
  return url.toString();
}

const lp = (lang: Lang, path: string) => (lang === 'es' ? `/es${path === '/' ? '' : path}` : path);
const usd = USD_MONEY.amount;

export const GUIDE_PDF_PATH = '/api/lead-magnets/roatan-buyers-guide';
export const guidePdfUrl = (lang: Lang) => `${SITE_URL}${GUIDE_PDF_PATH}${lang === 'es' ? '?lang=es' : ''}`;

function footer(lang: Lang, seq: Sequence, token: string) {
  const t = makeT(lang);
  const why = seq === 'buyer_roatan'
    ? t('You get this email because you downloaded the Roatán Buyer’s Guide on Hogarli.')
    : t('You get this email because you created a realtor account on Hogarli.');
  return `${esc(why)} <a href="${esc(unsubscribeUrl(token))}" style="color:${C.ink3}">${esc(t('Unsubscribe'))}</a>`;
}

type Part = { p?: string; small?: string; list?: string[]; panel?: [string, string][]; button?: [string, string]; link?: [string, string] };

/** Один каркас на всі листи: абзаци, список, плашка з цифрами, одна оранжева кнопка. */
function build(lang: Lang, seq: Sequence, step: number, token: string, subject: string, preheader: string, parts: Part[]): Email {
  const t = makeT(lang);
  let html = '';
  const text: string[] = [];
  for (const x of parts) {
    if (x.p) { html += `<p style="${P}">${esc(x.p)}</p>`; text.push(x.p, ''); }
    if (x.small) { html += `<p style="${SMALL}">${esc(x.small)}</p>`; text.push(x.small, ''); }
    if (x.list?.length) {
      html += `<ul style="margin:0 0 16px;padding-left:20px;font-size:15px;line-height:1.5;color:${C.ink}">${x.list.map((li) => `<li style="margin:0 0 6px">${esc(li)}</li>`).join('')}</ul>`;
      text.push(...x.list.map((li) => `• ${li}`), '');
    }
    if (x.panel?.length) {
      html += panel(`<table role="presentation" style="border-collapse:collapse;width:100%;font-size:15px">${rows(x.panel)}</table>`);
      text.push(...x.panel.map(([k, v]) => `${k}: ${v}`), '');
    }
    if (x.button) {
      const href = utm(x.button[0], seq, step);
      html += `<p style="margin:20px 0 8px">${button(href, x.button[1], 'orange')}</p>`
        + `<p style="${SMALL}">${esc(t('If the button doesn’t work, copy this link:'))} <a href="${esc(href)}" style="color:${C.ink2};word-break:break-all">${esc(href)}</a></p>`;
      text.push(`${x.button[1]}: ${href}`, '');
    }
    if (x.link) {
      const href = utm(x.link[0], seq, step);
      html += `<p style="${SMALL}"><a href="${esc(href)}" style="color:${C.ink};text-decoration:underline">${esc(x.link[1])}</a></p>`;
      text.push(`${x.link[1]}: ${href}`, '');
    }
  }
  text.push(`${t('Unsubscribe')}: ${unsubscribeUrl(token)}`);
  return { subject, html: layout(html, footer(lang, seq, token), { title: subject, preheader, lang }), text: text.join('\n') };
}

/* ───────────── A · покупець Роатану ───────────── */

/** Лист 1 — одразу після форми: гайд у PDF. */
export function buyerGuideEmail(lang: Lang, token: string): Email {
  const t = makeT(lang);
  return build(lang, 'buyer_roatan', 1, token, t('Your Roatán Buyer’s Guide 2027'), t('The guide in PDF, plus what to read first.'), [
    { p: t('Hello,') },
    { p: t('Here is your Roatán Buyer’s Guide 2027: who can buy and how, what it costs on top of the price, how to check a land title, the main areas and today’s asking prices.') },
    { button: [guidePdfUrl(lang), t('Download the guide (PDF)')] },
    { p: t('Over the next three weeks we’ll send you five short emails, one topic each: prices by area, checks before a deposit, developers who deliver on time, alerts for new listings and verified agents.') },
    { small: t('Prices in the guide are asking prices from open listings on Hogarli, not closed sales. It is general information, not legal advice.') },
  ]);
}

type AreaPrice = { name: string; perM2: number };

/** Ціни Роатану з «Індексу Hogarli»: медіана ціни продажу і ціна за m² по районах. */
export function roatanPrices(ix: PriceIndex | null) {
  const city = ix?.cities.find((c) => c.slug === 'roatan' || c.name === 'Roatán');
  if (!city) return null;
  const areas: AreaPrice[] = city.areas.slice(0, 6).map((a) => ({ name: a.name, perM2: a.perM2.value }));
  return { perM2: city.perM2?.value ?? null, saleMedian: city.saleMedian?.value ?? null, rentMedian: city.rentMedian?.value ?? null, areas };
}

function buyerStep(c: DueContact, step: number, lang: Lang, ix: PriceIndex | null): Email | null {
  const t = makeT(lang);
  const seq: Sequence = 'buyer_roatan';
  const area = c.area.trim();
  if (step === 2) {
    const pr = roatanPrices(ix);
    const panelRows: [string, string][] = pr ? [
      ...(pr.saleMedian ? [[t('Median asking price, Roatán'), usd(pr.saleMedian)] as [string, string]] : []),
      ...(pr.perM2 ? [[t('Per m², Roatán'), usd(pr.perM2)] as [string, string]] : []),
      ...pr.areas.map((a) => [a.name, `${usd(a.perM2)} ${t('per m²')}`] as [string, string]),
    ] : [];
    return build(lang, seq, step, c.token, t('What a home in Roatán costs this month'), t('Asking prices by area, from the Hogarli Price Index.'), [
      { p: t('Hello,') },
      { p: t('Prices on the island differ a lot from one bay to the next. Here are this month’s asking prices from open listings on Hogarli:') },
      ...(panelRows.length ? [{ panel: panelRows }] : [{ p: t('The full table by area is in the Hogarli Price Index, updated every month.') }]),
      { button: [lp(lang, catalogLink({ deal: 'sale', island: 'Roatán', priceMax: '300000' })), t('See homes under $300,000')] },
      { link: [lp(lang, '/market/price-index'), t('Open the Hogarli Price Index')] },
      { small: t('These are asking prices, not sold prices. Final prices are often lower after negotiation.') },
    ]);
  }
  if (step === 3) {
    return build(lang, seq, step, c.token, t('5 checks before you pay a deposit in Roatán'), t('Title, survey, taxes, the seller and the money.'), [
      { p: t('Hello,') },
      { p: t('Most problems with island property start before the deposit. Before you pay anything, check:') },
      { list: [
        t('The title: ask for the certified copy from the Property Registry (Instituto de la Propiedad), not a photo.'),
        t('The survey: the lot on paper matches the lot on the ground, with no overlap with neighbours.'),
        t('Taxes and fees: municipal taxes and any HOA fees are paid up to date.'),
        t('The seller: the person signing is the owner on the title, or has a registered power of attorney.'),
        t('The money: pay into escrow or a lawyer’s trust account, never cash or a personal account.'),
      ] },
      { button: [lp(lang, '/guides/how-to-check-land-title-in-roatan'), t('Read: how to check a land title')] },
      { link: [lp(lang, '/land-passport'), t('What the Hogarli Land Passport checks')] },
      { small: t('This is general information, not legal advice. Always use your own Honduran lawyer.') },
    ]);
  }
  if (step === 4) {
    return build(lang, seq, step, c.token, t('Buying off-plan? See who delivers on time'), t('Every change of stage and delivery date, logged.'), [
      { p: t('Hello,') },
      { p: t('A new condo is often the cheapest way into the island, and the riskiest part is the date. On Hogarli we log every change of a project’s stage and delivery date, so you can see who keeps their word.') },
      { list: [
        t('How many buildings each developer delivered on time or late.'),
        t('Which projects moved their delivery date, and how often.'),
        t('Which ones are overdue right now.'),
      ] },
      { button: [lp(lang, '/developers/track-record'), t('See the developer track record')] },
      { link: [lp(lang, '/developments'), t('Browse new builds in Roatán')] },
    ]);
  }
  if (step === 5) {
    const q = area ? { deal: 'sale', island: 'Roatán', neighborhoods: area } : { deal: 'sale', island: 'Roatán' };
    return build(lang, seq, step, c.token,
      area ? t('Be first to see new listings in {area}', { area }) : t('Be first to see new listings in Roatán'),
      t('Save a search and we’ll email you when something new matches.'), [
        { p: t('Hello,') },
        { p: t('Good homes at a fair price often go in the first days. Save a search with your budget and area, and we’ll email you as soon as a new listing matches, or the price of one drops.') },
        { list: [t('Open the listings and set your filters.'), t('Press “Save search”.'), t('Choose email or WhatsApp for alerts.')] },
        { button: [lp(lang, catalogLink(q)), area ? t('Open listings in {area}', { area }) : t('Open listings in Roatán')] },
      ]);
  }
  if (step === 6) {
    return build(lang, seq, step, c.token, t('Ready to view? Talk to a verified agent'), t('Agents on Hogarli who passed our check.'), [
      { p: t('Hello,') },
      { p: t('When you’re ready to see homes, talk to an agent who knows the area. Agents with the Verified badge on Hogarli sent us their ID and licence or company papers, and we checked them.') },
      { list: [t('Book a viewing right from a listing, at a time that suits you.'), t('Ask for a video call if you’re not on the island yet.'), t('Compare the reply time and reviews of each agent.')] },
      { button: [lp(lang, '/agents'), t('Find a verified agent')] },
      { small: t('This is the last email in this series. You’ll still get the alerts you set up yourself.') },
    ]);
  }
  return null;
}

/* ───────────── D · новий ріелтор ───────────── */

function agentStep(c: DueContact, step: number, lang: Lang): Email | null {
  const t = makeT(lang);
  const seq: Sequence = 'agent_onboarding';
  const hi = c.name.trim() ? t('Hi {name},', { name: c.name.trim().split(/\s+/)[0] }) : t('Hello,');
  if (step === 1) {
    return build(lang, seq, step, c.token, t('Welcome to Hogarli: your first 10 minutes'), t('Three steps to get your first enquiry.'), [
      { p: hi },
      { p: t('Your realtor account is ready. Buyers from the US, Canada and Honduras search Hogarli every day; here is how to be in front of them this week:') },
      { list: [t('Add your photo and WhatsApp, so buyers trust you and can reach you.'), t('Add your first listing, or import them all from a file or a feed.'), t('Turn on viewing hours, so buyers can book a time without calls.')] },
      { button: [`${SITE_URL}/agent`, t('Open my dashboard')] },
      { small: t('Questions? Just reply to this email: a person from the Hogarli team reads every reply.') },
    ]);
  }
  if (step === 2) {
    if (c.has_avatar && c.has_contacts) return null;
    const miss = [!c.has_avatar ? t('a photo') : '', !c.has_contacts ? t('a phone or WhatsApp number') : ''].filter(Boolean).join(t(' and '));
    return build(lang, seq, step, c.token, t('Buyers can’t reach you yet'), t('Add {what} to your profile.', { what: miss }), [
      { p: hi },
      { p: t('Your profile is missing {what}. Buyers write to agents they can see and reach in one tap: listings with the agent’s photo and WhatsApp get more enquiries.', { what: miss }) },
      { button: [`${SITE_URL}/profile`, t('Complete my profile')] },
      { small: t('It takes about a minute. Your number is shown only on your listings and your agent page.') },
    ]);
  }
  if (step === 3) {
    if (c.listings_total === 0) {
      return build(lang, seq, step, c.token, t('Bring all your listings in one go'), t('Upload an Excel or CSV file, or connect your feed.'), [
        { p: hi },
        { p: t('No need to type listings one by one. In Import & export you can:') },
        { list: [t('Upload an Excel or CSV file: we match the columns for you.'), t('Connect a feed link: we sync it every night.'), t('Or add one listing by hand in about five minutes.')] },
        { button: [`${SITE_URL}/agent?tab=import`, t('Import my listings')] },
      ]);
    }
    return build(lang, seq, step, c.token, t('Your listings are on Hogarli'), t('How to get them seen by more buyers.'), [
      { p: hi },
      { p: c.listings_active > 0
        ? t('You have {n} live listings. Three things that bring more enquiries:', { n: c.listings_active })
        : t('Your listings are saved but not live yet. Publish them, then:') },
      { list: [t('At least 8 photos, the first one bright and wide.'), t('A price and the size in m²: buyers filter by both.'), t('Viewing hours, so buyers can book a time themselves.')] },
      { button: [`${SITE_URL}/agent?tab=listings`, t('Open my listings')] },
    ]);
  }
  if (step === 4) {
    return build(lang, seq, step, c.token, t('Your free digital business card'), t('A QR code that saves your contact on any phone.'), [
      { p: hi },
      { p: t('Every agent on Hogarli gets a free digital business card: a page with your photo, contacts and listings, a QR code for signs and paper cards, and “Save contact” in one tap.') },
      { list: [t('Print the QR on your sale signs and business cards.'), t('Add the link to your WhatsApp status and email signature.'), t('Download a print-ready card in PDF.')] },
      ...(c.user_id ? [{ button: [`${SITE_URL}/c/${c.user_id}`, t('Open my card')] as [string, string] }] : []),
      { link: [`${SITE_URL}/profile#business-card`, t('Download the QR code')] },
    ]);
  }
  if (step === 5) {
    if (c.verified) return null;
    return build(lang, seq, step, c.token, t('Get the Verified badge'), t('Buyers choose agents they can trust.'), [
      { p: hi },
      { p: t('Agents with the Verified badge are shown higher and get more enquiries from buyers abroad. Send your ID and your licence or company papers: we check them, usually within two working days.') },
      { button: [`${SITE_URL}/profile`, t('Get verified')] },
      { small: t('We only use your documents for the check and never show them on the site.') },
    ]);
  }
  if (step === 6) {
    return build(lang, seq, step, c.token, t('Your first two weeks on Hogarli'), t('Your listings and enquiries so far.'), [
      { p: hi },
      { p: t('Here is where you are after two weeks:') },
      { panel: [
        [t('Live listings'), String(c.listings_active)],
        [t('All listings'), String(c.listings_total)],
        [t('Enquiries'), String(c.leads_total)],
        [t('Verified'), c.verified ? t('Yes') : t('Not yet')],
      ] },
      { p: c.leads_total > 0
        ? t('Reply to new enquiries within an hour: buyers who get a fast answer book a viewing far more often.')
        : t('No enquiries yet? Promote your best listing for 7 days, or add more photos and a price to the ones you have.') },
      { button: [`${SITE_URL}/agent?tab=analytics`, t('See my analytics')] },
      { link: [`${SITE_URL}/agent?tab=plan`, t('See plans for more listings')] },
      { small: t('This is the last email in this series. Reply any time if you need help.') },
    ]);
  }
  return null;
}

/** Лист для кроку `step` (той, що йде після c.step). null — крок пропускаємо (людина вже це зробила). */
export function marketingEmail(c: DueContact, step: number, ix: PriceIndex | null): Email | null {
  const lang: Lang = c.lang === 'es' ? 'es' : 'en';
  return c.sequence === 'buyer_roatan' ? buyerStep(c, step, lang, ix) : agentStep(c, step, lang);
}
