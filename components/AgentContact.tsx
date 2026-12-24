'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import Icon from './Icon';
import FavButton from './FavButton';
import { toast } from './Toaster';
import { fmtPrice, telegramHref } from '@/lib/format';
import type { Agency, Agent, Listing } from '@/lib/types';
import Avatar from './Avatar';
import ReportListing from './ReportListing';
import StickyContactBar from './StickyContactBar';
import { useLang, useT } from './LangProvider';
import { useMoney } from './CurrencyProvider';
import { useLp } from './useLp';
import { gaLead } from '@/lib/gtag';
import { openAuth } from '@/lib/auth-modal';
import GuestSearchAlert from './GuestSearchAlert';
import Turnstile, { captchaToken } from './Turnstile';
import ViewingSlots from './ViewingSlots';
import AddToCalendar from './AddToCalendar';
import ClaimListings from './ClaimListings';
import { formatPhone, intlDigits, telLink, waLink } from '@/lib/phone';
import PhoneInput from './PhoneInput';
import { hasContact, siteLabel } from '@/lib/listingContact';


/* Фірмові знаки месенджерів — залиті, на відміну від лінійних іконок Icon. */
export const WhatsAppMark = () => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden focusable="false">
    <path d="M12 2.2a9.7 9.7 0 0 0-8.4 14.6L2.3 21.7l5-1.3A9.7 9.7 0 1 0 12 2.2zm0 17.7a8 8 0 0 1-4.1-1.1l-.3-.2-3 .8.8-2.9-.2-.3A8 8 0 1 1 12 19.9zm4.4-6c-.2-.1-1.4-.7-1.7-.8-.2-.1-.4-.1-.5.1l-.8 1c-.1.2-.3.2-.5.1a6.6 6.6 0 0 1-3.3-2.9c-.2-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.5-.4h-.5a.9.9 0 0 0-.7.3 2.8 2.8 0 0 0-.9 2.1 4.9 4.9 0 0 0 1 2.6 11.2 11.2 0 0 0 4.3 3.8c1.6.7 2.2.7 3 .6.5-.1 1.4-.6 1.6-1.1.2-.6.2-1 .1-1.1l-.5-.3z" />
  </svg>
);
export const ViberMark = () => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden focusable="false">
    <path d="M11.4 1.6c-2 0-6.2.3-8.5 2.4C1.2 5.7.6 8.2.5 11.3c-.1 3.1-.1 8.9 5.5 10.5v2.4s0 1 .6 1.2c.8.2 1.2-.5 1.9-1.3l1.3-1.5c3.8.3 6.7-.4 7-.5.8-.3 5.1-.8 5.8-6.5.7-5.9-.4-9.6-2.3-11.3C19.7 3.8 17.6 1.7 11.4 1.6zm.5 1.8c5.3.1 7.2 1.8 7.7 2.3 1.6 1.4 2.4 4.7 1.8 9.6-.6 4.7-4 5-4.6 5.2-.3.1-2.8.7-6.1.5l-3.3 3.6v-3.7c-4.6-1.3-4.5-6.1-4.4-8.6.1-2.6.6-4.7 2-6.1C7 4 10.5 3.4 11.9 3.4zm.3 2.6a.4.4 0 0 0 0 .8 5 5 0 0 1 5.1 5.3.4.4 0 1 0 .8 0 5.8 5.8 0 0 0-5.9-6.1zm-3.6.7a1 1 0 0 0-.6.2c-.6.5-1.2 1-1 1.8.1.5 1.4 3.6 4.4 6 1.8 1.4 3.5 2 4.4 2.3.7.2 1.4-.4 1.9-1 .3-.4.3-.9-.1-1.2l-1.8-1.3c-.4-.3-1-.2-1.2.1l-.5.7c-.2.3-.7.3-.7.3-3.2-.8-4-4-4-4s0-.5.3-.7l.7-.5c.3-.2.5-.8.2-1.2L9.3 7a.9.9 0 0 0-.7-.3zm4 .9a.4.4 0 0 0 0 .8 3.2 3.2 0 0 1 3.2 3.3.4.4 0 1 0 .8 0 4 4 0 0 0-4-4.1zm.3 1.6a.4.4 0 0 0 0 .8c.8.1 1.2.5 1.3 1.3a.4.4 0 1 0 .8-.1 2.1 2.1 0 0 0-2.1-2z" />
  </svg>
);
export const TelegramMark = () => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden focusable="false">
    <path d="M21.6 3.4 2.9 10.6c-1.3.5-1.3 1.2-.2 1.6l4.8 1.5 1.8 5.6c.2.6.1.9.8.9.5 0 .7-.2 1-.5l2.4-2.3 4.9 3.6c.9.5 1.6.2 1.8-.8l3.2-15.2c.3-1.3-.5-1.9-1.8-1.6zM8.8 13.9l9.8-6.2c.5-.3.9-.1.5.2l-8.2 7.4-.3 3.4z" />
  </svg>
);

export default function AgentContact({ agent, agency, listing, listingUrl, isFav = false, me, topic, fromPrice, extra, visitHref, website, sticky = false }: {
  agent: Agent; listing: Listing;
  /** Про що питають у месенджері, якщо не про сам обʼєкт — напр. про весь ЖК */
  topic?: string;
  /** Для ЖК: найнижча ціна серед квартир — показуємо «From» замість ціни одного юніта */
  fromPrice?: number | null;
  /** Агенція, від імені якої опубліковано обʼєкт, — для шапки картки */
  agency?: Agency | null;
  /** Повна адреса сторінки обʼєкта — для копіювання і тексту повідомлення в месенджері */
  listingUrl: string;
  isFav?: boolean;
  me?: { name: string; phone: string; email: string } | null;
  /** Додатковий блок під «Request a viewing» — напр. статус продажів ЖК */
  extra?: React.ReactNode;
  /** ЖК з графіком відділу продажів: запис на візит на вільний час */
  visitHref?: string;
  /** ЖК: сайт проєкту — кнопкою поруч із месенджерами, над формою (як у LUN) */
  website?: string;
  /** Панель WhatsApp / дзвінок / перегляд унизу екрана на телефоні — лише одна на сторінку */
  sticky?: boolean;
}) {
  const lp = useLp();
  const t = useT();
  const lang = useLang();
  const money = useMoney();
  const [shown, setShown] = useState(false);
  // форма відкрита одразу: прихована за посиланням, її відкрили двічі за місяць
  const [formOpen, setFormOpen] = useState(true);
  const formSeen = useRef(false);
  const [alertOpen, setAlertOpen] = useState(false);
  const msgRef = useRef<HTMLTextAreaElement>(null);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  // перегляд вторинки на конкретний час (0069): ISO-момент і підпис «Thu, Nov 5 · 10:30»
  const [viewAt, setViewAt] = useState('');
  const [viewLabel, setViewLabel] = useState('');
  const [byVideo, setByVideo] = useState(false);
  const [booked, setBooked] = useState('');

  // коли картка зʼявилась: сервер відсіює «відправки» швидші за людину (lib/guard.ts)
  const shownAt = useRef(0);
  useEffect(() => { shownAt.current = Date.now(); }, []);

  // картка ЖК стоїть на першій вільній квартирі, але говорить про весь будинок
  const forBuilding = topic !== undefined;
  const hasUnits = forBuilding;
  const price = forBuilding ? fromPrice ?? 0 : listing.price;
  const dropped = !hasUnits && listing.oldPrice > listing.price;
  const perSqft = !hasUnits && listing.deal === 'sale' && listing.sqft > 0
    ? money.perArea(listing.price, listing.sqft) : '';
  const place = [listing.address, listing.neighborhood].filter(Boolean).join(', ');

  // готові питання під угоду: покупця й орендаря цікавить різне
  // ріелтор може вимкнути перегляди для оголошення (0112): тоді без вибору часу й питання «показати цього тижня»
  const viewings = forBuilding || listing.viewings !== false;
  const quick = (listing.deal === 'rent'
    ? ['Is it still available?', 'When can I move in?', 'What deposit is required?', 'Can I see it this week?']
    : ['Is it still available?', 'Can I see it this week?', 'Is the price negotiable?', 'Can you send more photos?'])
    .filter((q) => viewings || q !== 'Can I see it this week?');

  // «схожі» для листів: та сама угода, тип і район, ціна ±25%
  const similarQuery = new URLSearchParams({
    deal: listing.deal, type: listing.type,
    ...(listing.neighborhood ? { neighborhoods: listing.neighborhood } : {}),
    ...(listing.price > 0 ? {
      priceMin: String(Math.round(listing.price * 0.75)), priceMax: String(Math.round(listing.price * 1.25)),
    } : {}),
  }).toString();
  const similarTitle = [listing.deal === 'rent' ? t('Rentals') : t('For sale'), listing.neighborhood || listing.island]
    .filter(Boolean).join(', ');

  /*
   * Імпорт з іншого сайту (міграція 0104): обʼєкт веде агент джерела, а не власник облікового запису.
   * Тоді в картці — його ім'я й офіс і кнопка на оригінал (якщо посилання є), де покупець сам відкриє телефон;
   * чужі телефон і месенджери власника не показуємо, щоб не плутати. Заявка з форми — як і раніше, сюди.
   * Якщо відомий робочий номер агента джерела (0105) — телефон і WhatsApp ведуть на нього.
   */
  const src = listing.sourceAgent && listing.sourceAgent !== agent.name
    ? { name: listing.sourceAgent, office: listing.sourceOffice ?? '', url: listing.sourceUrl, site: listing.sourceName || listing.sourceOffice || '' }
    : null;

  const phone = src ? listing.sourceAgentPhone ?? '' : agent.phone;
  const msg = t('Hi {name}, I\'m interested in "{what}" ', { name: (src?.name ?? agent.name).split(' ')[0], what: topic ?? listing.title })
    + `${topic ? '' : `(${fmtPrice(listing.price, listing.deal, lang)}) `}— ${listingUrl}`;
  // WhatsApp — основний канал на цьому ринку; без окремого номера пробуємо звичайний телефон
  const waHref = waLink(src ? phone : (intlDigits(agent.whatsapp) ? agent.whatsapp : agent.phone), msg);
  const viberHref = !src && agent.viber && intlDigits(agent.viber) ? `viber://chat?number=%2B${intlDigits(agent.viber)}` : '';
  const tgHref = !src && agent.telegram ? telegramHref(agent.telegram) : '';
  const messengers = [
    waHref && { key: 'wa', href: waHref, label: 'WhatsApp', mark: <WhatsAppMark /> },
    viberHref && { key: 'viber', href: viberHref, label: 'Viber', mark: <ViberMark /> },
    tgHref && { key: 'tg', href: tgHref, label: 'Telegram', mark: <TelegramMark /> },
  ].filter(Boolean) as { key: string; href: string; label: string; mark: React.ReactNode }[];

  // для GA4: картка ЖК — звернення про весь будинок, ціна «від»
  const gaTarget = {
    listingId: listing.id, agentId: agent.id, price,
    developmentId: forBuilding ? listing.developmentId : null,
  };

  /** Відмітка для аналітики ріелтора: який канал зв'язку обрали. */
  function track(kind: 'phone' | 'whatsapp' | 'viber' | 'telegram' | 'share' | 'form_open') {
    fetch('/api/track', {
      method: 'POST', keepalive: true,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ listingId: listing.id, kind }),
    }).catch(() => {});
    // канал звʼязку — це лід і для GA4; «поділитись» і відкриття форми — ще ні
    if (kind !== 'share' && kind !== 'form_open') gaLead(kind, gaTarget);
  }

  /** Розмова піде в месенджері; тут лишаємо відмітку, щоб ріелтор і платформа бачили звернення. */
  function noteWhatsApp() {
    fetch('/api/leads', {
      method: 'POST',
      keepalive: true,   // запит має пережити перехід у месенджер
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ listingId: listing.id, channel: 'whatsapp', ts: shownAt.current }),
    }).catch(() => {});
  }

  async function copyLink() {
    track('share');
    try {
      await navigator.clipboard.writeText(listingUrl);
      toast(t('Link copied'));
    } catch {
      toast(listingUrl);
    }
  }

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setSending(true);
    if (viewAt) {
      // запис на слот: та сама заявка-візит, що й у ЖК — з листом, .ics і нагадуваннями
      const res = await fetch(`/api/listings/${listing.id}/viewing`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          visitAt: viewAt, name: fd.get('name'), phone: fd.get('phone'), email: fd.get('email') || me?.email,
          message: fd.get('message'), contactVia: 'whatsapp',
          interests: [byVideo ? 'Video call viewing' : 'In-person viewing'],
          website: fd.get('website'), ts: shownAt.current,
        }),
      });
      setSending(false);
      if (res.ok) {
        setBooked(viewAt); setSent(true);
        toast(t('Viewing booked'));
        gaLead('form', gaTarget);
        return;
      }
      const error = (await res.json().catch(() => ({}))).error;
      toast(error ? t(error) : t('Something went wrong'));
      if (res.status === 400 && /time/i.test(error ?? '')) { setViewAt(''); setViewLabel(''); }
      return;
    }
    const res = await fetch('/api/leads', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        listingId: listing.id,
        name: fd.get('name'), phone: fd.get('phone'),
        email: fd.get('email') || me?.email, message: fd.get('message'),
        website: fd.get('website'), ts: shownAt.current, captcha: captchaToken(fd),
      }),
    });
    setSending(false);
    if (res.ok) { setSent(true); toast(t('Enquiry sent to the agent')); gaLead('form', gaTarget); }
    else toast(t((await res.json().catch(() => ({}))).error ?? 'Something went wrong'));
  }

  // додатковий контакт оголошення (0130); сайт ЖК важливіший за сайт обʼєкта
  const xc = listing.contact ?? {};
  const siteUrl = website || xc.website || '';
  // сайт без «https://www.» і кінцевого «/» — як підпис кнопки
  const site = siteUrl ? siteLabel(siteUrl) : '';
  const extraPerson = hasContact(xc) && Boolean(xc.phone || xc.email);
  const btnCount = messengers.length + (site ? 1 : 0);

  return (
    <aside className="cc-wrap" id="contact">
      <div className="cc">
        {agency && (
          <Link className="cc__brand" href={lp(`/agency/${agency.id}`)} style={{ background: agency.brand }}>
            <span>{agency.name}</span>
          </Link>
        )}

        <div className="cc__body">
          <div className="cc__top">
            <div className="cc__price">
              {price > 0 ? (
                <>
                  {hasUnits && <span className="cc__from">{t('From')}</span>}
                  {money.price(price, listing.deal, lang)}
                </>
              ) : t('Price on request')}
              {dropped && <Icon name="arrowDown" size={26} className="ico cc__drop" aria-label={t('Price reduced')} />}
            </div>
            <div className="cc__acts">
              <button className="cc__act" onClick={copyLink} aria-label={t('Copy link')} title={t('Copy link')}>
                <Icon name="link" size={26} />
              </button>
              {!forBuilding && <FavButton listingId={listing.id} initial={isFav} className="cc__act cc__fav" size={26} />}
            </div>
          </div>

          {(dropped || perSqft) && (
            <div className="cc__sub">
              {dropped && <s className="cc__old">{money.price(listing.oldPrice, listing.deal, lang)}</s>}
              {perSqft && <span className="cc__per">{perSqft}</span>}
            </div>
          )}

          {place && <div className="cc__addr">{place}</div>}

          {src ? (
            <div className="cc__agent">
              <Avatar src="" name={src.name} />
              <div>
                <span className="cc__name">{src.name}</span>
                {src.office && <span className="cc__org cc__org--plain">{src.office}</span>}
                {/* импорт (0116): агент источника может забрать объявление себе */}
              </div>
            </div>
          ) : (
          <div className="cc__agent">
            <Link href={lp(`/agents/${agent.id}`)}><Avatar src={agent.avatar} name={agent.name} /></Link>
            <div>
              <Link className="cc__name" href={lp(`/agents/${agent.id}`)}>{agent.name}</Link>
              {agent.agencyId
                ? <Link className="cc__org" href={lp(`/agency/${agent.agencyId}`)}>{agency?.name || agent.agency}</Link>
                : <span className="cc__org cc__org--plain">{agent.agency || t('Independent agent')}</span>}
            </div>
          </div>
          )}

          {src?.url && (
            <a className="cc__btn cc__btn--site cc__btn--src" href={src.url} target="_blank" rel="noreferrer nofollow"
              onClick={() => gaLead('agency_link', gaTarget)}>
              <Icon name="phone" size={22} /> <span className="cc__lbl">{t('Contacts on {site}', { site: src.site })}</span>
            </a>
          )}

          {!src && agent.verified && (
            <div className="cc__verified">
              {t('Verified agent')}
              <span className="cc__badge" title={t('Licence and ID checked by Hogarli')}>
                <Icon name="check" size={14} strokeWidth={2.6} /> ID
              </span>
            </div>
          )}

          {phone && (shown ? (
            <a className="cc__btn cc__btn--phone" href={telLink(phone)}>
              <Icon name="phone" size={22} /> <span className="cc__lbl">{formatPhone(phone)}</span>
            </a>
          ) : (
            <button className="cc__btn cc__btn--phone" onClick={() => { setShown(true); track('phone'); }}>
              <Icon name="phone" size={22} /> <span className="cc__lbl">{t('Show phone')}</span>
            </button>
          ))}

          {(messengers.length > 0 || site) && (
            <div className={`cc__msgs ${btnCount % 2 ? 'cc__msgs--odd' : ''}`}>
              {messengers.map((m, i) => (
                <a key={m.key} className={`cc__btn cc__btn--${m.key}`} href={m.href} target="_blank" rel="noreferrer"
                  onClick={() => {
                    track(m.key === 'wa' ? 'whatsapp' : m.key === 'viber' ? 'viber' : 'telegram');
                    if (m.key === 'wa') noteWhatsApp();
                  }}>
                  {/* на пів ширини картки влазить лише назва месенджера */}
                  {m.mark} <span className="cc__lbl">{btnCount % 2 && i === 0 ? t('Message on {app}', { app: m.label }) : m.label}</span>
                </a>
              ))}
              {site && (
                <a className="cc__btn cc__btn--site" href={siteUrl} target="_blank" rel="noopener noreferrer nofollow"
                  title={t(website ? 'Project website' : 'Property website')}>
                  <Icon name="globe" size={22} /> <span className="cc__lbl">{site}</span>
                </a>
              )}
            </div>
          )}

          {extraPerson && (
            <div className="cc__extra">
              <span className="cc__extra-cap">{t('Also contact')}</span>
              {(xc.name || xc.label) && (
                <div className="cc__extra-who">
                  {xc.name && <b>{xc.name}</b>}
                  {xc.label && <span>{xc.label}</span>}
                </div>
              )}
              {xc.phone && (
                <a className="cc__extra-row" href={telLink(xc.phone)} onClick={() => track('phone')}>
                  <Icon name="phone" size={16} /> {formatPhone(xc.phone)}
                </a>
              )}
              {xc.phone && waLink(xc.phone) && (
                <a className="cc__extra-row" href={waLink(xc.phone)} target="_blank" rel="noreferrer" onClick={() => track('whatsapp')}>
                  <Icon name="chat" size={16} /> WhatsApp
                </a>
              )}
              {xc.email && (
                <a className="cc__extra-row" href={`mailto:${xc.email}`}>
                  <Icon name="inbox" size={16} /> {xc.email}
                </a>
              )}
            </div>
          )}

        </div>
      </div>

      <div className="cc__links">
        {visitHref && (
          <Link className="cc__link" href={visitHref}>
            <Icon name="headset" size={20} /> <span>{t('Book a visit to the sales office')}</span>
          </Link>
        )}
        {!formOpen && (
          <button className="cc__link" onClick={() => setFormOpen(true)} aria-expanded={formOpen}>
            <Icon name={viewings ? 'calendar' : 'chat'} size={20} /> <span>{t(viewings ? 'Request a viewing' : 'Ask a question')}</span>
          </button>
        )}
        <ReportListing listingId={listing.id} email={me?.email} />
      </div>

      {formOpen && (
        <div className="cc cc__form" id="enquiry">
          {sent && booked ? (
            <div className="small note-ok vslots__done">
              <span><Icon name="check" size={16} className="ico ico--ok" /> {t('Viewing booked for {when}. We emailed you the details and a link to change or cancel it; the agent will confirm.', { when: viewLabel })}</span>
              <AddToCalendar uid={`viewing-${listing.id}-${Date.parse(booked)}@hogarli`} visitAt={booked} kind="viewing"
                place={listing.title} address={place} agent={{ name: agent.name, phone: agent.phone }} />
            </div>
          ) : sent ? (
            <div className="small note-ok">
              <Icon name="check" size={16} className="ico ico--ok" /> {t('Sent. The agent sees your enquiry in their dashboard and will reply — most respond same day.')}
            </div>
          ) : (
            <form onSubmit={submit} style={{ display: 'grid', gap: 10 }}
              onFocus={() => { if (!formSeen.current) { formSeen.current = true; track('form_open'); } }}>
              <div style={{ fontWeight: 700 }}>{t('Ask about this property')}</div>
              {/* готові питання: один дотик замість набору тексту на телефоні */}
              <div className="cc__quick">
                {quick.map((q) => (
                  <button key={q} type="button" className="cc__q" onClick={() => {
                    const el = msgRef.current;
                    if (!el) return;
                    const line = t(q);
                    if (!el.value.includes(line)) el.value = el.value.trim() ? `${el.value.trim()} ${line}` : line;
                    el.focus();
                  }}>{t(q)}</button>
                ))}
              </div>
              {/* вторинка: вільні слоти ріелтора; квартири ЖК записуються у відділ продажів */}
              {!forBuilding && !listing.developmentId && viewings && (
                <ViewingSlots agentId={agent.id} value={viewAt} onChange={(iso, label) => { setViewAt(iso); setViewLabel(label); }} />
              )}
              {viewAt && (
                <label className="small vslots__video">
                  <input type="checkbox" checked={byVideo} onChange={(e) => setByVideo(e.target.checked)} /> {t('Show it to me on a video call (I am abroad)')}
                </label>
              )}
              <textarea ref={msgRef} className="input" name="message" rows={3} placeholder={t(viewAt ? 'Anything the agent should know (optional)' : viewings ? 'Your question, or when you would like to see it' : 'Your question')} maxLength={2000}
                defaultValue={topic ? `${t('Interested in {what}.', { what: topic })} ` : undefined} />
              <input className="input" name="name" placeholder={t('Your name')} defaultValue={me?.name ?? ''} required maxLength={120} autoComplete="name" />
              <PhoneInput name="phone" placeholder={t('Phone / WhatsApp')} aria-label={t('Phone / WhatsApp')} defaultValue={me?.phone ?? ''} required />
              {/* на запис з часом пошта обовʼязкова: туди йде підтвердження й посилання «змінити чи скасувати» */}
              <input className="input" name="email" type="email" placeholder={viewAt ? 'Email *' : t('Email (optional)')} defaultValue={me?.email ?? ''}
                maxLength={200} autoComplete="email" required={Boolean(viewAt)} />
              {/* приманка для ботів: людина цього поля не бачить і не заповнює */}
              <input className="hp" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" />
              <Turnstile />
              <button className="btn btn--primary btn--block" disabled={sending}>
                {sending ? t('Sending…') : viewAt ? t('Book viewing · {when}', { when: viewLabel }) : t('Send enquiry')}
              </button>
              <span className="tiny muted">
                {t('By sending you agree to be contacted about this property.')}
                {me ? ` ${t('It will appear in your account under “My enquiries”.')}` : ''}
              </span>
            </form>
          )}
        </div>
      )}

      {!forBuilding && (
        <div className="cc__alerts">
          <button className="cc__link" onClick={() => setAlertOpen(true)}>
            <Icon name="bell" size={20} /> <span>{t('Email me similar homes')}</span>
          </button>
          {!me && (
            <button className="cc__link" onClick={() => openAuth('signup', 'buyer')}>
              <Icon name="arrowDown" size={20} /> <span>{t('Tell me if the price drops')}</span>
            </button>
          )}
        </div>
      )}
      {alertOpen && <GuestSearchAlert title={similarTitle} query={similarQuery} onClose={() => setAlertOpen(false)} />}

      {extra}

      {sticky && (
        <StickyContactBar waHref={waHref} telHref={telLink(phone)} visitHref={visitHref} viewings={viewings}
          onWhatsApp={() => { track('whatsapp'); noteWhatsApp(); }}
          onCall={() => track('phone')}
          onBook={() => {
            setFormOpen(true);
            // форма зʼявляється після рендеру — тоді й прокручуємо до неї
            setTimeout(() => document.getElementById('enquiry')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 60);
          }} />
      )}
    </aside>
  );
}
