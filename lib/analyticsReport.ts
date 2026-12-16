import type { AdminAnalytics } from './adminAnalytics';
import { Booklet, MUTED } from './pdf';
import { fmtDate, fmtNumber } from './format';
import { WEEKDAYS, hourLabel } from './analytics';
import { SITE_NAME, SITE_URL } from './site';

/**
 * PDF-звіт аналітики платформи за період — щоб віддати партнерам, пресі чи інвестору.
 * Лише зведені цифри: трафік, країни, джерела, попит із пошуку, пропозиція.
 * Навмисно НЕ потрапляє: імена агентів і агенцій, окремі оголошення, текст пошукових запитів
 * (там бувають імена й телефони), час відповіді, заявки, що чекають, підказки «Worth a look».
 */
export async function adminReport(a: AdminAnalytics) {
  const { days } = a;
  const from = fmtDate(a.from), to = fmtDate(a.to);
  const b = await Booklet.create(`${SITE_NAME} platform report, ${from} - ${to}`, 'Platform report');
  const change = (cur: number, prev: number) => {
    if (!prev) return cur ? 'new this period' : 'no change';
    const p = Math.round(((cur - prev) / prev) * 100);
    return `${p > 0 ? '+' : ''}${p}% vs previous ${days} days`;
  };
  const share = (v: number, total: number) => (total ? `${Math.round((v / total) * 100)}%` : '-');
  const items = (title: string, rows: { label: string; value: number }[], first: string, col: string, limit = 12, note = '') => {
    if (!rows.length) return;
    const total = rows.reduce((s, r) => s + r.value, 0);
    b.heading(title, 13);
    if (note) b.paragraph(note, 9, { color: MUTED, gap: 6 });
    b.table([{ label: first, width: 3 }, { label: col, width: 1, align: 'right' }, { label: 'Share', width: 1, align: 'right' }],
      rows.slice(0, limit).map((r) => ({ cells: [r.label, fmtNumber(r.value), share(r.value, total)] })));
  };

  b.heading(`Hogarli in numbers: ${from} - ${to}`, 18);
  b.paragraph(`The last ${days} days on ${SITE_URL.replace(/^https?:\/\//, '')}, compared with the ${days} days before. `
    + 'Aggregate figures only: the report holds no names, contact details or individual leads.', 10, { color: MUTED });

  const { totals, prev, people, supply, demand } = a;
  b.tiles([
    ['Unique visitors', fmtNumber(totals.visitors), change(totals.visitors, prev.visitors)],
    ['Page views', fmtNumber(totals.views), change(totals.views, prev.views)],
    ['Contacts opened', fmtNumber(totals.contacts), change(totals.contacts, prev.contacts)],
    ['Enquiries', fmtNumber(totals.leads), change(totals.leads, prev.leads)],
  ]);
  b.tiles([
    ['Searches', fmtNumber(demand.searches), change(demand.searches, demand.searchesPrev)],
    ['New accounts', fmtNumber(people.newUsers), change(people.newUsers, people.newUsersPrev)],
    ['New listings', fmtNumber(supply.newListings), change(supply.newListings, supply.newListingsPrev)],
    ['Live listings', fmtNumber(supply.active), `${fmtNumber(people.agents)} agent${people.agents === 1 ? '' : 's'} on Hogarli`],
  ]);

  // трафік по тижнях: 90 рядків по днях у PDF нікому не потрібні
  const weeks: { label: string; views: number; visitors: number; leads: number }[] = [];
  for (let i = 0; i < a.series.length; i += 7) {
    const part = a.series.slice(i, i + 7);
    weeks.push({
      label: `${fmtDate(part[0].date)} - ${fmtDate(part[part.length - 1].date)}`,
      views: part.reduce((s, p) => s + p.views, 0),
      visitors: part.reduce((s, p) => s + p.visitors, 0),
      leads: part.reduce((s, p) => s + p.leads, 0),
    });
  }
  b.heading('Traffic by week', 13);
  b.table([{ label: 'Week', width: 3 }, { label: 'Page views', width: 1, align: 'right' },
    { label: 'Visitors', width: 1, align: 'right' }, { label: 'Enquiries', width: 1, align: 'right' }],
  weeks.map((w) => ({ cells: [w.label, fmtNumber(w.views), fmtNumber(w.visitors), fmtNumber(w.leads)] })));

  // доля — серед тих, у кого країна відома: старі візити (до міграції 0115) без країни частки не розмивають
  const known = a.countries.filter((c) => c.key !== 'unknown');
  const unknown = a.countries.find((c) => c.key === 'unknown')?.value ?? 0;
  if (known.length) {
    items('Visitors by country', known, 'Country', 'Visitors', 14,
      unknown ? `Based on ${fmtNumber(known.reduce((s, c) => s + c.value, 0))} visitors with a known country. Countries are recorded from December 16, 2026.` : '');
  }
  items('Where visitors come from', a.sources, 'Source', 'Views');

  const devTotal = a.devices.mobile + a.devices.desktop;
  if (devTotal) {
    b.heading('Devices and timing', 13);
    b.row('On a phone', share(a.devices.mobile, devTotal));
    b.row('On a computer', share(a.devices.desktop, devTotal));
    if (a.peak) b.row('Busiest time', `${WEEKDAYS[a.peak.day]}s around ${hourLabel(a.peak.hour)} (Honduras time)`);
    b.y -= 8;
  }

  if (demand.areas.length) {
    b.heading('Most searched areas', 13);
    b.table([{ label: 'Area', width: 3 }, { label: 'Searches', width: 1, align: 'right' }, { label: 'Live listings', width: 1, align: 'right' }],
      demand.areas.slice(0, 12).map((r) => ({ cells: [r.label, fmtNumber(r.searches), fmtNumber(r.supply)] })));
  }
  items('Buy or rent', demand.deals, 'Looking to', 'Searches');
  items('Property type searched', demand.types, 'Type', 'Searches');
  items('Budget when buying', demand.prices, 'Budget', 'Searches');
  items('Bedrooms searched', demand.beds, 'Bedrooms', 'Searches');
  items('Live listings by type', supply.byType, 'Type', 'Listings');

  return b;
}

export const REPORT_NOTE = `${SITE_NAME} - ${SITE_URL}. Visitors are counted without storing IP addresses; `
  + 'bots and repeat visits within 30 minutes are left out. Countries come from the visitor\'s connection.';
