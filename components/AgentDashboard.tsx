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
import ProfileSettings from './ProfileSettings';
import ListingForm from './ListingForm';
import NotifySettings from './NotifySettings';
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
import VerificationCard from './VerificationCard';
import AgentBadgePanel from './AgentBadgePanel';
import VisitsCalendar from './VisitsCalendar';
import { agencyCan, agencyRoleOf, roleLabel } from '@/lib/teamRoles';
import { announceCabinet } from '@/lib/cabinetBus';
import { SkDashboard } from './Skeleton';
import { ask } from './Confirm';
import EmptyState from './EmptyState';
import { usePlanGuard } from './PlanLimit';

type Stats = { total: number; active: number; views: number; leads: number; newLeads: number };
type Member = Agent & { listings?: number };
type Team = { agency: Agency; isOwner: boolean; active: boolean };

type NavItem = { tab: Tab; icon: string; label: string; count?: number; alert?: boolean };

/**
 * Меню кабінету за розділами: що продаю, хто звернувся, як просуваю, хто я.
 * «Add listing» сюди не входить — це окрема кнопка над меню.
 */
function navGroups({ agency, total, newLeads, developer }: { agency: boolean; total: number; newLeads: number; developer: boolean }): { title: string; items: NavItem[] }[] {
  // у забудовника той самий кабінет, але мовою його роботи: проєкти, квартири, компанія
  if (developer) {
    return [
      { title: 'Sales', items: [
        { tab: 'developments', icon: 'building', label: 'Projects' },
        { tab: 'listings', icon: 'home', label: 'Units', count: total },
        { tab: 'leads', icon: 'inbox', label: 'Leads', count: newLeads || undefined, alert: true },
        { tab: 'visits', icon: 'calendar', label: 'Visits' },
      ] },
      { title: 'Growth', items: [
        { tab: 'analytics', icon: 'chart', label: 'Analytics' },
        { tab: 'import', icon: 'download', label: 'Import' },
        { tab: 'promote', icon: 'sparkle', label: 'Promote' },
      ] },
      { title: 'Account', items: [
        { tab: 'developer', icon: 'briefcase', label: 'Company' },
        { tab: 'team', icon: 'users', label: agency ? 'Team' : 'Agency' },
        { tab: 'plan', icon: 'wallet', label: 'Plan' },
        { tab: 'profile', icon: 'user', label: 'Profile' },
      ] },
    ];
  }
  return [
    { title: 'Sales', items: [
      { tab: 'listings', icon: 'home', label: 'Listings', count: total },
      { tab: 'developments', icon: 'building', label: 'Developments' },
      { tab: 'import', icon: 'download', label: 'Import' },
      { tab: 'leads', icon: 'inbox', label: 'Leads', count: newLeads || undefined, alert: true },
      { tab: 'visits', icon: 'calendar', label: 'Visits' },
    ] },
    { title: 'Growth', items: [
      { tab: 'analytics', icon: 'chart', label: 'Analytics' },
      { tab: 'promote', icon: 'sparkle', label: 'Promote' },
    ] },
    { title: 'Account', items: [
      { tab: 'profile', icon: 'user', label: 'Profile' },
      { tab: 'team', icon: 'users', label: agency ? 'Team' : 'Agency' },
      { tab: 'plan', icon: 'wallet', label: 'Plan' },
      { tab: 'developer', icon: 'briefcase', label: 'Developer company' },
    ] },
  ];
}

export default function AgentDashboard({ session, initialTab }: { session: Session; initialTab?: Tab }) {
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
  const [promoPick, setPromoPick] = useState<PromoPick | null>(null);
  const promote = (p: PromoPick) => { setPromoPick(p); setTab('promote'); };
  // понад ліміт тарифу: вікно з виходами замість помилки (міграція 0080)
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
    toast(t('Now working in {name}', { name: teams.find((x) => x.agency.id === agencyId)?.agency.name ?? t('the team') }));
    setScope(agencyCan(session, 'listings') ? 'agency' : 'own'); load(); router.refresh();
  }

  if (!agent || !stats) return <SkDashboard />;

  const isOwner = agent.isOwner && !!agency;
  // усі оголошення команди бачать власник, менеджер і редактор (0055); роль — із сесії (публічний профіль її не має)
  const role = { agencyId: agent.agencyId, isOwner: agent.isOwner, agencyRole: session.agencyRole };
  const canListings = !!agency && agencyCan(role, 'listings');

  return (
    <div className="wrap dash">
      {guard.modal}
      <TabStrip>
        {/* головна дія кабінету — окрема кнопка зверху, а не пункт серед вкладок */}
        <a className={`sidenav__add ${tab === 'new' ? 'is-active' : ''}`} title={t('Add listing')} onClick={async () => {
          // забудовник додає квартири ЖК — вони в ліміт оголошень не входять
          if (!developer && !await guard.check('listings')) return;
          setEditing(null); setTab('new');
        }}>
          <Icon name={editing && tab === 'new' ? 'pencil' : 'plus'} size={18} />
          <span className="sidenav__add-label">{t(editing && tab === 'new' ? 'Edit listing' : 'Add listing')}</span>
        </a>
        {navGroups({ agency: !!agency, total: stats.total, newLeads: stats.newLeads, developer }).map((g) => (
          <div key={g.title} className="sidenav__group" role="group" aria-label={t(g.title)}>
            <span className="sidenav__title">{t(g.title)}</span>
            {g.items.map((it) => (
              <a key={it.tab} className={tab === it.tab ? 'is-active' : ''} onClick={() => { setPromoPick(null); setTab(it.tab); }}>
                <Icon name={it.icon} size={18} /> {t(it.label)}
                {it.count != null && <span className={`sidenav__count ${it.alert ? 'is-alert' : ''}`}>{it.count}</span>}
              </a>
            ))}
          </div>
        ))}
      </TabStrip>

      <div>
        {tab !== 'profile' && <div className="profile-head">
          <Avatar src={agent.avatar} name={agent.name} />
          <div>
            <h2 className="with-ico">
              {agent.name}
              {agent.verified && <Icon name="verified" size={17} className="ico ico--verified" />}
            </h2>
            <div className="muted">
              {/* кілька команд — назва стає перемикачем активної */}
              {agency && teams.length > 1 ? (
                <select className="team-switch" value={agency.id} aria-label={t('Switch team')}
                  onChange={(e) => switchTeam(e.target.value)}>
                  {teams.map((t) => <option key={t.agency.id} value={t.agency.id}>{t.agency.name}</option>)}
                </select>
              ) : agency ? agency.name : t('Independent agent')}
              {agency && agencyRoleOf(role) !== 'agent' && <span className="pill pill--off" style={{ marginLeft: 8 }}>{t(roleLabel(agencyRoleOf(role)))}</span>}
              {agent.phone && ` · ${agent.phone}`}
            </div>
          </div>
        </div>}

        {/* Телефон при реєстрації не питаємо — без нього на картці обʼєкта немає кнопки WhatsApp */}
        {!agent.phone && !agent.whatsapp && tab !== 'profile' && (
          <div className="note-ok" style={{ margin: '0 0 20px', alignItems: 'center', flexWrap: 'wrap' }}>
            <span style={{ flex: 1 }}>{t('Add your phone or WhatsApp so buyers can reach you straight from your listings.')}</span>
            <button type="button" className="btn btn--ghost" onClick={() => setTab('profile')}>{t('Add contacts')}</button>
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

        {tab === 'visits' && <ViewingHoursSettings />}
        {tab === 'visits' && <VisitsCalendar meId={session.id} />}

        {tab === 'developments' && <DevelopmentsPanel onUnitsAdded={load} isAdmin={!!session.isAdmin}
          onPromote={(id) => promote({ kind: 'development', id })} />}

        {tab === 'listings' && (
          <div className="panel">
            <div className="fgroup__head">
              <h3>{developer ? t('Units') : scope === 'agency' ? t('{name} listings', { name: agency?.name ?? '' }) : t('My listings')}</h3>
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
            listing={editing}
            agencyName={agency?.name ?? null}
            onSaved={() => { setEditing(null); setTab('listings'); load(); }}
            onUpdated={editing ? load : undefined}
            onCancel={editing ? () => { setEditing(null); setTab('listings'); } : undefined}
          />
        )}

        {tab === 'import' && <ImportPanel onDone={load} />}

        {tab === 'developer' && <DeveloperPanel />}

        {tab === 'team' && <AgencyPanel meId={session.id} onChanged={load} />}

        {tab === 'team' && isOwner && agency && (
          <VerificationCard kind="agency" subjectId={agency.id} name={agency.name} verified={agency.verified} onChanged={load} />
        )}

        {tab === 'profile' && (
          <ProfileSettings
            name={agent.name} avatar={agent.avatar} verified={agent.verified}
            roleLine={agency ? `${t(roleLabel(agencyRoleOf(role)))} · ${agency.name}` : t('Independent agent')}
            facts={[agent.email, agent.experience ? t('{n} years of experience', { n: agent.experience }) : ''].filter(Boolean)}
            onSaved={load} onAvatar={() => load()}
            fields={[
              { name: 'name', label: t('Name'), value: agent.name, hint: t('Shown on your listings and agent page.') },
              { name: 'phone', label: t('Phone'), value: agent.phone, type: 'tel', placeholder: '+504 9999 0000' },
              { name: 'whatsapp', label: 'WhatsApp', value: agent.whatsapp, type: 'tel', placeholder: '+504 9999 0000', hint: t('Buyers message you from the listing page.') },
              { name: 'viber', label: 'Viber', value: agent.viber, type: 'tel', placeholder: '+504 9999 0000' },
              { name: 'telegram', label: 'Telegram', value: agent.telegram, placeholder: '@username' },
              { name: 'experience', label: t('Years of experience'), value: agent.experience ? String(agent.experience) : '', type: 'number' },
              { name: 'about', label: t('About'), value: agent.about, type: 'textarea', hint: t('A few lines about you and the areas you work in.') },
            ]}>
            <VerificationCard kind="agent" subjectId={agent.id} name={agent.name} verified={agent.verified} onChanged={load} />
            <AgentBadgePanel agentId={session.id} />
            <NotifySettings agent />
          </ProfileSettings>
        )}
      </div>
    </div>
  );
}
