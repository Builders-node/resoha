'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import AgencyPanel from './AgencyPanel';
import AnalyticsPanel from './AnalyticsPanel';
import DashboardListings from './DashboardListings';
import DeveloperPanel from './DeveloperPanel';
import DevelopmentsPanel from './DevelopmentsPanel';
import LeadsCrm from './LeadsCrm';
import Icon from './Icon';
import ImportPanel from './ImportPanel';
import Link from 'next/link';
import ListingForm from './ListingForm';
import VerificationCard from './VerificationCard';
import ViewingHoursSettings from './ViewingHoursSettings';
import { renewedUntil } from '@/lib/lifecycle';
import PromotePanel, { type PromoPick } from './PromotePanel';
import BillingPanel from './BillingPanel';
import { toast } from './Toaster';
import { fmtNumber } from '@/lib/format';
import type { Agency, Agent, Lead, Listing, Session } from '@/lib/types';
import type { Tab } from '@/lib/agentTabs';
import Avatar from './Avatar';
import { useT } from './LangProvider';
import TabStrip from './TabStrip';
import TeamSwitcher, { type TeamOption } from './TeamSwitcher';
import VisitsCalendar from './VisitsCalendar';
import { agencyCan } from '@/lib/teamRoles';
import { navGroups } from '@/lib/cabinetNav';
import { announceCabinet } from '@/lib/cabinetBus';
import { SkDashboard } from './Skeleton';
import { ask } from './Confirm';
import EmptyState from './EmptyState';
import CabinetTour from './CabinetTour';
import GettingStarted from './GettingStarted';
import { ClaimSuggest } from './ClaimListings';
import { usePlanGuard } from './PlanLimit';

type Stats = { total: number; active: number; views: number; leads: number; newLeads: number };
type Member = Agent & { listings?: number };
type Team = TeamOption;

export default function AgentDashboard({ session, initialTab, editId }: { session: Session; initialTab?: Tab; editId?: string }) {
  const router = useRouter();
  const t = useT();
  const [tab, setTab] = useState<Tab>(initialTab ?? 'listings');
  // власнику й менеджеру одразу вся агенція: «Mine» з 2 з 77 оголошень виглядав як зникнення решти
  const [scope, setScope] = useState<'own' | 'agency'>(agencyCan(session, 'listings') ? 'agency' : 'own');
  const [agent, setAgent] = useState<Agent | null>(null);
  const [agency, setAgency] = useState<Agency | null>(null);
  const [listings, setListings] = useState<Listing[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  // є профіль забудовника — кабінет говорить «проєкти / квартири / компанія»
  const landed = useRef(false);
  const [developer, setDeveloper] = useState(initialTab === 'developer' || initialTab === 'developments');
  const [editing, setEditing] = useState<Listing | null>(null);
  // відкрито зі сторінки оголошення (?edit=<id>): поки вантажимо його — скелетон, а не порожня форма «нове»
  const [opening, setOpening] = useState(!!editId);
  const [promoPick, setPromoPick] = useState<PromoPick | null>(null);
  // «New agency…» / «Join with a code…» з перемикача агенції — модалки живуть на сторінці агенції
  const [adding, setAdding] = useState<'create' | 'join' | null>(null);
  const promote = (p: PromoPick) => { setPromoPick(p); setTab('promote'); };
  // понад ліміт тарифу: вікно з виходами замість помилки (міграція 0080)
  // чек-лист «Get started» уже просить контакти — окрема плашка тоді не потрібна
  const [gsShown, setGsShown] = useState(false);
  const guard = usePlanGuard(developer ? 'developer' : 'agency', true);

  const load = useCallback(async () => {
    const [a, l, tr, tm, dv] = await Promise.all([
      fetch(`/api/agents/${session.id}?scope=${scope}`).then((r) => r.json()),
      fetch('/api/leads').then((r) => r.json()),
      fetch('/api/agency/members').then((r) => r.json()),
      fetch('/api/agency/teams').then((r) => r.json()),
      fetch('/api/developers?mine=1').then((r) => r.json()).catch(() => ({})),
    ]);
    if ((dv.items ?? []).length > 0) {
      setDeveloper(true);
      // забудовник починає з проєктів, а не зі списку квартир — лише при першому відкритті
      if (!initialTab && !landed.current) setTab((x) => (x === 'listings' ? 'developments' : x));
    }
    landed.current = true;
    setTeams(tm.teams ?? []);
    setAgent(a.agent); setAgency(a.agency); setListings(a.listings); setStats(a.stats);
    setLeads(l.items ?? []);
    setMembers(tr.members ?? []);
  }, [session.id, scope]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!editId) return;
    let off = false;
    fetch(`/api/listings/${encodeURIComponent(editId)}`)
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null)
      .then((d: { listing?: Listing } | null) => {
        if (off) return;
        if (d?.listing) setEditing(d.listing);
        else { toast(t('Could not open this listing')); setTab('listings'); }
        setOpening(false);
      });
    return () => { off = true; };
  }, [editId, t]);

  // нижня панель кабінету на телефоні (Sidebar) перемикає вкладки подією і підсвічує активну
  useEffect(() => {
    const go = (e: Event) => {
      const next = (e as CustomEvent<Tab>).detail;
      if (next === 'new') setEditing(null);
      setPromoPick(null);
      setTab(next);
      window.scrollTo({ top: 0 });
    };
    window.addEventListener('cabinet:go', go);
    return () => window.removeEventListener('cabinet:go', go);
  }, []);
  useEffect(() => { announceCabinet({ tab, newLeads: stats?.newLeads ?? 0, developer }); }, [tab, stats?.newLeads, developer]);

  // вкладка живе в адресі: після оновлення сторінки чи «Назад» лишаєшся там, де був
  useEffect(() => {
    const url = new URL(window.location.href);
    url.searchParams.delete('edit');
    if (tab === 'listings') url.searchParams.delete('tab'); else url.searchParams.set('tab', tab);
    window.history.replaceState(window.history.state, '', url);
  }, [tab]);

  async function toggleActive(l: Listing) {
    const res = await fetch(`/api/listings/${l.id}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ active: !l.active }),
    });
    const d = await res.json().catch(() => ({}));
    // «Publish» понад ліміт тарифу: оголошення лишилось прихованим і чекає тарифу
    if (res.ok && !l.active && d.listing?.planWait) guard.notify('listings');
    else toast(t(res.ok ? (l.active ? 'Listing unpublished' : 'Listing published') : 'Not allowed'));
    load();
  }

  /** Продовжити показ або надіслати чернетку: що саме дозволено, вирішує база (listings_review) */
  async function patchListing(l: Listing, patch: Record<string, unknown>, done: string) {
    const res = await fetch(`/api/listings/${l.id}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(patch),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) return toast(d.error ?? t('Not allowed'));
    toast(d.listing?.review === 'pending' ? t('Sent for review — it goes live once checked') : done);
    load();
  }

  async function remove(l: Listing) {
    if (!await ask(t('Delete “{title}”?', { title: l.title }), { ok: 'Delete', danger: true })) return;
    const res = await fetch(`/api/listings/${l.id}`, { method: 'DELETE' });
    toast(t(res.ok ? 'Listing deleted' : 'Not allowed'));
    load();
  }





  async function switchTeam(agencyId: string) {
    const res = await fetch('/api/agency/teams', {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ agencyId }),
    });
    const d = await res.json();
    if (!res.ok) return toast(d.error ?? t('Could not switch'));
    toast(t('Now showing {name}', { name: teams.find((x) => x.agency.id === agencyId)?.agency.name ?? '' }));
    setScope(agencyCan(session, 'listings') ? 'agency' : 'own'); load(); router.refresh();
  }

  if (!agent || !stats || opening) return <SkDashboard />;

  const isOwner = agent.isOwner && !!agency;
  // усі оголошення команди бачать власник, менеджер і редактор (0055); роль — із сесії (публічний профіль її не має)
  const role = { agencyId: agent.agencyId, isOwner: agent.isOwner, agencyRole: session.agencyRole };
  const canListings = !!agency && agencyCan(role, 'listings');

  async function addListing() {
    // забудовник додає квартири ЖК — вони в ліміт оголошень не входять
    if (!developer && !await guard.check('listings')) return;
    setEditing(null); setPromoPick(null); setTab('new');
  }
  const go = (next: Tab) => { setPromoPick(null); setTab(next); window.scrollTo({ top: 0 }); };
  const switcher = agency ? (
    <TeamSwitcher block teams={teams.length ? teams : [{ agency, isOwner: agent.isOwner, active: true }]} current={agency}
      onSwitch={switchTeam} onManage={() => go('team')}
      onCreate={() => { go('team'); setAdding('create'); }} onJoin={() => { go('team'); setAdding('join'); }} />
  ) : null;
  // перші кроки й тур — для ріелтора й агенції; у забудовника свій кабінет зі своїми словами
  const starter = !developer;

  return (
    <div className="wrap dash">
      {guard.modal}
      {starter && <CabinetTour meId={session.id} auto={tab === 'listings'} />}
      <TabStrip>
        {/* агенція, чий кабінет зараз відкритий — одне місце на ПК, над меню (на телефоні — у шапці нижче) */}
        {agency && <div className="sidenav__team">{switcher}</div>}
        {/* головна дія кабінету — окрема кнопка зверху, а не пункт серед вкладок */}
        <a className={`sidenav__add ${tab === 'new' && !editing ? 'is-active' : ''}`} title={t('Add listing')} data-tour="add" onClick={addListing}>
          <Icon name="plus" size={18} />
          <span className="sidenav__add-label">{t('Add listing')}</span>
        </a>
        {navGroups({ agency: !!agency, total: stats.total, newLeads: stats.newLeads, developers: developer }).map((g) => (
          <div key={g.title} className="sidenav__group" role="group" aria-label={t(g.title)}>
            <span className="sidenav__title">{t(g.title)}</span>
            {g.items.map((it) => (
              <a key={it.tab} className={tab === it.tab ? 'is-active' : ''} data-tour={it.tab} onClick={() => { setPromoPick(null); setTab(it.tab); }}>
                <Icon name={it.icon} size={18} /> {t(it.label)}
                {it.count != null && <span className={`sidenav__count ${it.alert ? 'is-alert' : ''}`}>{it.count}</span>}
              </a>
            ))}
          </div>
        ))}
      </TabStrip>

      <div>
        <div className="profile-head">
          <Avatar src={agent.avatar} name={agent.name} />
          <div>
            <h2 className="with-ico">
              {agent.name}
              {agent.verified && <Icon name="verified" size={17} className="ico ico--verified" />}
            </h2>
            <div className="muted profile-head__meta">
              {/* на телефоні меню — лента вкладок, тож перемикач агенції тут; на ПК він над меню */}
              {agency ? <span className="profile-head__team">{switcher}</span> : <span>{t('Independent agent')}</span>}
              {agent.phone && <span className="profile-head__phone">{agent.phone}</span>}
            </div>
          </div>
        </div>

        {/* импортированные объявления с почтой или телефоном этого аккаунта (миграция 0117) */}
        {tab !== 'new' && <ClaimSuggest />}

        {starter && tab !== 'new' && (
          <GettingStarted meId={session.id} avatar={!!agent.avatar} contacts={!!(agent.phone || agent.whatsapp)}
            total={stats.total} active={stats.active} verified={!!agent.verified}
            inAgency={!!agency} isOwner={isOwner} members={members.length}
            onAdd={addListing} go={go} onShown={setGsShown} />
        )}

        {/* Телефон при реєстрації не питаємо — без нього на картці обʼєкта немає кнопки WhatsApp */}
        {!agent.phone && !agent.whatsapp && !gsShown && (
          <div className="note-ok" style={{ margin: '0 0 20px', alignItems: 'center', flexWrap: 'wrap' }}>
            <span style={{ flex: 1 }}>{t('Add your phone or WhatsApp so buyers can reach you straight from your listings.')}</span>
            <Link className="btn btn--ghost" href="/profile">{t('Add contacts')}</Link>
          </div>
        )}

        {/* цифри потрібні поруч з оголошеннями й заявками; у профілі чи команді вони лише відсувають форму */}
        {(tab === 'listings' || tab === 'leads') && <div className="stats stats--dash">
          <div className="stat"><span className="muted small">{t('Listings')}</span><b>{stats.total}</b></div>
          <div className="stat"><span className="muted small">{t('Published')}</span><b>{stats.active}</b></div>
          <div className="stat"><span className="muted small">{t('Views')}</span><b>{fmtNumber(stats.views)}</b></div>
          <div className="stat"><span className="muted small">{t('Leads')}</span><b>{stats.leads}</b></div>
        </div>}

        {tab === 'promote' && <PromotePanel pick={promoPick} />}

        {tab === 'plan' && <BillingPanel developer={developer} />}

        {tab === 'analytics' && <AnalyticsPanel isOwner={canListings} agencyName={agency?.name} />}

        {/* календар — то, заради чого відкривають вкладку; години показів налаштовують раз, тож вони нижче */}
        {tab === 'visits' && <VisitsCalendar meId={session.id} />}
        {tab === 'visits' && <div style={{ marginTop: 16 }}><ViewingHoursSettings /></div>}

        {tab === 'developments' && <DevelopmentsPanel onUnitsAdded={load} isAdmin={!!session.isAdmin}
          onPromote={(id) => promote({ kind: 'development', id })} />}

        {tab === 'listings' && (
          <div className="panel">
            <div className="fgroup__head">
              <h3>{scope === 'agency' ? t('{name} listings', { name: agency?.name ?? '' }) : t('My listings')}</h3>
            </div>
            {/* «мої / вся агенція» — це вкладки списку, а не фільтр-чипи (DESIGN.md §9) */}
            {canListings && (
              <div className="crm-tabs dash-scope" role="tablist">
                <button type="button" role="tab" aria-selected={scope === 'own'} className={`crm-tab ${scope === 'own' ? 'is-on' : ''}`} onClick={() => setScope('own')}>{t('Mine')}</button>
                <button type="button" role="tab" aria-selected={scope === 'agency'} className={`crm-tab ${scope === 'agency' ? 'is-on' : ''}`} onClick={() => setScope('agency')}>{t('Whole agency')}</button>
              </div>
            )}

            {listings.length > 0 && (
              <DashboardListings
                listings={listings}
                agentName={scope === 'agency' ? (id) => members.find((m) => m.id === id)?.name ?? '—' : undefined}
                onEdit={(l) => { setEditing(l); setTab('new'); }}
                onToggle={toggleActive}
                onDelete={remove}
                onRenew={(l) => patchListing(l, { expiresAt: renewedUntil() }, t('Renewed for 90 days'))}
                onSubmit={(l) => patchListing(l, { review: 'pending' }, t('Listing published'))}
                onBulkDone={load}
                onPromote={(l) => promote({ kind: 'listing', id: l.id })}
              />
            )}
            {listings.length === 0 && (
              <EmptyState icon={<Icon name="inbox" size={32} />} title={t('No listings yet')} text={t('Add your first one from the tab above.')} />
            )}
          </div>
        )}

        {tab === 'leads' && (
          <LeadsCrm leads={leads} meId={agent.id} meName={agent.name} isOwner={isOwner} agencyId={agency?.id ?? null}
            members={members} onChanged={load} />
        )}

        {tab === 'new' && (
          <ListingForm
            // нова форма при переході «правка → Add listing»: без ключа стан правки (крок огляду) лишався і форма падала
            key={editing?.id ?? 'new'}
            listing={editing}
            agencyName={agency?.name ?? null}
            agencies={[...teams].sort((a, b) => Number(b.active) - Number(a.active)).map((x) => ({ id: x.agency.id, name: x.agency.name }))}
            onSaved={() => { setEditing(null); setTab('listings'); load(); }}
            onUpdated={editing ? load : undefined}
            onCancel={editing ? () => { setEditing(null); setTab('listings'); } : undefined}
          />
        )}

        {tab === 'import' && <ImportPanel onDone={load} canAgency={canListings} isAdmin={!!session.isAdmin}
          initial={typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('source') === 'api' ? 'api' : undefined} />}

        {tab === 'developer' && <DeveloperPanel />}

        {(tab === 'team' || tab === 'people') && (
          <AgencyPanel meId={session.id} view={tab === 'people' ? 'people' : 'agency'} adding={adding} onAdding={setAdding} onChanged={load}>
            {isOwner && agency && (
              <VerificationCard kind="agency" subjectId={agency.id} name={agency.name} verified={agency.verified} onChanged={load} />
            )}
          </AgencyPanel>
        )}

      </div>
    </div>
  );
}
