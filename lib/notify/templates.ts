import { buildIcs, seqNow, visitEvent, visitUid } from '../ics';
import { SITE_NAME, SITE_URL } from '../site';
import { fmtVisit } from '../visits';
import { leadCode } from '../leadFunnel';
import { KIND_LABEL, PROMO_PRODUCTS, isPromoProduct, type PromoKind } from '../promoShared';

/**
 * Тексти сповіщень. Один шаблон дає і лист (HTML + текст), і коротке повідомлення в Telegram.
 * Дані приходять знімком із черги (див. міграцію 0050), тож шаблон нічого не догружає.
 */

export type Card = {
  id: string; title: string; price: number; deal: 'sale' | 'rent'; type?: string;
  neighborhood?: string; photo?: string; development?: string; developmentSlug?: string;
};
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Payload = Record<string, any>;
/** ics — календарний файл, який іде вкладенням у лист (візит у відділ продажів) */
export type Message = { subject: string; html: string; text: string; telegram: string; ics?: string };

const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
const price = (c: Card) => `${usd.format(Number(c.price) || 0)}${c.deal === 'rent' ? '/mo' : ''}`;
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (ch) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]!));
const listingUrl = (c: Card) => `${SITE_URL}/listings/${c.id}`;
const dashboard = `${SITE_URL}/agent`;
const when = (iso: string) => `${fmtVisit(iso)} (Roatán time)`;
const dateOnly = (iso: string) => new Date(iso).toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' });

const CHANNEL: Record<string, string> = { form: 'Enquiry form', visit: 'Sales office visit', whatsapp: 'WhatsApp' };
const VERIFY_WHAT: Record<string, string> = { agent: 'realtor', agency: 'agency', developer: 'developer' };
const REASONS: Record<string, string> = {
  sold: 'Already sold or rented', wrong_price: 'Wrong price', wrong_info: 'Wrong details or location',
  photos: 'Photos don’t match', scam: 'Looks like a scam', duplicate: 'Duplicate listing', other: 'Something else',
};

/** Картка обʼєкта в листі: фото, назва, ціна, кнопка */
function cardHtml(c: Card, cta = 'Open listing') {
  const photo = c.photo && /^https?:\/\//.test(c.photo)
    ? `<img src="${esc(c.photo)}" alt="" width="520" style="display:block;width:100%;max-width:520px;height:auto;border-radius:12px;margin:0 0 12px">`
    : '';
  const sub = [c.development, c.neighborhood].filter(Boolean).map(esc).join(' · ');
  return `<div style="border:1px solid #eee;border-radius:16px;padding:16px;margin:16px 0">${photo}`
    + `<div style="font-weight:700;font-size:16px">${esc(c.title)}</div>`
    + (sub ? `<div style="color:#777;font-size:13px;margin-top:2px">${sub}</div>` : '')
    + `<div style="font-weight:800;font-size:18px;margin:8px 0 12px">${esc(price(c))}</div>`
    + button(listingUrl(c), cta) + '</div>';
}

const button = (href: string, label: string) =>
  `<a href="${esc(href)}" style="display:inline-block;background:#111;color:#fff;text-decoration:none;font-weight:700;padding:11px 18px;border-radius:10px">${esc(label)}</a>`;

const rows = (pairs: [string, unknown][]) => pairs.filter(([, v]) => v !== undefined && v !== null && String(v) !== '')
  .map(([k, v]) => `<tr><td style="color:#777;padding:4px 16px 4px 0;vertical-align:top">${esc(k)}</td><td style="padding:4px 0">${esc(v)}</td></tr>`)
  .join('');

function layout(body: string, footer: string) {
  return `<!doctype html><html><body style="margin:0;background:#f6f6f6;font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;color:#111">`
    + `<div style="max-width:560px;margin:0 auto;padding:24px 16px">`
    + `<div style="font-weight:800;font-size:18px;margin-bottom:16px">`
    + `<img src="${SITE_URL}/brand/symbol-orange.png" alt="" width="21" height="24" style="display:inline-block;vertical-align:-4px;margin-right:8px;border:0">${esc(SITE_NAME)}</div>`
    + `<div style="background:#fff;border-radius:16px;padding:24px;font-size:15px;line-height:1.5">${body}</div>`
    + `<div style="color:#999;font-size:12px;margin-top:16px;line-height:1.5">${footer}</div>`
    + `</div></body></html>`;
}

/** Підвал: чому прийшов лист і як відписатись (для листів, на які людина підписалась) */
function footer(kind: 'agent' | 'alerts' | 'transactional', unsub?: string | null) {
  const base = kind === 'agent'
    ? 'You get this because you list properties on Hogarli. Change notifications in your dashboard → Profile.'
    : kind === 'alerts'
      ? 'You get this because you saved a search or a listing on Hogarli.'
      : 'You get this because you contacted an agent on Hogarli.';
  const link = unsub && kind !== 'transactional'
    ? ` <a href="${esc(`${SITE_URL}/unsubscribe?t=${unsub}&what=${kind === 'agent' ? 'leads' : 'alerts'}`)}" style="color:#999">Unsubscribe</a>`
    : '';
  return esc(base) + link;
}

/** Підвал добірки для гостя без акаунта: відписка саме від цього пошуку (0058) */
const guestFooter = (token: string) => esc('You get this because you subscribed to this search on Hogarli.')
  + ` <a href="${esc(`${SITE_URL}/search-alert?a=stop&t=${encodeURIComponent(token)}`)}" style="color:#999">Unsubscribe</a>`;

/**
 * Номер для wa.me: лише цифри; 8-значний гондураський без коду країни — з +504.
 * Порожній рядок — номера немає або він закороткий.
 */
export function waNumber(phone: unknown): string {
  const d = String(phone ?? '').replace(/\D/g, '');
  if (d.length === 8) return `504${d}`;
  return d.length >= 10 ? d : '';
}


/** Кнопка «Відповісти у WhatsApp» з готовим першим повідомленням іспанською (більшість покупців — з Гондурасу). */
function waReply(p: Payload, c?: Card): string {
  const n = waNumber(p.phone);
  if (!n) return '';
  const first = String(p.name ?? '').trim().split(/\s+/)[0];
  const about = c?.development || c?.title || 'la propiedad';
  const text = `Hola${first ? ` ${first}` : ''}, gracias por su consulta sobre ${about} en Hogarli. ¿Cuándo le queda bien conversar?`;
  return `https://wa.me/${n}?text=${encodeURIComponent(text)}`;
}

const plain = (lines: (string | false | undefined | null)[]) => lines.filter(Boolean).join('\n');

export function render(kind: string, p: Payload, unsub?: string | null): Message | null {
  switch (kind) {
    case 'lead_agent': {
      const c = p.listing as Card;
      const visit = p.channel === 'visit' && p.visitAt;
      // без ЖК — перегляд вторинки з ріелтором (0069), а не візит у відділ продажів
      const viewing = visit && !c.development;
      const subject = visit ? `${viewing ? 'Viewing' : 'Visit'} booked: ${p.name} · ${fmtVisit(p.visitAt)}` : `New enquiry: ${c.title}`;
      const wa = waReply(p, c);
      const code = leadCode(p.id);
      const details: [string, unknown][] = [
        ['From', p.name], ['Phone', p.phone], ['Email', p.email],
        ['Channel', viewing ? 'Viewing booked online' : CHANNEL[p.channel] ?? p.channel],
        ['Lead code', code],
        ['Visit', visit ? when(p.visitAt) : ''], ['Interested in', (p.interests ?? []).join(', ')],
        ['Prefers', p.contactVia], ['Message', p.message],
      ];
      return {
        subject,
        html: layout(`<p style="margin:0 0 12px"><b>${viewing ? 'A buyer booked a viewing of this property. Confirm the time with them.' : visit ? 'A buyer booked a visit to your sales office.' : 'A buyer sent an enquiry.'}</b> Reply quickly: most buyers contact two or three agents.</p>`
          + `<table style="border-collapse:collapse;font-size:14px">${rows(details)}</table>`
          + (wa ? `<p style="margin:16px 0 0">${button(wa, 'Reply on WhatsApp')}</p>` : '')
          + cardHtml(c, 'Open listing') + button(dashboard, 'Open enquiries'), footer('agent', unsub)),
        text: plain([subject, '', ...details.filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`), '', wa && `Reply on WhatsApp: ${wa}`, listingUrl(c), dashboard]),
        telegram: plain([viewing ? 'Viewing booked' : visit ? 'Visit booked' : 'New enquiry', c.title, `${p.name} · ${p.phone}`,
          p.email, visit && when(p.visitAt), p.message && `“${String(p.message).slice(0, 300)}”`, code && `Code ${code}`,
          wa && `WhatsApp: ${wa}`, listingUrl(c)]),
      };
    }
    case 'lead_remind_agent': {
      const subject = `Reminder: get back to ${p.name}`;
      const details: [string, unknown][] = [['Phone', p.phone], ['Email', p.email], ['Listing', p.listingTitle]];
      return {
        subject,
        html: layout(`<p style="margin:0 0 12px"><b>You asked to be reminded about this enquiry.</b></p>`
          + `<table style="border-collapse:collapse;font-size:14px">${rows(details)}</table>`
          + button(`${SITE_URL}/agent?tab=leads`, 'Open enquiries'), footer('agent', unsub)),
        text: plain([subject, '', ...details.filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`), '', `${SITE_URL}/agent?tab=leads`]),
        telegram: plain(['Reminder: get back to', `${p.name} · ${p.phone}`, p.listingTitle, `${SITE_URL}/agent?tab=leads`]),
      };
    }
    case 'lead_receipt': {
      const c = p.listing as Card;
      const visit = p.channel === 'visit' && p.visitAt;
      const a = p.agent ?? {};
      // підписка на новини ЖК — теж заявка (див. developments/[id]/subscribe), але лист інший
      const subscribed = /^Subscribed to /.test(String(p.message ?? ''));
      const viewing = visit && !c.development;
      const subject = visit ? `Your ${viewing ? 'viewing' : 'visit'} is booked: ${fmtVisit(p.visitAt)}`
        : subscribed ? `You’re subscribed to ${c.development || c.title} updates` : `We sent your enquiry: ${c.title}`;
      const contacts: [string, unknown][] = [['Agent', a.name], ['Phone', a.phone], ['WhatsApp', a.whatsapp], ['Visit', visit ? when(p.visitAt) : ''],
        // код Hogarli: назвати його відділу продажів — так ми бачимо, що угода прийшла із сайту
        ['Your Hogarli code', subscribed ? '' : leadCode(p.id)]];
      const manage = visit && p.manageToken ? manageUrl(p.manageToken) : '';
      return {
        subject,
        html: layout(`<p style="margin:0 0 12px">Hi ${esc(p.name)},</p><p style="margin:0 0 12px">`
          + (viewing ? 'Your viewing is booked. The agent will confirm it with you.'
            : visit ? 'Your visit to the sales office is booked. The sales team will confirm it with you.'
            : subscribed ? 'The sales team will write to you about price changes, offers and construction progress.'
              : 'Your enquiry went straight to the listing agent. Most agents reply the same day.')
          + `</p><table style="border-collapse:collapse;font-size:14px">${rows(contacts)}</table>`
          + (manage ? `<p style="margin:16px 0 0">${button(manage, viewing ? 'Change or cancel the viewing' : 'Change or cancel the visit')}</p>` : '')
          + cardHtml(c, 'View the property'), footer('transactional')),
        text: plain([subject, '', ...contacts.filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`), '',
          manage && `Change or cancel: ${manage}`, listingUrl(c)]),
        telegram: '',
        ics: visit ? visitIcs(p, 0) : undefined,
      };
    }
    case 'visit_reminder_agent':
    case 'visit_reminder':
      return visitMessage(kind === 'visit_reminder_agent', p, unsub);
    case 'agency_invite': {
      const role = ROLE_NAMES[p.role] ?? 'agent';
      const url = `${SITE_URL}/invite/${p.token}`;
      const subject = `${p.inviter || 'A colleague'} invited you to ${p.agency} on ${SITE_NAME}`;
      const body = `${p.inviter || 'A colleague'} invited you to join ${p.agency} as ${role}. `
        + 'Accept the invitation with your agent account (or create one with this email) — the link works for 14 days.';
      return {
        subject,
        html: layout(`<p style="margin:0 0 12px">${esc(body)}</p><p style="margin:0 0 12px">${button(url, 'Accept the invitation')}</p>`
          + `<p style="margin:0;color:#777;font-size:13px">If you didn’t expect this, ignore this email.</p>`,
          esc('You get this because someone invited this email address to their agency on Hogarli.')),
        text: plain([subject, '', body, url]),
        telegram: '',
      };
    }
    case 'developer_handover': {
      const url = `${SITE_URL}/developer/claim/${p.token}`;
      const subject = `Take over the ${p.developer} page on ${SITE_NAME}`;
      const projects = Number(p.projects) || 0;
      const body = `${p.inviter || 'The current owner'} is handing over the company page of ${p.developer} to you. `
        + (projects ? `Its ${projects} project${projects === 1 ? '' : 's'} and their units come along. ` : '')
        + 'Sign in or create an account and take it over — the link works for 30 days.';
      return {
        subject,
        html: layout(`<p style="margin:0 0 12px">${esc(body)}</p><p style="margin:0 0 12px">${button(url, 'Take over the page')}</p>`
          + `<p style="margin:0;color:#777;font-size:13px">If you didn’t expect this, ignore this email.</p>`,
          esc('You get this because someone sent this email address a developer page handover on Hogarli.')),
        text: plain([subject, '', body, url]),
        telegram: '',
      };
    }
    case 'account_invite':
      return accountInvite(p);
    case 'price_drop': {
      const c = p as unknown as Card;
      const was = Number(p.oldPrice) || 0;
      const pct = was > 0 ? Math.round((1 - Number(c.price) / was) * 100) : 0;
      const subject = `Price drop${pct > 0 ? ` −${pct}%` : ''}: ${c.title}`;
      return {
        subject,
        html: layout(`<p style="margin:0 0 12px">A property you saved is now cheaper: <s style="color:#999">${esc(usd.format(was))}</s> → <b>${esc(price(c))}</b>.</p>${cardHtml(c)}`,
          footer('alerts', unsub)),
        text: plain([subject, `${usd.format(was)} → ${price(c)}`, listingUrl(c)]),
        telegram: '',
      };
    }
    case 'saved_search': {
      const items = (p.items ?? []) as Card[];
      const more = Math.max(0, Number(p.count) - items.length);
      const url = `${SITE_URL}/listings${p.query ? `?${p.query}` : ''}`;
      const subject = `${p.count} new ${p.count === 1 ? 'property' : 'properties'} for “${p.title}”`;
      return {
        subject,
        html: layout(`<p style="margin:0 0 12px">New on Hogarli for your saved search <b>${esc(p.title)}</b>:</p>`
          + items.map((c) => cardHtml(c)).join('')
          + (more ? `<p style="margin:0 0 12px">and ${more} more.</p>` : '') + button(url, 'See all results'),
          p.searchUnsub ? guestFooter(p.searchUnsub) : footer('alerts', unsub)),
        text: plain([subject, '', ...items.map((c) => `${c.title} · ${price(c)}\n${listingUrl(c)}`), '', url,
          p.searchUnsub && `Unsubscribe: ${SITE_URL}/search-alert?a=stop&t=${encodeURIComponent(p.searchUnsub)}`]),
        telegram: '',
      };
    }
    case 'search_confirm': {
      // подвійне підтвердження підписки гостя (міграція 0058)
      const confirm = `${SITE_URL}/search-alert?a=confirm&t=${encodeURIComponent(String(p.token ?? ''))}`;
      const results = `${SITE_URL}/listings${p.query ? `?${p.query}` : ''}`;
      const subject = `Confirm your search alert: ${p.title}`;
      const body = `Confirm that you want an email when new properties match “${p.title}” on ${SITE_NAME}. `
        + 'We send at most one email a day, and only when something new appears.';
      return {
        subject,
        html: layout(`<p style="margin:0 0 12px">${esc(body)}</p><p style="margin:0 0 12px">${button(confirm, 'Confirm the alert')}</p>`
          + `<p style="margin:0;color:#777;font-size:13px">The link works for 7 days. <a href="${esc(results)}" style="color:#777">See the current results</a>.</p>`,
          esc('You get this because someone entered this email address to follow a search on Hogarli. If it wasn’t you, ignore this email: nothing will be sent without confirmation.')),
        text: plain([subject, '', body, `Confirm: ${confirm}`, '', `Current results: ${results}`]),
        telegram: '',
      };
    }
    case 'moderation': {
      const c = p as unknown as Card;
      const subject = `Listing waiting for review: ${c.title}`;
      const dup = p.duplicateOf ? `Possible duplicate of ${SITE_URL}/listings/${p.duplicateOf}` : '';
      return {
        subject,
        html: layout(`<p style="margin:0 0 12px">A new listing is waiting for review before it goes live.</p>`
          + (dup ? `<p style="margin:0 0 12px;color:#b45309">${esc(dup)}</p>` : '')
          + cardHtml(c, 'Open listing') + button(`${SITE_URL}/admin`, 'Open moderation'), footer('agent', unsub)),
        text: plain([subject, dup, listingUrl(c), `${SITE_URL}/admin`]),
        telegram: plain(['Listing to review', c.title, price(c), dup, listingUrl(c)]),
      };
    }
    case 'review_result': {
      const c = p as unknown as Card;
      const ok = p.review === 'approved';
      const subject = ok ? `Your listing is live: ${c.title}` : `Your listing needs changes: ${c.title}`;
      const body = ok ? 'Your listing passed review and is now visible to buyers.'
        : 'Your listing didn’t pass review and is not visible to buyers yet. Fix it and send it for review again.';
      return {
        subject,
        html: layout(`<p style="margin:0 0 12px">${esc(body)}</p>`
          + (p.note ? `<p style="margin:0 0 12px"><b>Reviewer’s note:</b> ${esc(p.note)}</p>` : '')
          + cardHtml(c, 'Open listing') + button(dashboard, 'Open my listings'), footer('agent', unsub)),
        text: plain([subject, body, p.note && `Note: ${p.note}`, listingUrl(c)]),
        telegram: plain([ok ? 'Listing approved' : 'Listing needs changes', c.title, p.note && `Note: ${p.note}`, listingUrl(c)]),
      };
    }
    case 'verification_request': {
      const what = VERIFY_WHAT[p.subjectKind] ?? 'profile';
      const subject = `Verification request: ${p.subjectName} (${what})`;
      const body = `${p.subjectName} sent ${Number(p.documents) || 0} document(s) to get the verified badge on their ${what} profile.`;
      return {
        subject,
        html: layout(`<p style="margin:0 0 12px">${esc(body)}</p>` + button(`${SITE_URL}/admin?tab=verification`, 'Open the verification queue'), footer('agent', unsub)),
        text: plain([subject, body, `${SITE_URL}/admin?tab=verification`]),
        telegram: plain(['Verification request', `${p.subjectName} · ${what}`, `${SITE_URL}/admin?tab=verification`]),
      };
    }
    case 'verification_result': {
      const ok = p.decision === 'approved';
      const what = VERIFY_WHAT[p.subjectKind] ?? 'profile';
      const subject = ok ? `${p.subjectName} is verified on ${SITE_NAME}` : `Verification needs more: ${p.subjectName}`;
      const body = ok
        ? `We checked the documents for your ${what} profile. The verified badge now shows on your page, cards and listings.`
        : `We couldn’t verify your ${what} profile yet. Read the note below, then send the documents again from your dashboard.`;
      const cta = p.subjectKind === 'developer' ? `${SITE_URL}/agent?tab=developer` : p.subjectKind === 'agency' ? `${SITE_URL}/agent?tab=team` : `${SITE_URL}/agent?tab=profile`;
      return {
        subject,
        html: layout(`<p style="margin:0 0 12px">${esc(body)}</p>`
          + (p.note ? `<p style="margin:0 0 12px"><b>Reviewer’s note:</b> ${esc(p.note)}</p>` : '')
          + button(cta, 'Open my dashboard'), footer('agent', unsub)),
        text: plain([subject, body, p.note && `Note: ${p.note}`, cta]),
        telegram: plain([ok ? 'Verified' : 'Verification needs more', p.subjectName, p.note && `Note: ${p.note}`]),
      };
    }
    case 'report': {
      const c = p as unknown as Card;
      const subject = `Listing reported: ${REASONS[p.reason] ?? p.reason}`;
      return {
        subject,
        html: layout(`<p style="margin:0 0 12px">A visitor reported a listing: <b>${esc(REASONS[p.reason] ?? p.reason)}</b>.</p>`
          + (p.message ? `<p style="margin:0 0 12px">“${esc(p.message)}”</p>` : '')
          + cardHtml(c, 'Open listing') + button(`${SITE_URL}/admin`, 'Open reports'), footer('agent', unsub)),
        text: plain([subject, p.message, listingUrl(c)]),
        telegram: plain(['Listing reported', REASONS[p.reason] ?? p.reason, p.message, listingUrl(c)]),
      };
    }
    case 'expiring': {
      const c = p as unknown as Card;
      const subject = `Still available? ${c.title} expires ${dateOnly(p.expiresAt)}`;
      const body = `Your listing stops showing to buyers on ${dateOnly(p.expiresAt)}. If it’s still available, renew it for another 90 days in your dashboard; if it’s sold, mark it as sold.`;
      return {
        subject,
        html: layout(`<p style="margin:0 0 12px">${esc(body)}</p>${cardHtml(c, 'Open listing')}${button(dashboard, 'Renew in my listings')}`, footer('agent', unsub)),
        text: plain([subject, body, dashboard]),
        telegram: plain(['Listing expires soon', c.title, `Renew it: ${dashboard}`]),
      };
    }
    case 'promo_ending':
    case 'promo_ended':
      return promoMessage(kind === 'promo_ended', p, unsub);
    case 'weekly_report': {
      // понеділковий звіт ріелтору чи забудовнику (0068) — таке пересилають керівнику
      const n = (k: string) => Number(p[k] ?? 0);
      const delta = (now: number, prev: number) => (prev > 0 ? ` (${now >= prev ? '+' : ''}${Math.round(((now - prev) / prev) * 100)}% vs previous week)` : '');
      const subject = `Your week on ${SITE_NAME}: ${n('views')} views, ${n('leads')} enquiries`;
      const details: [string, unknown][] = [
        ['Views', `${n('views')}${delta(n('views'), n('viewsPrev'))}`],
        ['Phone and messenger taps', n('contacts')],
        ['Enquiries', `${n('leads')}${delta(n('leads'), n('leadsPrev'))}`],
        ['Office visits booked', n('visits')],
        ['Enquiries still waiting for a reply', n('unanswered') || ''],
      ];
      const top = (Array.isArray(p.top) ? p.top : []) as { title: string; views: number }[];
      const topHtml = top.length
        ? `<p style="margin:16px 0 6px"><b>Most viewed</b></p><table style="border-collapse:collapse;font-size:14px">${rows(top.map((x) => [x.title, `${x.views} views`]))}</table>`
        : '';
      return {
        subject,
        html: layout(`<p style="margin:0 0 12px"><b>${esc(p.from)} – ${esc(p.to)}</b></p>`
          + `<table style="border-collapse:collapse;font-size:14px">${rows(details)}</table>${topHtml}`
          + button(`${SITE_URL}/agent?tab=analytics`, 'Open analytics'), footer('agent', unsub)),
        text: plain([subject, `${p.from} – ${p.to}`, '', ...details.filter(([, v]) => v !== '').map(([k, v]) => `${k}: ${v}`),
          ...top.map((x) => `${x.title}: ${x.views} views`), '', `${SITE_URL}/agent?tab=analytics`]),
        telegram: '',
      };
    }
    case 'review_request': {
      // через тиждень після звернення (міграція 0068): один лист на пару покупець–агент
      const agent = String(p.agentName || 'your agent');
      const url = `${SITE_URL}/agents/${encodeURIComponent(String(p.agentId ?? ''))}#reviews`;
      const subject = `How was ${agent}? Leave a short review`;
      const about = p.listingTitle ? ` about “${p.listingTitle}”` : '';
      const body = `A week ago you contacted ${agent}${about} on Hogarli. Did they answer, show the property, tell the truth about it? Two lines from you help the next buyer pick the right agent.`;
      return {
        subject,
        html: layout(`<p style="margin:0 0 16px">${esc(body)}</p>${button(url, 'Leave a review')}`, footer('alerts', unsub)),
        text: plain([subject, '', body, '', url]),
        telegram: '',
      };
    }
    case 'dev_news': {
      // нова новина ЖК для тих, хто стежить (0068)
      const url = `${SITE_URL}/developments/${encodeURIComponent(String(p.slug ?? ''))}/news`;
      const subject = `${p.development}: ${p.title}`;
      const photo = typeof p.photo === 'string' && /^https?:\/\//.test(p.photo)
        ? `<img src="${esc(p.photo)}" alt="" width="520" style="display:block;width:100%;max-width:520px;height:auto;border-radius:12px;margin:0 0 12px">`
        : '';
      return {
        subject,
        html: layout(`${photo}<div style="font-weight:700;font-size:17px;margin:0 0 8px">${esc(p.title)}</div>`
          + (p.body ? `<p style="margin:0 0 16px;white-space:pre-line">${esc(p.body)}</p>` : '')
          + button(url, `Open ${p.development} news`), footer('alerts', unsub)),
        text: plain([subject, '', p.body, '', url]),
        telegram: '',
      };
    }
    case 'dev_month_report': {
      // щомісячний звіт забудовнику по кожному ЖК (0077) — його пересилають власнику компанії
      const list = (Array.isArray(p.projects) ? p.projects : []) as Payload[];
      const total = (k: string) => list.reduce((a, x) => a + (Number(x[k]) || 0), 0);
      const delta = (now: number, prev: number) => (prev > 0 ? ` (${now >= prev ? '+' : ''}${Math.round(((now - prev) / prev) * 100)}%)` : '');
      const SOURCE: Record<string, string> = { internal: 'Hogarli search', direct: 'Direct and shared links', search: 'Google', social: 'Social media', other: 'Other sites' };
      const subject = `Your month on ${SITE_NAME}: ${total('views')} views, ${total('leads')} enquiries`;
      const block = (x: Payload) => {
        const sources = Object.entries((x.sources ?? {}) as Record<string, number>).sort((a, b) => b[1] - a[1])
          .map(([k, v]) => `${SOURCE[k] ?? k} ${v}`).join(', ');
        const details: [string, unknown][] = [
          ['Views', `${Number(x.views) || 0}${delta(Number(x.views) || 0, Number(x.viewsPrev) || 0)}`],
          ['Phone and WhatsApp taps', Number(x.contacts) || 0],
          ['Enquiries', `${Number(x.leads) || 0}${delta(Number(x.leads) || 0, Number(x.leadsPrev) || 0)}`],
          ['Sales office visits booked', Number(x.visits) || ''],
          ['Marked as sold', Number(x.deals) || ''],
          ['Following the project', Number(x.followers) || ''],
          ['Where views came from', sources],
          ['Among projects in ' + String(x.city || 'the city'), Number(x.cityTotal) > 1
            ? `#${x.cityRank} of ${x.cityTotal} by views (average ${x.cityAvg})` : ''],
        ];
        return { title: String(x.name), url: `${SITE_URL}/developments/${encodeURIComponent(String(x.slug ?? ''))}`, details };
      };
      const blocks = list.map(block);
      const tip = total('leads') === 0
        ? 'No enquiries this month. Projects with prices, a payment plan and fresh construction photos get most of the enquiries on Hogarli.'
        : 'Reply to new enquiries within an hour: buyers usually contact two or three projects.';
      return {
        subject,
        html: layout(`<p style="margin:0 0 12px"><b>${esc(p.from)} – ${esc(p.to)}</b></p>`
          + blocks.map((b) => `<div style="border:1px solid #eee;border-radius:16px;padding:16px;margin:12px 0">`
            + `<div style="font-weight:700;font-size:16px;margin-bottom:8px"><a href="${esc(b.url)}" style="color:#111">${esc(b.title)}</a></div>`
            + `<table style="border-collapse:collapse;font-size:14px">${rows(b.details)}</table></div>`).join('')
          + `<p style="margin:12px 0 16px">${esc(tip)}</p>`
          + button(`${SITE_URL}/agent?tab=analytics`, 'Open analytics'), footer('agent', unsub)),
        text: plain([subject, `${p.from} – ${p.to}`, '', ...blocks.flatMap((b) => [b.title,
          ...b.details.filter(([, v]) => v !== '').map(([k, v]) => `  ${k}: ${v}`), b.url, '']), tip, `${SITE_URL}/agent?tab=analytics`]),
        telegram: '',
      };
    }
    case 'dev_price_alert': {
      // ціни знизились або зʼявились нові квартири в ЖК, за яким людина стежить (0077)
      const url = `${SITE_URL}/developments/${encodeURIComponent(String(p.slug ?? ''))}`;
      const drops = (Array.isArray(p.drops) ? p.drops : []).slice(0, 5) as Payload[];
      const fresh = Number(p.fresh) || 0;
      const subject = drops.length
        ? `${p.development}: lower prices on ${drops.length} ${drops.length === 1 ? 'unit' : 'units'}`
        : `${p.development}: ${fresh} new ${fresh === 1 ? 'unit' : 'units'} for sale`;
      const lines: [string, unknown][] = drops.map((d) => [String(d.title), `${usd.format(Number(d.oldPrice) || 0)} → ${usd.format(Number(d.price) || 0)}`]);
      return {
        subject,
        html: layout(`<p style="margin:0 0 12px">News from <b>${esc(p.development)}</b>, a project you follow.</p>`
          + (lines.length ? `<table style="border-collapse:collapse;font-size:14px">${rows(lines)}</table>` : '')
          + (fresh ? `<p style="margin:12px 0">${fresh} new ${fresh === 1 ? 'unit is' : 'units are'} now for sale.</p>` : '')
          + `<p style="margin:16px 0 0">${button(url, `Open ${p.development}`)}</p>`, footer('alerts', unsub)),
        text: plain([subject, '', ...lines.map(([k, v]) => `${k}: ${v}`), fresh ? `${fresh} new units for sale` : '', '', url]),
        telegram: '',
      };
    }
    default:
      return null;
  }
}

/* ---------- кінець просування (міграція 0061) ---------- */

/** «Закінчується за 3 дні» / «скінчилось»: результати кампанії й кнопка «продовжити» в кабінеті. */
function promoMessage(ended: boolean, p: Payload, unsub?: string | null): Message {
  const product = isPromoProduct(p.product) ? PROMO_PRODUCTS[p.product].label : 'Promotion';
  const what = `${product} · ${(KIND_LABEL[p.kind as PromoKind] ?? 'item').toLowerCase()}`;
  const name = String(p.targetName || 'your item');
  const renewUrl = `${SITE_URL}/agent?tab=promote&renew=${encodeURIComponent(String(p.campaignId ?? ''))}`;
  const subject = ended
    ? `Promotion ended: ${name}`
    : `Promotion ends ${dateOnly(p.endsAt)}: ${name}`;
  const lead = ended
    ? `The ${product} promotion for “${name}” ended on ${dateOnly(p.endsAt)}. It no longer gets the extra placement.`
    : `The ${product} promotion for “${name}” ends on ${dateOnly(p.endsAt)}. Extend it now so it keeps its place without a gap.`;
  const results: [string, unknown][] = [
    ['Promotion', what], ['Impressions', Number(p.impressions) || 0], ['Page visits', Number(p.clicks) || 0],
  ];
  const cta = ended ? 'Promote again' : 'Extend promotion';
  return {
    subject,
    html: layout(`<p style="margin:0 0 12px">${esc(lead)}</p>`
      + `<table style="border-collapse:collapse;font-size:14px;margin:0 0 16px">${rows(results)}</table>`
      + button(renewUrl, cta), footer('agent', unsub)),
    text: plain([subject, '', lead, ...results.map(([k, v]) => `${k}: ${v}`), '', `${cta}: ${renewUrl}`]),
    telegram: plain([ended ? 'Promotion ended' : 'Promotion ends soon', name, `${cta}: ${renewUrl}`]),
  };
}

/* ---------- візити й запрошення (міграція 0055) ---------- */

const manageUrl = (token: string) => `${SITE_URL}/visit/${token}`;

const ROLE_NAMES: Record<string, string> = {
  owner: 'an owner', manager: 'a manager', editor: 'a listing editor', leads: 'a leads manager', agent: 'an agent',
};

/**
 * Нагадування й зміни візиту. event: '24h' (типово, як у 0050), '1h', 'rescheduled', 'cancelled' (скасував покупець),
 * 'cancelled_by_team'. Покупцю — посилання «змінити чи скасувати», ріелтору — ще й у Telegram.
 */
function visitMessage(agent: boolean, p: Payload, unsub?: string | null): Message {
  const c = p.listing as Card;
  const event = String(p.event || '24h');
  const place = c.development || c.title;
  // без ЖК — перегляд вторинки з ріелтором (0069)
  const viewing = !c.development;
  const manage = !agent && p.manageToken && !/cancel/.test(event) ? manageUrl(p.manageToken) : '';
  const was = p.oldVisitAt ? when(p.oldVisitAt) : '';
  const head: Record<string, string> = agent ? {
    '24h': `Reminder: visit tomorrow, ${fmtVisit(p.visitAt)}`,
    '1h': `In 1 hour: visit ${fmtVisit(p.visitAt)}`,
    rescheduled: `Visit moved: ${p.name} · ${fmtVisit(p.visitAt)}`,
    cancelled: `Visit cancelled: ${p.name} · ${fmtVisit(p.visitAt)}`,
  } : {
    '24h': `Reminder: visit tomorrow, ${fmtVisit(p.visitAt)}`,
    '1h': `Your visit starts in 1 hour: ${fmtVisit(p.visitAt)}`,
    rescheduled: `Your visit is moved to ${fmtVisit(p.visitAt)}`,
    cancelled: `Your visit on ${fmtVisit(p.visitAt)} is cancelled`,
    cancelled_by_team: `${viewing ? 'The agent' : 'The sales office'} cancelled your visit on ${fmtVisit(p.visitAt)}`,
  };
  const what = agent ? ({
    '24h': viewing ? `${p.name} (${p.phone}) is coming to view ${c.title} ${when(p.visitAt)}.`
      : `${p.name} (${p.phone}) is coming to the sales office ${when(p.visitAt)}.`,
    '1h': viewing ? `${p.name} (${p.phone}) is coming to view ${c.title} in about an hour, ${when(p.visitAt)}.`
      : `${p.name} (${p.phone}) is coming to the sales office in about an hour, ${when(p.visitAt)}.`,
    rescheduled: `${p.name} (${p.phone}) moved the visit${was ? ` from ${was}` : ''} to ${when(p.visitAt)}.`,
    cancelled: `${p.name} (${p.phone}) cancelled the visit ${when(p.visitAt)}. The slot is free again.`,
  } as Record<string, string>)[event] ?? '' : ({
    '24h': `Your visit to ${place} is ${when(p.visitAt)}.`,
    '1h': `Your visit to ${place} starts in about an hour, ${when(p.visitAt)}.`,
    rescheduled: `Your visit to ${place}${was ? ` is moved from ${was}` : ' is moved'} to ${when(p.visitAt)}.`,
    cancelled: `You cancelled your visit to ${place} on ${when(p.visitAt)}. You can book another time on the property page.`,
    cancelled_by_team: viewing
      ? `The agent cancelled your viewing of ${place} on ${when(p.visitAt)}. They will contact you to agree on another time, or you can book one on the property page.`
      : `The sales office of ${place} cancelled your visit on ${when(p.visitAt)}. They will contact you to agree on another time, or you can book one on the property page.`,
  } as Record<string, string>)[event] ?? '';
  const subject = head[event] ?? head['24h'];
  return {
    subject,
    html: layout(`<p style="margin:0 0 12px">${esc(what)}</p>`
      + (manage ? `<p style="margin:0 0 12px">${button(manage, viewing ? 'Change or cancel the viewing' : 'Change or cancel the visit')}</p>` : '')
      + cardHtml(c, agent ? 'Open listing' : 'View the property'), footer(agent ? 'agent' : 'transactional', unsub)),
    text: plain([subject, '', what, manage && `Change or cancel: ${manage}`, listingUrl(c)]),
    telegram: agent ? plain([subject, what, listingUrl(c)]) : '',
    // перенесений візит — оновлений файл з тим самим UID: календар пересуне подію, а не додасть другу
    ics: !agent && event === 'rescheduled' && p.leadId ? visitIcs(p, seqNow()) : undefined,
  };
}

/**
 * .ics для листа покупцю. UID — за id заявки (як і файл на /visit/<token>), адреса офісу —
 * з visit_lookup (дописує processOutbox), інакше назва ЖК і район.
 */
function visitIcs(p: Payload, sequence: number) {
  const c = p.listing as Card;
  const leadId = String(p.leadId || p.id || '');
  if (!leadId || !p.visitAt || Number.isNaN(Date.parse(p.visitAt))) return undefined;
  const place = c?.development || c?.title || SITE_NAME;
  return buildIcs(visitEvent({
    uid: visitUid(leadId), visitAt: p.visitAt, place,
    address: p.location || [c?.development, c?.neighborhood].filter(Boolean).join(', '),
    manageUrl: p.manageToken ? manageUrl(p.manageToken) : undefined,
    agent: p.agent ?? null, sequence, kind: c?.development ? 'office' : 'viewing',
  }));
}

/**
 * Акаунт, який завів для людини адмін Hogarli (міграція 0081): одноразове посилання на /claim/<token>.
 * Мову обирає адмін (більшість клієнтів — іспаномовні), тож лист — EN або ES, без змішування.
 */
function accountInvite(p: Payload): Message {
  const es = p.lang === 'es';
  const url = `${SITE_URL}/claim/${p.token}`;
  const first = String(p.name ?? '').trim().split(/\s+/)[0];
  const company = String(p.company ?? '').trim();
  const until = p.expiresAt
    ? new Date(p.expiresAt).toLocaleDateString(es ? 'es-HN' : 'en-US', { day: 'numeric', month: 'long' })
    : '';
  const what = es
    ? (p.kind === 'agency' ? `la agencia ${company}` : p.kind === 'developer' ? `la página de ${company}` : 'su perfil de agente')
    : (p.kind === 'agency' ? `the agency ${company}` : p.kind === 'developer' ? `the ${company} page` : 'your realtor profile');
  const subject = es
    ? `${company || 'Su cuenta'} en ${SITE_NAME}: active su acceso`
    : `${company || 'Your account'} on ${SITE_NAME}: activate your access`;
  const hello = es ? `Hola${first ? ` ${first}` : ''}:` : `Hi${first ? ` ${first}` : ''},`;
  const body = es
    ? `El equipo de ${SITE_NAME} preparó ${what} por usted. Para entrar, cree su contraseña o continúe con Google con este correo; todo pasa a su cuenta.`
    : `The ${SITE_NAME} team has set up ${what} for you. To get in, create your password or continue with Google using this email, and everything moves to your account.`;
  const expiry = es
    ? `El enlace es personal, funciona una sola vez${until ? ` y vence el ${until}` : ''}. Si vence, pídanos uno nuevo.`
    : `The link is personal, works once${until ? ` and expires on ${until}` : ''}. If it expires, ask us for a new one.`;
  const cta = es ? 'Activar mi cuenta' : 'Activate my account';
  const ignore = es ? 'Si no esperaba este correo, ignórelo: sin su clic no pasa nada.'
    : 'If you didn’t expect this email, ignore it: nothing happens without your click.';
  const foot = es ? `Recibe este correo porque el equipo de ${SITE_NAME} creó una cuenta para esta dirección.`
    : `You get this because the ${SITE_NAME} team set up an account for this address.`;
  return {
    subject,
    html: layout(`<p style="margin:0 0 12px">${esc(hello)}</p><p style="margin:0 0 12px">${esc(body)}</p>`
      + `<p style="margin:0 0 16px">${button(url, cta)}</p>`
      + `<p style="margin:0 0 8px;color:#777;font-size:13px">${esc(expiry)}</p>`
      + `<p style="margin:0;color:#777;font-size:13px">${esc(ignore)}</p>`, esc(foot)),
    text: plain([subject, '', hello, body, '', `${cta}: ${url}`, '', expiry, ignore]),
    telegram: '',
  };
}
