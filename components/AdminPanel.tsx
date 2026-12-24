'use client';
import AdminAnalytics from './AdminAnalytics';
import AdminModal from './AdminModal';
import { usePaged } from './usePaged';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import RowActions from './RowActions';
import { usePins } from './usePins';
import ConfirmAction, { type Ask } from './ConfirmAction';
import Icon from './Icon';
import ListingForm from './ListingForm';
import Photo from './Photo';
import { toast } from './Toaster';
import { DEAL_LABELS, fmtDate, fmtNumber, fmtPrice } from '@/lib/format';
import { QUALITY_CHECKS, type QualityKey } from '@/lib/quality';
import { lifecycle } from '@/lib/lifecycle';
import type { AdminLogEntry, Agency, Agent, Lead, Listing, Review, Session } from '@/lib/types';
import Avatar from './Avatar';
import FeaturedAdmin, { StarButton } from './FeaturedAdmin';
import ModerationAdmin from './ModerationAdmin';
import VerificationAdmin from './VerificationAdmin';
import PromoAdmin from './PromoAdmin';
import StatusAdmin from './StatusAdmin';
import ContentDesk from './ContentDesk';
import MapPlacesAdmin from './MapPlacesAdmin';
import BillingAdmin from './BillingAdmin';
import AccountsAdmin from './AccountsAdmin';
import ListingClaimsAdmin from './ListingClaimsAdmin';
import CompaniesAdmin from './CompaniesAdmin';
import SiteSettingsAdmin from './SiteSettingsAdmin';
import TabStrip from './TabStrip';
import RehostPhotos from './RehostPhotos';
import BrokenPhotos from './BrokenPhotos';
import { SkInline, SkRows } from './Skeleton';
import EmptyState from './EmptyState';
import PersonDetails from './PersonDetails';
import AgencyAdmin from './AgencyAdmin';
import PhoneInput from './PhoneInput';
import Select from './Select';

export type Tab = 'overview' | 'moderation' | 'verification' | 'analytics' | 'featured' | 'promotions' | 'billing' | 'developments' | 'companies' | 'listings' | 'leads' | 'agencies' | 'accounts' | 'claims' | 'users' | 'reviews' | 'places' | 'settings' | 'status' | 'log' | 'blog';
type Quality = Record<QualityKey, number>;
type Owner = { id: string; name: string; agency: string };
type Overview = {
  listings: number; hidden: number; agencies: number; reviews: number; leads: number;
  newLeads: number; views: number; agents: number; buyers: number;
  unverifiedAgents: number; suspended: number; quality: Quality;
  pending: number; reports: number; verifications?: number;
};
type AgencyRowData = { agency: Agency; agents: number; listings: number };

/** Розділи згруповані за тим, навіщо адмін сюди заходить; у кожного своя іконка. */
const GROUPS: { title: string; items: { v: Tab; label: string; ico: string }[] }[] = [
  { title: 'Work', items: [
    { v: 'overview', label: 'Overview', ico: 'grid' },
    { v: 'moderation', label: 'Moderation', ico: 'flag' },
    { v: 'verification', label: 'Verification', ico: 'verified' },
    { v: 'leads', label: 'Enquiries', ico: 'inbox' },
  ] },
  { title: 'Catalog', items: [
    { v: 'listings', label: 'Listings', ico: 'home' },
    { v: 'companies', label: 'Developers', ico: 'building' },
    { v: 'developments', label: 'Projects', ico: 'crane' },
    { v: 'featured', label: 'Featured', ico: 'star' },
    { v: 'reviews', label: 'Reviews', ico: 'chat' },
    { v: 'places', label: 'Map places', ico: 'pin' },
    { v: 'blog', label: 'Blog', ico: 'newspaper' },
  ] },
  { title: 'People', items: [
    { v: 'users', label: 'People', ico: 'users' },
    { v: 'agencies', label: 'Agencies', ico: 'briefcase' },
    { v: 'accounts', label: 'Accounts', ico: 'key' },
    { v: 'claims', label: 'Claims', ico: 'download' },
  ] },
  { title: 'Money', items: [
    { v: 'promotions', label: 'Promotions', ico: 'sparkle' },
    { v: 'billing', label: 'Billing', ico: 'wallet' },
  ] },
  { title: 'System', items: [
    { v: 'analytics', label: 'Analytics', ico: 'chart' },
    { v: 'settings', label: 'Settings', ico: 'sliders' },
    { v: 'status', label: 'Status', ico: 'bolt' },
    { v: 'log', label: 'Log', ico: 'list' },
  ] },
];
const ADMIN_TABS: Tab[] = GROUPS.flatMap((g) => g.items.map((i) => i.v));
const LABEL = new Map(GROUPS.flatMap((g) => g.items.map((i) => [i.v, i.label] as const)));

/** «1 realtors» виглядало як помилка — тримаємо однину окремо. */
const plural = (n: number, one: string, many = `${one}s`) => `${n === 1 ? one : many} ${n === 1 ? 'is' : 'are'}`;

const has = (haystack: (string | undefined)[], needle: string) =>
  !needle || haystack.some((h) => (h ?? '').toLowerCase().includes(needle.toLowerCase()));

export default function AdminPanel({ session }: { session: Session }) {
  // Вкладка живе в адресі (?tab=…): оновлення сторінки, «назад» і посилання з листів ведуть туди ж
  const params = useSearchParams();
  const fromUrl = params.get('tab') as Tab | null;
  const tab: Tab = fromUrl && ADMIN_TABS.includes(fromUrl) ? fromUrl : 'overview';
  // фільтр, з яким відкрити вкладку («Show» в Overview → Listings з потрібною перевіркою), теж в адресі
  const filterFromUrl = params.get('filter') ?? 'all';
  const setTab = useCallback((next: Tab, filter = 'all') => {
    const q = new URLSearchParams();
    if (next !== 'overview') q.set('tab', next);
    if (filter !== 'all') q.set('filter', filter);
    const qs = q.toString();
    window.history.pushState(null, '', qs ? `?${qs}` : window.location.pathname);
  }, []);
  // лічильники для меню: що чекає на адміна, видно з будь-якого розділу
  const [counts, setCounts] = useState<Partial<Overview>>({});
  const [overview, setOverview] = useState<Overview | null>(null);
  const [listings, setListings] = useState<Listing[]>([]);
  const [owners, setOwners] = useState<Owner[]>([]);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [agencies, setAgencies] = useState<AgencyRowData[]>([]);
  const [users, setUsers] = useState<Agent[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [log, setLog] = useState<AdminLogEntry[]>([]);
  // агенції, які цей адмін закріпив — нагорі таблиці й на вкладці «Pinned»
  const agencyPins = usePins('agency');
  // «Edit agency»: профіль, команда, оголошення й тариф однієї агенції
  const [agencyOpen, setAgencyOpen] = useState<string | null>(null);
  const [logOpen, setLogOpen] = useState<AdminLogEntry | null>(null);
  const [busy, setBusy] = useState(false);

  // пошук і фільтри живуть на клієнті: списки й так приходять цілком
  const [q, setQ] = useState('');
  const [state, setState] = useState('all');
  // Rent / sale у списку оголошень — окремо від вкладок стану, лічильники вкладок рахуються вже з ним
  const [deal, setDeal] = useState<'' | Listing['deal']>('');

  const [ask, setAsk] = useState<Ask | null>(null);
  const [editing, setEditing] = useState<Listing | null>(null);
  const [adding, setAdding] = useState(false);
  const [editingUser, setEditingUser] = useState<Agent | null>(null);
  // «Account details» — клік по рядку в People
  const [viewingUser, setViewingUser] = useState<Agent | null>(null);
  const [creatingAccount, setCreatingAccount] = useState(false);

  const load = useCallback(async (which: Tab) => {
    // ці вкладки вантажать себе самі
    if (which === 'analytics' || which === 'accounts' || which === 'claims' || which === 'featured' || which === 'developments' || which === 'companies' || which === 'promotions' || which === 'billing' || which === 'moderation' || which === 'verification') return;
    setBusy(true);
    const d = await fetch(`/api/admin?section=${which}`).then((r) => r.json());
    if (which === 'overview') { setOverview(d.overview); setCounts(d.overview ?? {}); }
    if (which === 'listings') { setListings(d.items ?? []); setOwners(d.owners ?? []); }
    if (which === 'leads') setLeads(d.items ?? []);
    if (which === 'agencies') setAgencies(d.items ?? []);
    if (which === 'users') setUsers(d.items ?? []);
    if (which === 'reviews') setReviews(d.items ?? []);
    if (which === 'log') setLog(d.items ?? []);
    setBusy(false);
  }, []);

  useEffect(() => { load(tab); }, [tab, load]);
  useEffect(() => {
    if (tab === 'overview') return;
    fetch('/api/admin?section=overview').then((r) => r.json()).then((d) => setCounts(d.overview ?? {})).catch(() => {});
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- лише раз при вході
  // новий розділ — чистий пошук, інакше «нічого не знайдено» без видимої причини
  useEffect(() => {
    setQ(''); setState(filterFromUrl); setDeal('');
    setEditing(null); setAdding(false); setEditingUser(null); setViewingUser(null); setCreatingAccount(false);
  }, [tab, filterFromUrl]);

  async function act(body: Record<string, unknown>, message: string) {
    const res = await fetch('/api/admin', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    const d = await res.json().catch(() => ({}));
    toast(res.ok ? message : d.error ?? 'Not allowed');
    load(tab);
  }

  /** Дія з підтвердженням: причина їде в журнал разом із записом. */
  const confirmAct = (a: Omit<Ask, 'onConfirm'>, body: Record<string, unknown>, message: string) =>
    setAsk({ ...a, onConfirm: (reason) => act({ ...body, reason }, message) });

  const ownerOf = useMemo(() => new Map(owners.map((o) => [o.id, o])), [owners]);

  // Фільтри-чипи: кожен варіант — предикат, щоб і відфільтрувати, і порахувати скільки в ньому
  const listingIs = useCallback((l: Listing, st: string) => {
    // Live / Hidden — те саме, що бачать покупці (lifecycle): чернетка чи «на перевірці» з active=true — не Live
    if (st === 'live') return lifecycle(l).public;
    if (st === 'hidden') return !lifecycle(l).public;
    if (st === 'featured') return l.featured;
    const check = QUALITY_CHECKS.find((c) => c.filter === st);
    return check ? check.test(l) : true;
  }, []);
  const userIs = (u: Agent, st: string) =>
    st === 'agents' ? u.role === 'agent'
      : st === 'buyers' ? u.role === 'user'
        : st === 'admins' ? u.isAdmin
          : st === 'authors' ? !!u.isAuthor
          : st === 'suspended' ? !u.active
            : st === 'unverified' ? !u.verified && u.role === 'agent'
              : true;
  // «Handled» — будь-яка стадія воронки після new (міграція 0053)
  const leadIs = (l: Lead, st: string) => (st === 'new' ? l.status === 'new' : st === 'done' ? l.status !== 'new' : true);
  const agencyIs = ({ agency }: AgencyRowData, st: string) =>
    st === 'pinned' ? agencyPins.isPinned(agency.id)
      : st === 'verified' ? agency.verified : st === 'unverified' ? !agency.verified : true;

  const dealListings = useMemo(() => (deal ? listings.filter((l) => l.deal === deal) : listings), [listings, deal]);
  const filteredListings = useMemo(() => dealListings.filter((l) => {
    if (!listingIs(l, state)) return false;
    const o = ownerOf.get(l.agentId);
    return has([l.title, l.neighborhood, l.address, l.sourceName, o?.name, o?.agency], q);
  }), [dealListings, state, q, ownerOf, listingIs]);
  const filteredUsers = users.filter((u) => userIs(u, state) && has([u.name, u.email, u.agency], q));
  const filteredLeads = leads.filter((l) => leadIs(l, state) && has([l.name, l.phone, l.email, l.listingTitle, l.agentName], q));
  const filteredAgencies = agencyPins.pinFirst(
    agencies.filter((x) => agencyIs(x, state) && has([x.agency.name, x.agency.email, x.agency.phone], q)), (x) => x.agency.id);

  /** Пошук + чипи зі лічильниками замість селекта: видно всі стани й скільки в кожному. */
  function toolbar<T>(placeholder: string, list: T[], is: (x: T, st: string) => boolean,
    options: { v: string; label: string; hideEmpty?: boolean; group?: string }[], extra?: React.ReactNode) {
    let lastGroup: string | undefined;
    return (
      <>
        <div className="crm-tabs adm-tabs" role="tablist">
          {options.map((o) => {
            const n = o.v === 'all' ? list.length : list.filter((x) => is(x, o.v)).length;
            if (o.hideEmpty && n === 0 && state !== o.v) return null;
            // роздільник між групами (стан оголошення | перевірки якості) — перед першою видимою вкладкою нової групи
            const sep = lastGroup !== undefined && (o.group ?? '') !== lastGroup;
            lastGroup = o.group ?? '';
            return (
              <span key={o.v} style={{ display: 'contents' }}>
                {sep && <span className="crm-tabs__sep" aria-hidden />}
                <button type="button" role="tab" aria-selected={state === o.v}
                  className={`crm-tab ${state === o.v ? 'is-on' : ''} ${n === 0 ? 'is-zero' : ''}`} onClick={() => setState(o.v)}>
                  {o.label} <span className="crm-tab__n">{busy ? <SkInline width={16} /> : fmtNumber(n)}</span>
                </button>
              </span>
            );
          })}
        </div>
        <div className="adm-bar">
          <div className="dash-filters__search adm-search">
            <Icon name="search" size={16} />
            <input className="input" type="search" value={q} placeholder={placeholder} onChange={(e) => setQ(e.target.value)} />
          </div>
          {extra}
        </div>
      </>
    );
  }

  /** Оранжевий лічильник у меню — лише там, де щось чекає на рішення адміна. */
  const badge = (t: Tab) =>
    t === 'moderation' ? (counts.pending ?? 0) + (counts.reports ?? 0)
      : t === 'verification' ? counts.verifications ?? 0
        : t === 'leads' ? counts.newLeads ?? 0
          : 0;

  // кожна таблиця — свої сторінки; фільтр, пошук чи інший розділ повертають на першу
  const resetKey = `${tab}|${state}|${q}|${deal}`;
  const pgListings = usePaged(filteredListings, resetKey);
  const pgLeads = usePaged(filteredLeads, resetKey);
  const pgAgencies = usePaged(filteredAgencies, resetKey);
  const pgUsers = usePaged(filteredUsers, resetKey);
  const pgReviews = usePaged(reviews, resetKey);
  const pgLog = usePaged(log, resetKey);

  return (
    <div className="wrap dash dash--admin">
      <TabStrip>
        {GROUPS.map((g) => (
          <div key={g.title} className="sidenav__group" role="group" aria-label={g.title}>
            <span className="sidenav__title">{g.title}</span>
            {g.items.map((t) => {
              const n = badge(t.v);
              return (
                <a key={t.v} href={t.v === 'overview' ? '/admin' : `/admin?tab=${t.v}`} className={tab === t.v ? 'is-active' : ''}
                  aria-current={tab === t.v ? 'page' : undefined}
                  onClick={(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); setTab(t.v); }}>
                  <Icon name={t.ico} size={18} /> {t.label}
                  {n > 0 && <span className="sidenav__count is-alert">{fmtNumber(n)}</span>}
                </a>
              );
            })}
          </div>
        ))}
      </TabStrip>

      <div>
        <div className="adm-head">
          <h1>{LABEL.get(tab)}</h1>
          {tab === 'accounts' && (
            <button className="btn btn--orange adm-head__act" onClick={() => setCreatingAccount(true)}>
              <Icon name="plus" size={18} /> Create account
            </button>
          )}
          {tab === 'listings' && (
            <button className="btn btn--orange adm-head__act" disabled={owners.length === 0}
              title={owners.length === 0 ? 'There is no realtor account to list under yet' : undefined}
              onClick={() => { setEditing(null); setAdding(true); }}>
              <Icon name="plus" size={18} /> Add listing
            </button>
          )}
        </div>

        {tab === 'analytics' && <AdminAnalytics />}

        {tab === 'verification' && <VerificationAdmin />}

        {tab === 'overview' && (
          overview ? (
            <>
              {/* Цифри платформи — плитки як категорії на головній: клік веде в розділ */}
              <div className="adm-kpis">
                {([
                  { label: 'Listings', n: overview.listings, ico: 'home', go: () => setTab('listings') },
                  { label: 'Hidden', n: overview.hidden, ico: 'close', go: () => setTab('listings', 'hidden') },
                  { label: 'Views, all time', n: overview.views, ico: 'eye', go: () => setTab('analytics') },
                  { label: 'Enquiries', n: overview.leads, ico: 'inbox', go: () => setTab('leads') },
                  { label: 'Agencies', n: overview.agencies, ico: 'briefcase', go: () => setTab('agencies') },
                  { label: 'Realtors', n: overview.agents, ico: 'users', go: () => setTab('users', 'agents') },
                  { label: 'Buyers', n: overview.buyers, ico: 'user', go: () => setTab('users', 'buyers') },
                  { label: 'Reviews', n: overview.reviews, ico: 'chat', go: () => setTab('reviews') },
                ]).map((k) => (
                  <button key={k.label} type="button" className="tile adm-kpi" onClick={k.go}>
                    <span className="tile__ico"><Icon name={k.ico} size={22} /></span>
                    <span className="adm-kpi__n">{fmtNumber(k.n)}</span>
                    <span className="adm-kpi__l">{k.label}</span>
                  </button>
                ))}
              </div>

              {/* Рядок із нулем — це не «увага», а шум: показуємо лише те, що справді чекає.
                  Перший пункт — головна справа дня, він на темній картці з помаранчевою кнопкою, як промо на головній */}
              {(() => {
                const one = (n: number, a: string, b: string) => (n === 1 ? a : b);
                const rows = [
                  overview.pending > 0 && {
                    key: 'pending', n: overview.pending, ico: 'flag', cta: 'Review listings',
                    title: `${one(overview.pending, 'listing is', 'listings are')} waiting for review`,
                    hint: 'New listings from realtors who are not verified yet, and possible duplicates',
                    go: () => setTab('moderation'),
                  },
                  overview.reports > 0 && {
                    key: 'reports', n: overview.reports, ico: 'flag', cta: 'Open reports',
                    title: `open ${one(overview.reports, 'report', 'reports')} from buyers`,
                    hint: 'Sold, wrong price, scam and other complaints about listings',
                    go: () => setTab('moderation'),
                  },
                  (overview.verifications ?? 0) > 0 && {
                    key: 'verifications', n: overview.verifications ?? 0, ico: 'verified', cta: 'Check documents',
                    title: `verification ${one(overview.verifications ?? 0, 'request', 'requests')} with documents`,
                    hint: 'Realtors, agencies and developers waiting for the verified badge',
                    go: () => setTab('verification'),
                  },
                  overview.unverifiedAgents > 0 && {
                    key: 'unverified', n: overview.unverifiedAgents, ico: 'users', cta: 'Show realtors',
                    title: `${plural(overview.unverifiedAgents, 'realtor')} not verified yet`,
                    hint: 'They can send documents from their dashboard; verified agents get a badge on their card and profile',
                    go: () => setTab('users', 'unverified'),
                  },
                  overview.newLeads > 0 && {
                    key: 'leads', n: overview.newLeads, ico: 'inbox', cta: 'Show enquiries',
                    title: `${one(overview.newLeads, 'enquiry', 'enquiries')} still marked new`,
                    hint: 'Across every agency on the platform',
                    go: () => setTab('leads', 'new'),
                  },
                  overview.suspended > 0 && {
                    key: 'suspended', n: overview.suspended, ico: 'lock', cta: 'Show accounts',
                    title: `suspended ${one(overview.suspended, 'account', 'accounts')}`,
                    hint: 'They cannot sign in, and their listings drop out of search',
                    go: () => setTab('users', 'suspended'),
                  },
                ].filter(Boolean) as { key: string; n: number; ico: string; cta: string; title: string; hint: string; go: () => void }[];
                const [first, ...rest] = rows;

                return (
                  <section className="adm-sec">
                    <div className="section__head"><h2>Needs attention</h2></div>
                    {!first ? (
                      <EmptyState icon={<Icon name="check" size={32} />} title="Nothing waiting"
                        text="No listings to review, reports, unverified realtors, unanswered enquiries or suspended accounts." />
                    ) : (
                      <div className={`adm-todo ${rest.length ? '' : 'is-single'}`}>
                        <div className="adm-focus">
                          <span className="adm-focus__ico"><Icon name={first.ico} size={22} /></span>
                          <div className="adm-focus__n">{fmtNumber(first.n)}</div>
                          <div className="adm-focus__t">{first.title}</div>
                          <p>{first.hint}</p>
                          <button type="button" className="btn btn--orange" onClick={first.go}>
                            {first.cta} <Icon name="arrowRight" size={18} />
                          </button>
                        </div>
                        {rest.map((r) => (
                          <button key={r.key} type="button" className="tile adm-kpi" title={r.hint} onClick={r.go}>
                            <span className="tile__ico"><Icon name={r.ico} size={22} /></span>
                            <span className="adm-kpi__n">{fmtNumber(r.n)}</span>
                            <span className="adm-kpi__l">{r.title}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </section>
                );
              })()}

              {/* Те, що псує довіру до площадки, помітно тільки таким списком */}
              <section className="adm-sec">
                <div className="section__head">
                  <h2>Listing quality</h2>
                  <p>Checks that matter on this island market, counted across every listing.</p>
                </div>
                <div className="quality">
                  {QUALITY_CHECKS.map((c) => {
                    const n = overview.quality[c.key] ?? 0;
                    return (
                      <div key={c.key} className={`quality__row ${n > 0 ? 'is-bad' : ''}`}>
                        <span>{c.label}</span>
                        <b>{fmtNumber(n)}</b>
                        {n > 0 && (
                          <button type="button" className="link-under"
                            onClick={() => setTab('listings', c.filter)}>Show</button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            </>
          ) : <Empty icon="grid" busy text="" />
        )}

        {(tab === 'featured' || tab === 'developments') && <FeaturedAdmin key={tab} mode={tab} />}

        {tab === 'companies' && <CompaniesAdmin />}
        {tab === 'promotions' && <PromoAdmin />}
        {tab === 'billing' && <BillingAdmin />}
        {tab === 'accounts' && <AccountsAdmin creating={creatingAccount} onCreating={setCreatingAccount} />}
        {tab === 'claims' && <ListingClaimsAdmin />}

        {tab === 'places' && <MapPlacesAdmin />}

        {tab === 'status' && <StatusAdmin />}
        {tab === 'blog' && <ContentDesk mode="admin" />}

        {tab === 'settings' && (
          <>
            <SiteSettingsAdmin />
            <RehostPhotos />
            <BrokenPhotos />
          </>
        )}

        {tab === 'moderation' && <ModerationAdmin />}

        {tab === 'listings' && (
          <div className="panel adm-panel">
            {toolbar('Search by title, area, address, realtor or source…', dealListings, listingIs, [
              { v: 'all', label: 'All' },
              { v: 'live', label: 'Live' },
              { v: 'hidden', label: 'Hidden' },
              { v: 'featured', label: 'Featured' },
              // перевірки якості — окрема група після роздільника
              ...QUALITY_CHECKS.map((c) => ({ v: c.filter as string, label: c.option as string, hideEmpty: true, group: 'quality' })),
            ], (
              <Select className="input" value={deal} aria-label="Rent or sale"
                onChange={(e) => setDeal(e.target.value as typeof deal)}>
                <option value="">Sale and rent</option>
                <option value="sale">For sale · {fmtNumber(listings.filter((l) => l.deal === 'sale').length)}</option>
                <option value="rent">For rent · {fmtNumber(listings.filter((l) => l.deal === 'rent').length)}</option>
              </Select>
            ))}

            {adding && (
              <AdminModal wide title="Add listing" onClose={() => setAdding(false)}>
                <ListingForm asAdmin owners={owners} onSaved={() => { setAdding(false); load('listings'); }}
                  onCancel={() => setAdding(false)} />
              </AdminModal>
            )}

            {editing && (
              <AdminModal wide title="Edit listing" sub={editing.title} onClose={() => setEditing(null)}>
                <ListingForm listing={editing} asAdmin onSaved={() => { setEditing(null); load('listings'); }}
                  onUpdated={() => load('listings')}
                  onCancel={() => setEditing(null)} />
              </AdminModal>
            )}

            {filteredListings.length === 0 ? (
              <Empty icon="home" busy={busy} text="Nothing matches this search." />
            ) : (
              <>
                <table className="table adm-table">
                  <thead><tr><th>Property</th><th>Price</th><th className="adm-col">Views</th><th>State</th><th /></tr></thead>
                  <tbody>
                    {pgListings.rows.map((l) => {
                      const o = ownerOf.get(l.agentId);
                      return (
                        <tr key={l.id}>
                          <td data-label="Property">
                            <div className="adm-obj">
                              <Photo className="thumb adm-thumb" src={l.photos[0]} label="" />
                              <div>
                                <Link href={`/listings/${l.id}`} className="adm-obj__name">{l.title}</Link>
                                <div className="tiny muted">{DEAL_LABELS[l.deal]} · {l.neighborhood} · {fmtDate(l.createdAt)}</div>
                                {/* чиє оголошення: ріелтор, його агенція і звідки взяті факти */}
                                <div className="tiny muted">
                                  {[o?.name ?? 'Unknown realtor', o?.agency, l.sourceName && `source: ${l.sourceName}`].filter(Boolean).join(' · ')}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td data-label="Price" className="adm-num">{fmtPrice(l.price, l.deal)}</td>
                          <td data-label="Views" className="adm-col adm-num">{fmtNumber(l.views)}</td>
                          <td data-label="State" className="adm-pills">
                            {(() => {
                              const lc = lifecycle(l);
                              const tone = lc.key === 'live' ? 'pill--on'
                                : ['rejected', 'expired', 'waiting', 'pending'].includes(lc.key) ? 'pill--warn' : 'pill--off';
                              return <span className={`pill ${tone}`}>{lc.label}</span>;
                            })()}
                            {l.featured && <span className="pill pill--ink">Featured</span>}
                          </td>
                          <td className="td--act">
                            <RowActions actions={[
                              { label: 'Edit', icon: 'pencil', onClick: () => { setAdding(false); setEditing(l); } },
                              {
                                label: l.featured ? 'Remove from the home page' : 'Feature on the home page', icon: 'star', on: l.featured, className: 'star-btn',
                                onClick: () => act({ kind: 'listing', id: l.id, featured: !l.featured, targetName: l.title },
                                  l.featured ? 'Removed from the home page' : 'Featured on the home page'),
                              },
                              { label: 'Open listing page', icon: 'eye', href: `/listings/${l.id}`, menu: true },
                              {
                                label: l.active ? 'Take down…' : 'Put back up…', icon: l.active ? 'close' : 'check', danger: l.active, menu: true,
                                onClick: () => confirmAct(
                                  {
                                    title: l.active ? 'Take this listing down?' : 'Put it back up?',
                                    text: l.title,
                                    confirmLabel: l.active ? 'Take down' : 'Restore',
                                    danger: l.active,
                                    reasonRequired: l.active,
                                  },
                                  { kind: 'listing', id: l.id, active: !l.active, targetName: l.title },
                                  l.active ? 'Listing taken down' : 'Listing restored',
                                ),
                              },
                              {
                                label: 'Delete permanently…', icon: 'trash', danger: true,
                                onClick: () => confirmAct(
                                  {
                                    title: 'Delete permanently?',
                                    text: `${l.title} — the listing and its photos are removed for good. Taking it down is reversible; this is not.`,
                                    confirmLabel: 'Delete',
                                    danger: true,
                                    reasonRequired: true,
                                  },
                                  { kind: 'listing', id: l.id, remove: true, targetName: l.title },
                                  'Listing deleted',
                                ),
                              },
                            ]} />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                {pgListings.pager}
              </>
            )}
          </div>
        )}

        {tab === 'leads' && (
          <div className="panel adm-panel">
            <p className="muted small adm-intro">
              Every enquiry on the platform, read-only — the realtor owns their own pipeline. Use it to spot the ones nobody answers.
            </p>
            {toolbar('Search by buyer, phone, property or realtor…', leads, leadIs, [
              { v: 'all', label: 'All' },
              { v: 'new', label: 'New' },
              { v: 'done', label: 'Handled' },
            ])}

            {filteredLeads.length === 0 ? (
              <Empty icon="inbox" busy={busy} text={leads.length ? 'Nothing matches this search.' : 'No enquiries yet'} />
            ) : (
              <>
                <table className="table adm-table">
                  <thead><tr><th>Buyer</th><th>Property</th><th className="adm-col">Message</th><th>Status</th><th>Date</th></tr></thead>
                  <tbody>
                    {pgLeads.rows.map((l) => (
                      <tr key={l.id}>
                        <td data-label="Buyer">
                          <div className="adm-obj">
                            <Avatar name={l.name} className="ava--44" />
                            <div>
                              <span className="adm-obj__name">{l.name}</span>
                              {(l.phone || l.email) && <div className="tiny muted">{[l.phone, l.email].filter(Boolean).join(' · ')}</div>}
                            </div>
                          </div>
                        </td>
                        <td data-label="Property">
                          <Link href={`/listings/${l.listingId}`} className="adm-obj__name">{l.listingTitle || 'listing'}</Link>
                          {l.agentName && <div className="tiny muted">→ {l.agentName}</div>}
                        </td>
                        <td data-label="Message" className="adm-col adm-msg small muted"><span>{l.message || '—'}</span></td>
                        <td data-label="Status" className="adm-pills">
                          <span className={`pill ${l.status === 'new' ? 'pill--warn' : 'pill--off'}`}>{l.status === 'new' ? 'New' : 'Handled'}</span>
                          {l.channel === 'whatsapp' && <span className="pill pill--off">WhatsApp</span>}
                        </td>
                        <td data-label="Date" className="small adm-num">{fmtDate(l.createdAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {pgLeads.pager}
              </>
            )}
          </div>
        )}

        {tab === 'agencies' && (
          <div className="panel adm-panel">
            {toolbar('Search by name, email or phone…', agencies, agencyIs, [
              { v: 'all', label: 'All' },
              { v: 'pinned', label: 'Pinned', hideEmpty: true },
              { v: 'verified', label: 'Verified' },
              { v: 'unverified', label: 'Unverified' },
            ])}
            {filteredAgencies.length === 0 ? (
              <Empty icon="briefcase" busy={busy} text={agencies.length ? 'Nothing matches this search.' : 'No agencies registered yet — the table fills in as they sign up.'} />
            ) : (
              <>
                <table className="table adm-table">
                  <thead><tr><th>Agency</th><th>Agents</th><th>Listings</th><th>Status</th><th /></tr></thead>
                  <tbody>
                    {pgAgencies.rows.map(({ agency, agents, listings: n }) => (
                      <tr key={agency.id}>
                        <td data-label="Agency">
                          <div className="adm-obj">
                            {/* «логотип» агенції — її колір і ініціали, як на плитках агенцій на сайті */}
                            {agency.logo
                              ? <img className="adm-logo adm-logo--img" src={agency.logo} alt="" />
                              : (
                                <span className="adm-logo" style={{ background: agency.brand }} aria-hidden>
                                  {agency.name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase()}
                                </span>
                              )}
                            <div>
                              <button type="button" className="adm-obj__name" onClick={() => setAgencyOpen(agency.id)}>
                                {agency.name}{agency.verified && <Icon name="verified" size={16} className="ico adm-verified" aria-hidden={false} role="img" aria-label="Verified" />}
                                {agencyPins.isPinned(agency.id) && <Icon name="pushpin" size={16} className="pin-mark" aria-hidden={false} role="img" aria-label="Pinned" />}
                              </button>
                              <div className="tiny muted">{agency.email || 'no email'} · joined {fmtDate(agency.createdAt)}</div>
                            </div>
                          </div>
                        </td>
                        <td data-label="Agents" className="adm-num">{agents}</td>
                        <td data-label="Listings" className="adm-num">{n}</td>
                        <td data-label="Status">
                          <span className={`pill ${agency.verified ? 'pill--on' : 'pill--warn'}`}>{agency.verified ? 'Verified' : 'Unverified'}</span>
                        </td>
                        <td className="td--act">
                          <RowActions actions={[
                            { label: 'Edit agency', icon: 'pencil', onClick: () => setAgencyOpen(agency.id) },
                            {
                              label: agencyPins.isPinned(agency.id) ? 'Unpin' : 'Pin to the top', icon: 'pushpin', on: agencyPins.isPinned(agency.id),
                              onClick: () => agencyPins.toggle(agency.id),
                            },
                            { label: 'Open agency page', icon: 'eye', href: `/agency/${agency.id}`, newTab: true },
                            {
                              label: agency.verified ? 'Remove verification…' : 'Verify…', icon: 'verified', on: agency.verified,
                              onClick: () => confirmAct(
                                {
                                  title: agency.verified ? `Remove verification from ${agency.name}?` : `Verify ${agency.name}?`,
                                  text: agency.verified
                                    ? 'The badge disappears from their page and cards.'
                                    : 'Confirm you have seen their licence — the badge is a promise to buyers.',
                                  confirmLabel: agency.verified ? 'Unverify' : 'Verify',
                                  danger: agency.verified,
                                },
                                { kind: 'agency', id: agency.id, verified: !agency.verified, targetName: agency.name },
                                agency.verified ? 'Verification removed' : `${agency.name} verified`,
                              ),
                            },
                          ]} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {pgAgencies.pager}
              </>
            )}
            {agencyOpen && <AgencyAdmin id={agencyOpen} onClose={() => setAgencyOpen(null)} onChanged={() => load('agencies')} />}
          </div>
        )}

        {tab === 'users' && (
          <div className="panel adm-panel">
            {toolbar('Search by name, email or agency…', users, userIs, [
              { v: 'all', label: 'Everyone' },
              { v: 'agents', label: 'Realtors' },
              { v: 'buyers', label: 'Buyers' },
              { v: 'unverified', label: 'Unverified realtors' },
              { v: 'admins', label: 'Admins' },
              { v: 'authors', label: 'Authors' },
              { v: 'suspended', label: 'Suspended', hideEmpty: true },
            ])}

            {viewingUser && (
              <PersonDetails key={viewingUser.id} user={viewingUser} onClose={() => setViewingUser(null)}
                onEdit={() => { setEditingUser(viewingUser); setViewingUser(null); }} />
            )}

            {editingUser && (
              <ProfileEditor key={editingUser.id} user={editingUser} onCancel={() => setEditingUser(null)}
                onSave={async (edit) => {
                  await act({ kind: 'profile', id: editingUser.id, edit, targetName: editingUser.name }, 'Profile updated');
                  setEditingUser(null);
                }} />
            )}

            {filteredUsers.length === 0 ? (
              <Empty icon="users" busy={busy} text="Nobody matches this search." />
            ) : (
              <>
                <table className="table adm-table">
                  <thead><tr><th>Account</th><th>Role</th><th>Status</th><th /></tr></thead>
                  <tbody>
                    {pgUsers.rows.map((u) => (
                      <tr key={u.id} className="is-click" tabIndex={0} title="Show account details"
                        onClick={() => setViewingUser(u)} onKeyDown={(k) => k.key === 'Enter' && k.target === k.currentTarget && setViewingUser(u)}>
                        <td data-label="Account">
                          <div className="adm-obj">
                            <Avatar src={u.avatar} name={u.name} className="ava--44" />
                            <div>
                              <span className="adm-obj__name">{u.name}{u.verified && u.role === 'agent' && <Icon name="verified" size={16} className="ico adm-verified" aria-hidden={false} role="img" aria-label="Verified" />}</span>
                              <div className="tiny muted">{u.email}{u.agencyId && u.agency ? ` · ${u.agency}` : ''}</div>
                              {u.role === 'agent' && !(u.whatsapp || u.phone) && (
                                <div className="tiny muted">No phone or WhatsApp — buyers only get the enquiry form</div>
                              )}
                            </div>
                          </div>
                        </td>
                        <td data-label="Role" className="adm-pills">
                          <span className="pill pill--off">{u.role === 'agent' ? 'Realtor' : 'Buyer'}</span>
                          {u.isOwner && <span className="pill pill--off">Owner</span>}
                          {u.isAdmin && <span className="pill pill--ink">Admin</span>}
                          {u.isAuthor && <span className="pill pill--off">Author</span>}
                        </td>
                        <td data-label="Status" className="adm-pills">
                          {!u.active ? <span className="pill pill--bad">Suspended</span>
                            : u.role === 'agent' && !u.verified ? <span className="pill pill--warn">Unverified</span>
                              : <span className="pill pill--on">Active</span>}
                        </td>
                        <td className="td--act" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
                          <RowActions actions={[
                            { label: 'Edit', icon: 'pencil', onClick: () => setEditingUser(u) },
                            ...(u.role === 'agent' ? [{
                              label: u.verified ? 'Remove verified badge…' : 'Verify…', icon: 'verified', on: u.verified,
                              onClick: () => confirmAct(
                                {
                                  title: u.verified ? `Remove ${u.name}'s badge?` : `Verify ${u.name}?`,
                                  text: u.verified ? undefined : 'Confirm the licence and ID have been checked.',
                                  confirmLabel: u.verified ? 'Unverify' : 'Verify',
                                  danger: u.verified,
                                },
                                { kind: 'profile', id: u.id, verified: !u.verified, targetName: u.name },
                                u.verified ? 'Verification removed' : `${u.name} verified`,
                              ),
                            }] : []),
                            ...(u.role === 'agent' ? [{ label: 'Open public profile', icon: 'eye', href: `/agents/${u.id}`, menu: true }] : []),
                            ...(u.role !== 'agent' ? [{
                              label: 'Make realtor…', icon: 'briefcase', menu: true,
                              onClick: () => confirmAct(
                                {
                                  title: `Make ${u.name} a realtor?`,
                                  text: 'Same account: saved listings and searches stay. They get the realtor dashboard and can publish listings. This can’t be switched back to buyer.',
                                  confirmLabel: 'Make realtor',
                                },
                                { kind: 'profile', id: u.id, makeRealtor: true, targetName: u.name },
                                `${u.name} is a realtor now`,
                              ),
                            }] : []),
                            {
                              label: u.isAuthor ? 'Remove author role…' : 'Make author…', icon: 'pencil', danger: u.isAuthor, menu: true,
                              onClick: () => confirmAct(
                                {
                                  title: u.isAuthor ? `Remove the Author role from ${u.name}?` : `Make ${u.name} an author?`,
                                  text: u.isAuthor
                                    ? 'Their published articles stay on the site under their name. They can no longer write or edit.'
                                    : 'They get “Write” in their menu: they can write blog articles and guides, publish them and edit their own texts. They cannot touch anyone else’s.',
                                  confirmLabel: u.isAuthor ? 'Remove' : 'Make author',
                                  danger: u.isAuthor,
                                },
                                { kind: 'profile', id: u.id, isAuthor: !u.isAuthor, targetName: u.name },
                                u.isAuthor ? 'Author role removed' : `${u.name} is an author now`,
                              ),
                            },
                            ...(u.id !== session.id ? [{
                              label: u.isAdmin ? 'Revoke admin rights…' : 'Make admin…', icon: 'shield', danger: u.isAdmin, menu: true,
                              onClick: () => confirmAct(
                                {
                                  title: u.isAdmin ? `Remove admin rights from ${u.name}?` : `Make ${u.name} an admin?`,
                                  text: u.isAdmin
                                    ? 'They lose access to this panel.'
                                    : 'They will be able to hide listings, suspend accounts and delete reviews.',
                                  confirmLabel: u.isAdmin ? 'Revoke' : 'Make admin',
                                  danger: u.isAdmin,
                                  reasonRequired: true,
                                },
                                { kind: 'profile', id: u.id, isAdmin: !u.isAdmin, targetName: u.name },
                                u.isAdmin ? 'Admin rights removed' : `${u.name} is an admin now`,
                              ),
                            }] : []),
                            {
                              label: u.active ? 'Suspend account…' : 'Restore account…', icon: u.active ? 'lock' : 'check', danger: u.active, menu: true,
                              onClick: () => confirmAct(
                                {
                                  title: u.active ? `Suspend ${u.name}?` : `Restore ${u.name}?`,
                                  text: u.active
                                    ? 'They cannot sign in, and their listings drop out of search until restored.'
                                    : 'They can sign in again and their listings come back.',
                                  confirmLabel: u.active ? 'Suspend' : 'Restore',
                                  danger: u.active,
                                  reasonRequired: u.active,
                                },
                                { kind: 'profile', id: u.id, active: !u.active, targetName: u.name },
                                u.active ? 'Account suspended' : 'Account restored',
                              ),
                            },
                          ]} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {pgUsers.pager}
              </>
            )}
          </div>
        )}

        {tab === 'reviews' && (
          <div className="panel adm-panel">
            {reviews.length === 0 ? (
              <Empty icon="chat" busy={busy} text="No reviews yet" />
            ) : (
              <>
                <table className="table adm-table">
                  <thead><tr><th>Review</th><th>Realtor</th><th>Rating</th><th>Date</th><th /></tr></thead>
                  <tbody>
                    {pgReviews.rows.map((r) => (
                      <tr key={r.id}>
                        <td data-label="Review">
                          <b>{r.authorName}</b>
                          {r.body && <div className="small muted adm-msg"><span>{r.body}</span></div>}
                        </td>
                        <td data-label="Realtor">{r.agentName}</td>
                        <td data-label="Rating" className="adm-num"><span className="pill pill--off">{r.rating} / 5</span></td>
                        <td data-label="Date" className="small adm-num">{fmtDate(r.createdAt)}</td>
                        <td className="td--act">
                          <RowActions actions={[{
                            label: 'Delete review…', icon: 'trash', danger: true,
                            onClick: () => confirmAct(
                              {
                                title: 'Delete this review?',
                                text: `${r.authorName} → ${r.agentName}. The rating is recalculated and the text is gone for good.`,
                                confirmLabel: 'Delete',
                                danger: true,
                                reasonRequired: true,
                              },
                              { kind: 'review', id: r.id, remove: true, targetName: `${r.authorName} → ${r.agentName}` },
                              'Review deleted',
                            ),
                          }]} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {pgReviews.pager}
              </>
            )}
          </div>
        )}

        {tab === 'log' && (
          <div className="panel adm-panel">
            <p className="muted small adm-intro">
              Append-only: every moderation action with who did it and why. Nothing here can be edited or removed.
            </p>
            {log.length === 0 ? (
              <Empty icon="list" busy={busy} text="Nothing logged yet" />
            ) : (
              <>
                <table className="table adm-table">
                  <thead><tr><th>Action</th><th>Target</th><th className="adm-col">Reason</th><th>Who</th><th>When</th></tr></thead>
                  <tbody>
                    {pgLog.rows.map((e) => (
                      <tr key={e.id} className="is-click" tabIndex={0} title="Show details"
                        onClick={() => setLogOpen(e)} onKeyDown={(k) => k.key === 'Enter' && setLogOpen(e)}>
                        <td data-label="Action"><span className="pill pill--off">{e.action}</span></td>
                        <td data-label="Target"><b>{e.targetName || e.targetId?.slice(0, 8) || '—'}</b></td>
                        <td data-label="Reason" className="adm-col small muted adm-msg"><span>{e.reason ? `“${e.reason}”` : '—'}</span></td>
                        <td data-label="Who" className="small">{e.actorName || 'admin'}</td>
                        <td data-label="When" className="small adm-num">{fmtDate(e.createdAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {pgLog.pager}
              </>
            )}
            {logOpen && <LogDetails entry={logOpen} onClose={() => setLogOpen(null)} />}
          </div>
        )}
      </div>

      <ConfirmAction ask={ask} onClose={() => setAsk(null)} />
    </div>
  );
}

/* ---------- журнал: деталі запису (лише читання, журнал не редагується) ---------- */

const LOG_KIND: Record<string, string> = {
  listing: 'Listing', profile: 'Profile', agency: 'Agency', review: 'Review', development: 'Development',
  building: 'Building', campaign: 'Promotion', report: 'Report', site: 'Site settings', developer: 'Developer',
  settings: 'Setting', plan: 'Plan',
};
const LOG_VERB: Record<string, string> = {
  feature: 'featured', unfeature: 'removed from featured', verify: 'verified', unverify: 'verification removed',
  on: 'turned on', off: 'turned off', block: 'blocked', unblock: 'unblocked', hide: 'hidden', unhide: 'shown again',
  delete: 'deleted', remove: 'removed', approve: 'approved', reject: 'rejected', resolve: 'resolved', dismiss: 'dismissed',
  publish: 'published', unpublish: 'unpublished', edit: 'edited', update: 'updated', role: 'role changed',
  restore: 'restored', suspend: 'suspended', grant_admin: 'made admin', make_realtor: 'made a realtor', revoke_admin: 'admin rights removed',
  create: 'created', refund: 'refunded', grant: 'granted', revoke: 'revoked', override: 'limit override set',
  override_clear: 'limit override cleared', limits_on: 'limits turned on', limits_off: 'limits turned off',
};
/** «listing.feature» → «Listing featured»; невідоме — як є */
const logTitle = (e: AdminLogEntry) => {
  const [kind, ...rest] = e.action.split('.');
  const verb = rest.join('.');
  const k = LOG_KIND[kind] ?? LOG_KIND[e.targetKind];
  return k && LOG_VERB[verb] ? `${k} ${LOG_VERB[verb]}` : e.action;
};
/** Публічна сторінка цілі, якщо вона адресується за id */
const logHref = (e: AdminLogEntry) => {
  if (!e.targetId) return null;
  switch (e.targetKind as string) {
    case 'listing': return `/listings/${e.targetId}`;
    case 'profile': return `/agents/${e.targetId}`;
    case 'agency': return `/agency/${e.targetId}`;
    default: return null;
  }
};
const fmtFull = (iso: string) => new Intl.DateTimeFormat('en-US', {
  weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit',
  timeZone: 'America/Tegucigalpa', timeZoneName: 'short',
}).format(new Date(iso));

function LogDetails({ entry: e, onClose }: { entry: AdminLogEntry; onClose: () => void }) {
  const href = logHref(e);
  const copy = (v: string) => navigator.clipboard?.writeText(v).then(() => toast('Copied'), () => {});
  return (
    <AdminModal title={logTitle(e)} sub={fmtFull(e.createdAt)} onClose={onClose}>
      <dl className="log-dl">
        <div><dt>Action</dt><dd><span className="pill pill--off">{e.action}</span></dd></div>
        <div>
          <dt>Target</dt>
          <dd>
            <b>{e.targetName || '—'}</b>
            <span className="small muted">{LOG_KIND[e.targetKind] ?? e.targetKind}</span>
            {href && <Link href={href} className="link-under small" target="_blank">Open page</Link>}
          </dd>
        </div>
        {e.targetId && (
          <div>
            <dt>Target ID</dt>
            <dd className="log-dl__id">
              <code>{e.targetId}</code>
              <button type="button" className="btn btn--sm btn--ghost btn--icon" onClick={() => copy(e.targetId!)} title="Copy ID" aria-label="Copy ID">
                <Icon name="copy" size={16} />
              </button>
            </dd>
          </div>
        )}
        <div><dt>Reason</dt><dd className="log-dl__text">{e.reason || <span className="muted">No reason given</span>}</dd></div>
        <div><dt>Who</dt><dd>{e.actorName || 'admin'}</dd></div>
        <div><dt>When</dt><dd>{fmtFull(e.createdAt)}</dd></div>
        <div><dt>Entry ID</dt><dd className="log-dl__id"><code>{e.id}</code></dd></div>
      </dl>
      <p className="small muted log-dl__note">The log is append-only: entries can't be edited or removed.</p>
      <div className="adm-modal__foot">
        <button type="button" className="btn btn--primary" onClick={onClose}>Close</button>
      </div>
    </AdminModal>
  );
}

/** Контакти й опис чужого профілю. Права та статуси міняються окремими кнопками з підтвердженням. */
function ProfileEditor({ user, onSave, onCancel }: {
  user: Agent;
  onSave: (edit: Record<string, unknown>) => Promise<void>;
  onCancel: () => void;
}) {
  const [saving, setSaving] = useState(false);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setSaving(true);
    await onSave({
      name: fd.get('name'), phone: fd.get('phone'), whatsapp: fd.get('whatsapp'),
      // решту полів показуємо лише ріелторам — у покупця їх не чіпаємо
      ...(user.role === 'agent' && {
        about: fd.get('about'),
        experience: Number(fd.get('experience')) || 0,
        languages: String(fd.get('languages') ?? '').split(',').map((x) => x.trim()).filter(Boolean),
      }),
    });
    setSaving(false);
  }

  return (
    <AdminModal title={`Edit ${user.name}`} onClose={onCancel}
      sub={<>{user.email} · the change is written to the admin log.
        {user.role === 'agent' && ' The WhatsApp number is what the green button on their listings opens.'}</>}>
      <form className="form-grid" onSubmit={submit}>
        <div className="field full"><label>Name</label>
          <input className="input" name="name" required maxLength={120} defaultValue={user.name} /></div>
        <div className="field"><label>Phone</label>
          <PhoneInput name="phone" defaultValue={user.phone} /></div>
        <div className="field"><label>WhatsApp</label>
          <PhoneInput name="whatsapp" defaultValue={user.whatsapp} /></div>
        {user.role === 'agent' && (
          <>
            <div className="field"><label>Years on the island</label>
              <input className="input" name="experience" type="number" min={0} max={80} defaultValue={user.experience} /></div>
            <div className="field"><label>Languages (comma separated)</label>
              <input className="input" name="languages" defaultValue={user.languages.join(', ')} placeholder="English, Spanish" /></div>
            <div className="field full"><label>About</label>
              <textarea className="input" name="about" maxLength={2000} defaultValue={user.about} /></div>
          </>
        )}
        <div className="full adm-modal__foot">
          <button type="button" className="btn btn--ghost" onClick={onCancel}>Cancel</button>
          <button className="btn btn--primary" disabled={saving}>{saving ? 'Saving…' : 'Save changes'}</button>
        </div>
      </form>
    </AdminModal>
  );
}

/** Порожньо або ще вантажиться — одна заглушка на всі таблиці. */
function Empty({ icon, text, busy }: { icon: string; text: string; busy: boolean }) {
  return (
    busy ? <SkRows n={5} title={false} /> : (
      <EmptyState icon={<Icon name={icon} size={32} />} title={text} />
    )
  );
}

