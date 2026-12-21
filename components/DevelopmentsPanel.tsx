'use client';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import Icon from './Icon';
import RowActions from './RowActions';
import AdminModal from './AdminModal';
import GuideEditor from './GuideEditor';
import { useVisitFields } from './VisitSettings';
import { slotOptions } from './ViewingHoursSettings';
import LocationPicker from './LocationPicker';
import Photo from './Photo';
import PhotoUploader from './PhotoUploader';
import PriceListImport from './PriceListImport';
import UnitBoard from './UnitBoard';
import { toast } from './Toaster';
import { uploadPhotos } from '@/lib/uploadPhotos';
import { WEEKDAYS } from '@/lib/visits';
import { AREA_CENTRES } from '@/lib/format';
import { REGIONS, regionOfArea } from '@/lib/regions';
import { BUILDING_STAGES, DOC_KINDS, RENTAL_RULES, fmtDay, fmtMonth, SALES_STATUSES, salesLabel, stageLabel } from '@/lib/units';
import type { Building, Developer, Development, DevelopmentDocument, DevelopmentNews, Listing, ProgressEntry } from '@/lib/types';
import { useT } from './LangProvider';
import { SkRows } from './Skeleton';
import { usePaged } from './usePaged';
import { ask } from './Confirm';
import { planWaitNotice, usePlanGuard } from './PlanLimit';
import { usePins } from './usePins';
import { openInCabinet, takeCabinetOpen } from '@/lib/cabinetBus';
import DeveloperSelect from './DeveloperSelect';
import Avatar from './Avatar';
import { fmtNumber } from '@/lib/format';
import Select from './Select';
import PhoneInput from './PhoneInput';
import { FormGooglePreview, field } from './GooglePreview';
import { developmentSnippet } from '@/lib/snippet';

/**
 * Вкладка «Developments» у кабінеті: список ЖК ріелтора, а кожен ЖК — своя сторінка
 * керування з розділами. Кожен розділ зберігається окремо, тож не треба гортати всі поля.
 */
export default function DevelopmentsPanel({ onUnitsAdded, isAdmin = false, onPromote }: {
  onUnitsAdded: () => void; isAdmin?: boolean;
  /** Відкрити вкладку Promote з цим ЖК */
  onPromote?: (id: string) => void;
}) {
  const t = useT();
  const [items, setItems] = useState<Development[] | null>(null);
  // скільки обʼєктів у кожному ЖК — колонка Units
  const [unitsOf, setUnitsOf] = useState<Record<string, number>>({});
  const [open, setOpen] = useState<{ dev: Development; section: Section } | 'new' | null>(null);
  // понад ліміт тарифу — спершу вікно з виходами, а не помилка після форми (міграція 0080)
  const guard = usePlanGuard('developer');
  // застройщик, з яким відкривається новий проект (із головної застройщика)
  const [newFor, setNewFor] = useState('');

  const load = useCallback(async () => {
    const d = await fetch('/api/developments?mine=1').then((r) => r.json()).catch(() => ({}));
    setItems(d.items ?? []);
    setUnitsOf(d.units ?? {});
  }, []);
  useEffect(() => { load(); }, [load]);
  // проект з картки компанії відкривається одразу у вікні
  useEffect(() => {
    if (!items) return;
    const pick = () => {
      const o = takeCabinetOpen('developments');
      if (!o) return;
      // «+ New project» на головній застройщика — новий проект одразу з цим застройщиком
      if (o.id === 'new') {
        setNewFor(o.extra ?? '');
        guard.check('developments').then((ok) => { if (ok) setOpen('new'); });
        return;
      }
      const d = items.find((x) => x.id === o.id);
      if (d) setOpen({ dev: d, section: (o.extra as Section) || 'overview' });
    };
    pick();
    window.addEventListener('cabinet:open', pick);
    return () => window.removeEventListener('cabinet:open', pick);
  }, [items]);
  // пошук і закріплені ЖК — закріплені нагорі й на своїй вкладці (міграція 0082)
  const pins = usePins('development');
  const [q, setQ] = useState('');
  const [tab, setTab] = useState<'all' | 'pinned'>('all');
  const pinnedN = (items ?? []).filter((d) => pins.isPinned(d.id)).length;
  const view = tab === 'pinned' && !pinnedN ? 'all' : tab;
  const needle = q.trim().toLowerCase();
  const shown = pins.pinFirst((items ?? []).filter((d) => (view === 'all' || pins.isPinned(d.id))
    && (!needle || [d.name, d.developer, d.neighborhood, d.address].some((v) => v?.toLowerCase().includes(needle)))), (d) => d.id);
  const pg = usePaged(shown, `${view}|${q}`);

  const close = () => { setOpen(null); load(); };

  return (
    <div className="panel">
      <div className="fgroup__head">
        <h3>{t('My projects')}</h3>
        <button className="btn" onClick={async () => { setNewFor(''); if (await guard.check('developments')) setOpen('new'); }}>{t('+ New project')}</button>
      </div>
      <p className="muted small" style={{ margin: '4px 0 14px' }}>
        {t('Each project has its own page. Open one to edit it section by section, add units or post news.')}
      </p>
      {items === null && <SkRows n={4} title={false} />}
      {items?.length === 0 && <p className="muted">{t('No projects yet.')}</p>}
      {!!items?.length && (
        <>
          {pinnedN > 0 && (
            <div className="crm-tabs" role="tablist" aria-label={t('Filter projects')}>
              {(['all', 'pinned'] as const).map((k) => (
                <button key={k} type="button" role="tab" aria-selected={view === k}
                  className={`crm-tab ${view === k ? 'is-on' : ''}`} onClick={() => setTab(k)}>
                  {t(k === 'all' ? 'All' : 'Pinned')} <span className="crm-tab__n">{k === 'all' ? items.length : pinnedN}</span>
                </button>
              ))}
            </div>
          )}
          <div className="dash-filters__search dev-search">
            <Icon name="search" size={16} />
            <input className="input" type="search" value={q} onChange={(e) => setQ(e.target.value)}
              placeholder={t('Search {n} projects', { n: items.length })} aria-label={t('Search projects')} />
          </div>
          {!shown.length ? <p className="muted small">{t('No projects match the search')}</p> : (
          <table className="table dev-table">
          <thead>
            <tr>
              <th>{t('Project')}</th><th>{t('Developer')}</th><th>{t('Units')}</th><th>{t('Area')}</th><th>{t('Status')}</th><th></th>
            </tr>
          </thead>
          <tbody>
            {pg.rows.map((d) => (
              <tr key={d.id}>
                <td>
                  <button type="button" className="dev-table__name" onClick={() => setOpen({ dev: d, section: 'overview' })}>
                    <Photo className="thumb" src={d.photos[0]} label="" />
                    <b>{d.name}</b>
                    {pins.isPinned(d.id) && <Icon name="pushpin" size={16} className="pin-mark" aria-label={t('Pinned')} role="img" />}
                    {!d.active && (d.planWait
                      ? <span className="pill pill--warn">{t('Waiting for plan')}</span>
                      : <span className="pill pill--off">{t('Hidden')}</span>)}
                  </button>
                  {/* на телефоні колонки ховаються — ті ж дані одним рядком */}
                  <div className="dev-table__meta tiny muted">
                    {[d.developer, d.neighborhood, t(salesLabel(d.sales)), d.completion].filter(Boolean).join(' · ')}
                  </div>
                </td>
                <td className="small dev-table__col" data-label={t('Developer')}>
                  {d.developerId
                    ? <button type="button" className="link-under" onClick={() => openInCabinet('developer', d.developerId!)}>{d.developer}</button>
                    : (d.developer || '—')}
                </td>
                <td className="small dev-table__col" data-label={t('Units')}>
                  <button type="button" className="link-under" onClick={() => setOpen({ dev: d, section: 'units' })}>{fmtNumber(unitsOf[d.id] ?? 0)}</button>
                </td>
                <td className="small dev-table__col" data-label={t('Area')}>{d.neighborhood || '—'}</td>
                <td className="small dev-table__col" data-label={t('Status')} style={{ whiteSpace: 'nowrap' }}>
                  {t(salesLabel(d.sales))}
                  {d.completion && <div className="tiny muted">{d.completion}</div>}
                </td>
                <td className="td--act">
                  <RowActions label={t('More actions')} actions={[
                    { label: t('Manage'), icon: 'pencil', onClick: () => setOpen({ dev: d, section: 'overview' }) },
                    { label: t('Post news'), icon: 'bell', onClick: () => setOpen({ dev: d, section: 'news' }) },
                    ...(onPromote && d.active ? [{ label: t('Promote'), icon: 'sparkle', onClick: () => onPromote(d.id) }] : []),
                    { label: t(pins.isPinned(d.id) ? 'Unpin' : 'Pin to the top'), icon: 'pushpin', menu: true, onClick: () => pins.toggle(d.id) },
                    { label: t('Open page'), icon: 'eye', href: `/developments/${d.slug}`, newTab: true, menu: true },
                    { label: t('Booklet PDF'), icon: 'download', href: `/developments/${d.slug}/booklet`, newTab: true, menu: true },
                    { label: t('Price list PDF'), icon: 'download', href: `/developments/${d.slug}/price-list`, newTab: true, menu: true },
                  ]} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
          )}
        {pg.pager}
        </>
      )}
      {guard.modal}
      {/* новий ЖК і керування ЖК — у вікні поверх списку, список лишається на місці */}
      {open === 'new' && (
        <AdminModal title={t('New project')} sub={t('Start with the basics — photos, features, documents and news come next, each in its own section.')} onClose={() => setOpen(null)}>
          <NewDevelopment developerId={newFor} onCancel={() => setOpen(null)}
            onCreated={(d) => {
              load(); setOpen({ dev: d, section: 'units' });
              if (d.planWait) planWaitNotice('developments');
            }} />
        </AdminModal>
      )}
      {open && open !== 'new' && (
        <DevelopmentManager
          key={open.dev.id}
          initial={open.dev}
          section={open.section}
          onClose={close}
          onDeleted={close}
          onUnitsAdded={onUnitsAdded}
          isAdmin={isAdmin}
        />
      )}
    </div>
  );
}

type Section = 'overview' | 'units' | 'details' | 'location' | 'media' | 'documents' | 'construction' | 'guide' | 'news';

const SECTIONS: [Section, string, string][] = [
  ['overview', 'Overview', 'home'],
  ['units', 'Buildings & units', 'building'],
  ['details', 'Features', 'list'],
  ['location', 'Location & contacts', 'pin'],
  ['media', 'Photos & video', 'camera'],
  ['documents', 'Documents', 'deed'],
  ['construction', 'Construction', 'crane'],
  ['guide', 'Resident guide', 'headset'],
  ['news', 'News', 'bell'],
];

/** Забудовник зі списку профілів; «new» — завести новий профіль просто з форми */
function useDeveloperPicker(dev: Development | null, preset = '') {
  const t = useT();
  const [developers, setDevelopers] = useState<Developer[]>([]);
  const [developerId, setDeveloperId] = useState(dev?.developerId ?? preset);
  const [newDeveloper, setNewDeveloper] = useState(!dev?.developerId && dev?.developer ? dev.developer : '');
  useEffect(() => {
    fetch('/api/developers').then((r) => r.json()).then((d) => {
      const list: Developer[] = d.items ?? [];
      setDevelopers(list);
      // старий ЖК із назвою текстом — підхоплюємо профіль з такою ж назвою
      if (!dev?.developerId && dev?.developer) {
        const same = list.find((x) => x.name.toLowerCase() === dev.developer.toLowerCase());
        if (same) { setDeveloperId(same.id); setNewDeveloper(''); } else setDeveloperId('new');
      }
    }).catch(() => {});
  }, [dev]);

  /** Поля для збереження; новий профіль створюється тут же. null — не вдалося. */
  async function resolve(): Promise<{ developerId: string | null; developer: string } | null> {
    if (developerId === 'new') {
      if (!newDeveloper.trim()) return { developerId: null, developer: '' };
      const r = await fetch('/api/developers', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newDeveloper.trim() }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { toast(d.error ?? t('Could not add the developer')); return null; }
      setDevelopers((list) => [...list, d.developer]);
      setDeveloperId(d.developer.id);
      setNewDeveloper('');
      return { developerId: d.developer.id, developer: d.developer.name };
    }
    return { developerId: developerId || null, developer: developers.find((x) => x.id === developerId)?.name ?? '' };
  }

  const field = (
    <div className="field"><label>{t('Developer')}</label>
      <DeveloperSelect developers={developers} value={developerId} onChange={setDeveloperId}
        onNew={() => setDeveloperId('new')} label={t('Developer')} />
      {developerId === 'new' && (
        <input className="input" style={{ marginTop: 8 }} maxLength={120} autoFocus value={newDeveloper}
          onChange={(e) => setNewDeveloper(e.target.value)} placeholder={t('Company name')} />
      )}
      {developerId && developerId !== 'new' && (
        <span className="tiny muted">
          <Link href={`/developers/${developers.find((d) => d.id === developerId)?.slug ?? ''}`} target="_blank">{t('Open the developer page')}</Link>
        </span>
      )}
    </div>
  );
  return { field, resolve };
}

/** Новий ЖК: лише те, без чого сторінки не буде. Решта — у розділах після створення. */
function NewDevelopment({ developerId, onCancel, onCreated }: { developerId?: string; onCancel: () => void; onCreated: (d: Development) => void }) {
  const t = useT();
  const picker = useDeveloperPicker(null, developerId);
  const [area, setArea] = useState('West Bay');
  const [saving, setSaving] = useState(false);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setSaving(true);
    const developer = await picker.resolve();
    if (!developer) return setSaving(false);
    const [lat, lng] = AREA_CENTRES[area] ?? AREA_CENTRES['West Bay'];
    const res = await fetch('/api/developments', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...Object.fromEntries(fd.entries()), ...developer, neighborhood: area, lat, lng, active: true }),
    });
    setSaving(false);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return toast(data.error ?? t('Something went wrong'));
    toast(t(data.development?.planWait ? 'Development saved as a draft — waiting for a plan'
      : 'Development created — now add its buildings and units'));
    onCreated(data.development);
  }

  return (
      <form className="form-grid" onSubmit={submit}>
        <div className="field full"><label>{t('Name')}</label>
          <input className="input" name="name" required maxLength={120} placeholder={t('Ocean View Residences')} autoFocus /></div>
        {picker.field}
        <div className="field"><label>{t('Area')}</label>
          <Select className="input" value={area} onChange={(e) => setArea(e.target.value)}>
            <AreaOptions current={area} />
          </Select></div>
        <div className="field"><label>{t('Sales')}</label>
          <Select className="input" name="sales" defaultValue="open">
            {SALES_STATUSES.map(([k, label]) => <option key={k} value={k}>{t(label)}</option>)}
          </Select></div>
        <div className="field"><label>{t('Completion')}</label>
          <input className="input" name="completion" maxLength={40} placeholder="Q4 2026" /></div>
        <div className="field"><label>{t('Construction stage')}</label>
          <Select className="input" name="stage" defaultValue="construction">
            {BUILDING_STAGES.map(([k, label]) => <option key={k} value={k}>{t(label)}</option>)}
          </Select></div>
        <div className="field"><label>{t('Built, %')}</label>
          <input className="input" name="progress" type="number" min={0} max={100} placeholder="60" /></div>
        <div className="adm-modal__foot full">
          <button type="button" className="link-under" onClick={onCancel}>{t('Cancel')}</button>
          <button className="btn btn--primary" disabled={saving}>{t(saving ? 'Creating…' : 'Create development')}</button>
        </div>
      </form>
  );
}

/** Сторінка керування одним ЖК: шапка з цифрами, розділи зліва, один розділ за раз. */
export function DevelopmentManager({ initial, section: start, onClose, onDeleted, onUnitsAdded, isAdmin, notice, companyHref }: {
  initial: Development;
  /** куди веде чип компанії в адмінці; у кабінеті — вкладка Company з відкритою компанією */
  companyHref?: string;
  /** плашка над вмістом — адмін править чужий ЖК від імені клієнта */
  notice?: React.ReactNode;
  section: Section;
  onClose: () => void;
  onDeleted: () => void;
  onUnitsAdded: () => void;
  isAdmin: boolean;
}) {
  const t = useT();
  const [dev, setDev] = useState(initial);
  const [section, setSection] = useState<Section>(start);
  const [units, setUnits] = useState<Listing[]>([]);
  const [buildings, setBuildings] = useState<Building[]>([]);

  const loadUnits = useCallback(async () => {
    const d = await fetch(`/api/developments/${dev.id}`).then((r) => r.json()).catch(() => ({}));
    setUnits(d.units ?? []);
  }, [dev.id]);
  const loadBuildings = useCallback(async () => {
    const d = await fetch(`/api/developments/${dev.id}/buildings`).then((r) => r.json()).catch(() => ({}));
    setBuildings(d.items ?? []);
  }, [dev.id]);
  useEffect(() => { loadUnits(); loadBuildings(); }, [loadUnits, loadBuildings]);
  // голоси покупців «ціни правильні?» за 90 днів (0087)
  const [votes, setVotes] = useState<{ ok: number; wrong: number }>({ ok: 0, wrong: 0 });
  useEffect(() => {
    fetch(`/api/developments/${dev.id}/feedback`).then((r) => r.json()).then(setVotes).catch(() => {});
  }, [dev.id]);

  /** Зберегти частину полів ЖК — кожен розділ шле лише свої */
  async function patch(fields: Record<string, unknown>, done = t('Saved')) {
    const res = await fetch(`/api/developments/${dev.id}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(fields),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) { toast(data.error ?? t('Could not save')); return false; }
    setDev(data.development);
    // «Publish» понад ліміт тарифу — збережено, але приховано: пояснюємо чому і що робити
    if (fields.active === true && data.development?.planWait) planWaitNotice('developments');
    else toast(done);
    return true;
  }

  async function remove() {
    if (!await ask(t('Delete {name}? Its units stay as separate listings.', { name: dev.name }), { ok: 'Delete', danger: true })) return;
    const res = await fetch(`/api/developments/${dev.id}`, { method: 'DELETE' });
    if (!res.ok) return toast(t('Not allowed'));
    toast(t('Project deleted'));
    onDeleted();
  }

  const live = units.filter((u) => u.active).length;
  const free = units.filter((u) => u.status === 'available').length;

  return (
    <AdminModal wide onClose={onClose}
      title={dev.name}
      sub={[dev.developer, dev.neighborhood, t(salesLabel(dev.sales))].filter(Boolean).join(' · ')}>
      <div className="dev-mgr">
      {notice}
      {/* ланцюжок Компанія › Проект › Обʼєкти: видно, чий це ЖК і де його обʼєкти */}
      <nav className="co-links dev-mgr__chain" aria-label={t('Linked to')}>
        {dev.developerId ? (
          companyHref
            ? <Link className="co-link" href={companyHref}><Icon name="briefcase" size={16} />{t('Developer')} <b>{dev.developer}</b></Link>
            : <button type="button" className="co-link" onClick={() => { onClose(); openInCabinet('developer', dev.developerId!); }}>
                <Icon name="briefcase" size={16} />{t('Developer')} <b>{dev.developer}</b>
              </button>
        ) : (
          <button type="button" className="co-link" onClick={() => setSection('overview')}>
            <Icon name="briefcase" size={16} />{t('No developer — link one')}
          </button>
        )}
        <Icon name="chevron" size={16} className="dev-mgr__sep" />
        <span className="co-link is-on"><Icon name="crane" size={16} />{dev.name}</span>
        <Icon name="chevron" size={16} className="dev-mgr__sep" />
        <button type="button" className="co-link" onClick={() => setSection('units')}>
          <Icon name="home" size={16} /><b>{fmtNumber(units.length)}</b> {t(units.length === 1 ? 'unit' : 'units')}
        </button>
      </nav>
      <div className="dev-mgr__head">
        <Photo className="dev-card__img" src={dev.photos[0]} label="" />
        <div className="dev-mgr__stats small">
          <span><b>{live}</b> {t('live')}</span>
          <span><b>{free}</b> {t('available')}</span>
          <span><b>{buildings.length}</b> {t(buildings.length === 1 ? 'building' : 'buildings')}</span>
          {votes.wrong > 0 && (
            <span className="pill pill--warn" title={t('Buyers who said the prices look out of date, last 90 days')}>
              {t(votes.wrong === 1 ? '1 buyer says prices are out of date' : '{n} buyers say prices are out of date', { n: votes.wrong })}
            </span>
          )}
          {!dev.active && dev.planWait && <span className="pill pill--warn">{t('Waiting for plan')}</span>}
        </div>
        <div className="dev-mgr__acts">
          <button type="button" className={`btn btn--sm ${dev.active ? 'btn--ghost' : 'btn--primary'}`}
            onClick={() => patch({ active: !dev.active }, t(dev.active ? 'Development hidden' : 'Development published'))}>
            {t(dev.active ? 'Unpublish' : 'Publish')}
          </button>
          <Link className="btn btn--ghost btn--sm" href={`/developments/${dev.slug}`} target="_blank">{t('Open page')}</Link>
        </div>
      </div>

      {/* розділи — вкладки-сегмент в один ряд; не влазить — гортається вбік */}
      <div className="crm-tabs dev-mgr__tabs" role="tablist" aria-label={t('Project sections')}>
        {SECTIONS.map(([k, label]) => (
          <button key={k} type="button" role="tab" aria-selected={section === k}
            className={`crm-tab ${section === k ? 'is-on' : ''}`} onClick={() => setSection(k)}>
            {t(label)}
          </button>
        ))}
      </div>

        <div className="dev-mgr__pane">
          {section === 'overview' && <OverviewSection dev={dev} patch={patch} onDelete={remove} onGo={setSection} />}
          {section === 'units' && (
            <>
              <UnitBoard units={units} buildings={buildings} onChanged={() => { loadUnits(); onUnitsAdded(); }} />
              <BuildingsEditor devId={dev.id} items={buildings} units={units} onChange={loadBuildings} />
              <PriceListImport dev={dev} buildings={buildings} onAdded={() => { loadUnits(); onUnitsAdded(); }} />
            </>
          )}
          {section === 'details' && <FeaturesSection dev={dev} patch={patch} />}
          {section === 'location' && (
              <LocationSection dev={dev} patch={patch}
                onVisit={(visitCapacity, blackoutDates) => setDev((d) => ({ ...d, visitCapacity, blackoutDates }))} />
          )}
          {section === 'media' && <MediaSection dev={dev} patch={patch} />}
          {section === 'documents' && <DocumentsEditor devId={dev.id} isAdmin={isAdmin} />}
          {section === 'construction' && <ProgressEditor devId={dev.id} buildings={buildings} />}
          {section === 'guide' && <GuideEditor dev={dev} patch={patch} />}
          {section === 'news' && <NewsEditor devId={dev.id} />}
        </div>
      </div>
    </AdminModal>
  );
}

type Patch = (fields: Record<string, unknown>, done?: string) => Promise<boolean>;

/** Сіра плашка розділу (DESIGN.md §0.2): заголовок, пояснення, дія справа, поля — білі */
function Card({ title, note, action, children }: {
  title: string; note?: string; action?: React.ReactNode; children: React.ReactNode;
}) {
  return (
    <section className="dsec">
      <div className="dsec__head">
        <div>
          <h4>{title}</h4>
          {note && <p className="small muted">{note}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

/** Поле з одиницею всередині рамки ($, %, months) — DESIGN.md §6 */
function Unit({ pre, suf, children }: { pre?: string; suf?: string; children: React.ReactNode }) {
  return (
    <span className="calc__inline">
      {pre && <span className="muted">{pre}</span>}
      {children}
      {suf && <span className="muted">{suf}</span>}
    </span>
  );
}

/** Форма одного розділу: збирає свої поля й зберігає лише їх; «Save» липне до низу вікна */
function SectionForm({ title, hint, onSave, children }: {
  title: string;
  hint?: string;
  onSave: (fd: FormData) => Promise<unknown>;
  children: React.ReactNode;
}) {
  const t = useT();
  const [saving, setSaving] = useState(false);
  return (
    <form className="dsecs" aria-label={title} onSubmit={async (e) => {
      e.preventDefault();
      setSaving(true);
      await onSave(new FormData(e.currentTarget));
      setSaving(false);
    }}>
      {children}
      <div className="adm-modal__foot dev-mgr__foot">
        {/* назву розділу вже дала вкладка — у футері лише пояснення */}
        {hint && <span className="small muted dev-mgr__hint">{hint}</span>}
        <button className="btn btn--primary" disabled={saving}>{t(saving ? 'Saving…' : 'Save')}</button>
      </div>
    </form>
  );
}

const entries = (fd: FormData) => Object.fromEntries(fd.entries());

function OverviewSection({ dev, patch, onDelete, onGo }: {
  dev: Development; patch: Patch; onDelete: () => void; onGo: (s: Section) => void;
}) {
  const t = useT();
  const picker = useDeveloperPicker(dev);
  // що ще не заповнено — підказки з переходом у потрібний розділ
  const todo: [Section, string][] = ([
    [!dev.photos.length, 'media', 'Add photos'],
    [!dev.text, 'overview', 'Write a description'],
    [!dev.amenities.length && !dev.construction, 'details', 'Fill in the building features'],
    [!dev.address && !dev.office, 'location', 'Add the address or sales office'],
  ] as [boolean, Section, string][]).filter(([missing]) => missing).map(([, s, label]) => [s, label]);

  return (
    <SectionForm title={t('Overview')} hint={t('Name, developer and the description at the top of the page.')}
      onSave={async (fd) => {
        const developer = await picker.resolve();
        const { offerTitle, offerText, offerUntil, ...rest } = entries(fd);
        if (developer) await patch({ ...rest, ...developer, offer: { title: offerTitle, text: offerText, until: offerUntil } });
      }}>
      {todo.length > 0 && (
        <div className="dev-mgr__todo">
          <b className="small">{t('To finish the page')}</b>
          <div className="chip-row">
            {todo.map(([s, label]) => (
              <button key={label} type="button" className="chip-btn" onClick={() => onGo(s)}>{t(label)}</button>
            ))}
          </div>
        </div>
      )}
      <Card title={t('Basics')}>
        <div className="form-grid">
          <div className="field full"><label>{t('Name')}</label>
            <input className="input" name="name" required maxLength={120} defaultValue={dev.name} /></div>
          {picker.field}
          <div className="field"><label>{t('Sales')}</label>
            <Select className="input" name="sales" defaultValue={dev.sales}>
              {SALES_STATUSES.map(([k, label]) => <option key={k} value={k}>{t(label)}</option>)}
            </Select></div>
          <div className="field"><label>{t('Completion')}</label>
            <input className="input" name="completion" maxLength={40} defaultValue={dev.completion} placeholder="Q4 2026" /></div>
          <div className="field"><label>{t('Construction stage')}</label>
            <Select className="input" name="stage" defaultValue={dev.stage}>
              {BUILDING_STAGES.map(([k, label]) => <option key={k} value={k}>{t(label)}</option>)}
            </Select>
            <span className="tiny muted">{t('With one building it also sets the building; with several it follows the least ready one.')}</span></div>
          <div className="field"><label>{t('Built so far')}</label>
            <Unit suf="%">
              <input className="input" name="progress" type="number" min={0} max={100} defaultValue={dev.progress ?? ''} placeholder="60" />
            </Unit>
            <span className="tiny muted">{t('Shown while under construction. Leave empty if unknown.')}</span></div>
        </div>
      </Card>
      <Card title={t('Description')} note={t('What makes this project special: location, views, finishes, who it suits…')}>
        <textarea className="input" name="text" rows={7} maxLength={8000} defaultValue={dev.text} aria-label={t('Description')} />
      </Card>
      <Card title={t('How it looks on Google')} note={t('The project page in Google search. Updates as you type the name and description.')}>
        <FormGooglePreview
          build={(fd, l) => developmentSnippet({ ...dev, name: field(fd, 'name', dev.name), text: field(fd, 'text', dev.text) }, l)}
          hint={t('Write a description: its first lines go into the Google snippet.')} />
      </Card>
      {/* спецпропозиція — безкоштовно на сторінці ЖК і на вітрині /developments/offers (0084) */}
      <Card title={t('Special offer')}
        note={t('A discount, a payment plan or a bonus for buyers. Shown on the project page and on the Offers page. Leave the title empty to remove it.')}>
        <div className="form-grid">
          <div className="field full"><label>{t('Offer title')}</label>
            <input className="input" name="offerTitle" maxLength={80} defaultValue={dev.offer.title}
              placeholder={t('5% off for full payment until March')} /></div>
          <div className="field full"><label>{t('Details')}</label>
            <textarea className="input" name="offerText" rows={3} maxLength={400} defaultValue={dev.offer.text} /></div>
          <div className="field"><label>{t('Valid until')}</label>
            <input className="input" name="offerUntil" type="date" defaultValue={dev.offer.until} />
            <span className="tiny muted">{t('After this date the offer is hidden. Leave empty for no end date.')}</span></div>
        </div>
      </Card>
      {/* «Important information» під статусом продажів на сторінці ЖК (0087) */}
      <Card title={t('Important information')}
        note={t('A short note buyers see under the sales status: which sections are delivered, what is delayed, what to check. Leave empty to hide.')}>
        <textarea className="input" name="notice" rows={3} maxLength={400} defaultValue={dev.notice} aria-label={t('Important information')}
          placeholder={t('Buildings A and B are delivered; works continue on building C.')} />
      </Card>
      <Card title={t('Delete project')} note={t('Its units stay as separate listings.')}
        action={<button type="button" className="btn btn--danger btn--sm" onClick={onDelete}><Icon name="trash" size={16} /> {t('Delete')}</button>}>
        {null}
      </Card>
    </SectionForm>
  );
}

function FeaturesSection({ dev, patch }: { dev: Development; patch: Patch }) {
  const t = useT();
  const text = (name: keyof Development, label: string, placeholder = '', max = 120) => (
    <div className="field"><label>{t(label)}</label>
      <input className="input" name={name} maxLength={max} defaultValue={String(dev[name] ?? '')} placeholder={t(placeholder)} /></div>
  );
  return (
    <SectionForm title={t('Features')} hint={t('Shown in the features grid on the page and on every unit. Empty fields are hidden.')}
      onSave={(fd) => {
        const all = entries(fd) as Record<string, unknown>;
        const finance = { downPct: all.f_down, months: all.f_months, rate: all.f_rate, banks: all.f_banks };
        for (const k of ['f_down', 'f_months', 'f_rate', 'f_banks']) delete all[k];
        return patch({ ...all, finance });
      }}>
      <Card title={t('The building')}>
        <div className="form-grid">
          <div className="field"><label>{t('Floors')}</label>
            <input className="input" name="floors" type="number" min={1} max={200} defaultValue={dev.floors ?? ''} /></div>
          {text('projectClass', 'Class', 'Luxury', 60)}
          {text('construction', 'Construction', 'Reinforced concrete')}
          {text('walls', 'Walls', 'Concrete block')}
          {text('insulation', 'Insulation')}
          {text('climate', 'Cooling & heating', 'Split A/C in every room')}
          {text('ceiling', 'Ceiling height', '2.8 m', 60)}
          {text('finish', 'Finish', 'Turnkey, furnished')}
        </div>
      </Card>
      <Card title={t('Grounds and services')}>
        <div className="form-grid">
          {text('territory', 'Grounds', 'Gated, 24/7 security')}
          {text('backupPower', 'Backup power', 'Generator for common areas')}
          {text('water', 'Water supply', 'Cistern + municipal')}
          {text('parking', 'Parking', 'Covered, 1 space per unit')}
          <div className="field"><label>HOA</label>
            <Unit pre="$" suf={t('per month')}>
              <input className="input" name="hoa" type="number" min={0} defaultValue={dev.hoa ?? ''} />
            </Unit></div>
          <div className="field"><label>{t('Rentals')}</label>
            <Select className="input" name="rentals" defaultValue={dev.rentals ?? ''}>
              {RENTAL_RULES.map(([k, label]) => <option key={k} value={k}>{t(label)}</option>)}
            </Select></div>
          <div className="field full"><label>{t('Amenities')}</label>
            <input className="input" name="amenities" maxLength={600} defaultValue={dev.amenities.join(', ')}
              placeholder={t('Pool, gym, rooftop terrace, 24/7 security')} />
            <span className="tiny muted">{t('Comma-separated.')}</span></div>
        </div>
      </Card>
      <Card title={t('Payment and financing')}
        note={t('Buyers ask about the down payment first. With these numbers every unit page shows a payment calculator.')}>
        <div className="form-grid">
          <div className="field full"><label>{t('Payment plan')}</label>
            <textarea className="input" name="payment" rows={4} maxLength={2000} defaultValue={dev.payment}
              placeholder={'10% reservation deposit\n40% on signing\n50% on delivery'} />
            <span className="tiny muted">{t('One step per line. Start a step with its percent (“30% on signing”) and buyers see the amounts for each unit price.')}</span></div>
          <div className="field"><label>{t('Down payment')}</label>
            <Unit suf="%">
              <input className="input" name="f_down" type="number" min={0} max={100} step="0.5" defaultValue={dev.finance.downPct ?? ''} placeholder="30" />
            </Unit></div>
          <div className="field"><label>{t('Developer installments')}</label>
            <Unit suf={t('months')}>
              <input className="input" name="f_months" type="number" min={1} max={240} defaultValue={dev.finance.months ?? ''} placeholder="24" />
            </Unit></div>
          <div className="field"><label>{t('Interest on installments')}</label>
            <Unit suf={t('% a year')}>
              <input className="input" name="f_rate" type="number" min={0} max={40} step="0.1" defaultValue={dev.finance.rate ?? ''} placeholder={t('0 if interest-free')} />
            </Unit></div>
          <div className="field"><label>{t('Partner banks')}</label>
            <input className="input" name="f_banks" maxLength={400} defaultValue={dev.finance.banks.join(', ')} placeholder="BAC Credomatic, Banco Atlántida, Ficohsa" />
            <span className="tiny muted">{t('Comma-separated.')}</span></div>
        </div>
      </Card>
    </SectionForm>
  );
}

/** Райони, згруповані за містом; район не з довідника лишаємо, щоб не загубити */
function AreaOptions({ current }: { current: string }) {
  return (
    <>
      {current && !regionOfArea(current) && <option value={current}>{current}</option>}
      {REGIONS.map((r) => (
        <optgroup key={r.slug} label={r.name}>
          {Object.keys(r.areas).map((n) => <option key={n} value={n}>{n}</option>)}
        </optgroup>
      ))}
    </>
  );
}

/** Рядок графіка в редакторі: вихідний день теж тримає години, щоб перемикач повертав їх назад */
type DayRow = { on: boolean; open: string; close: string };
const TYPICAL_WEEK: DayRow[] = WEEKDAYS.map((_, i) => ({ on: i < 6, open: '09:00', close: i < 5 ? '17:00' : '13:00' }));

function LocationSection({ dev, patch, onVisit }: {
  dev: Development; patch: Patch; onVisit: (capacity: number, blackout: string[]) => void;
}) {
  const t = useT();
  const [area, setArea] = useState(dev.neighborhood);
  const [pin, setPin] = useState<[number, number]>([dev.lat, dev.lng]);
  const [week, setWeek] = useState<DayRow[]>(() => WEEKDAYS.map((_, i) => {
    const d = dev.schedule[i];
    return d ? { on: true, ...d } : { on: false, open: '09:00', close: '17:00' };
  }));
  const visit = useVisitFields(dev);
  const setDay = (i: number, v: Partial<DayRow>) => setWeek((w) => w.map((d, j) => (j === i ? { ...d, ...v } : d)));
  return (
    <SectionForm title={t('Location & contacts')} hint={t('Where the project is and where buyers visit the sales office.')}
      onSave={async (fd) => {
        // інакше база мовчки зробила б такий день вихідним
        const bad = week.findIndex((d) => d.on && d.close <= d.open);
        if (bad >= 0) return toast(`${t(WEEKDAYS[bad])}: ${t('closing time must be after opening time')}`);
        const ok = await patch({
          ...entries(fd), neighborhood: area, lat: pin[0], lng: pin[1],
          schedule: week.map((d) => (d.on ? { open: d.open, close: d.close } : null)),
        });
        if (!ok) return;
        // запис на візит зберігається окремо (/visit-settings), але однією кнопкою з рештою розділу
        const v = await visit.save(dev.id);
        if (v) onVisit(v.capacity, v.blackout);
      }}>
      <Card title={t('Address')}>
        <div className="form-grid">
          <div className="field"><label>{t('Area')}</label>
            <Select className="input" value={area} onChange={(e) => {
              setArea(e.target.value);
              if (AREA_CENTRES[e.target.value]) setPin(AREA_CENTRES[e.target.value]);
            }}>
              <AreaOptions current={area} />
            </Select></div>
          <div className="field"><label>{t('Address')}</label>
            <input className="input" name="address" maxLength={120} defaultValue={dev.address} /></div>
          <div className="field full"><label>{t('Location on the map')}</label>
            <LocationPicker value={pin} onChange={setPin} /></div>
        </div>
      </Card>
      <Card title={t('Sales office')}>
        <div className="form-grid">
          <div className="field"><label>{t('Sales office')}</label>
            <input className="input" name="office" maxLength={160} defaultValue={dev.office} placeholder={t('Leave empty if on site')} /></div>
          <div className="field"><label>{t('Project website')}</label>
            <input className="input" name="website" maxLength={200} defaultValue={dev.website} placeholder="example.com" /></div>
        </div>
        <SalesContactField dev={dev} />
      </Card>
      <Card title={t('Sales office hours')}
        note={t('Buyers book a visit in 30-minute slots inside these hours (Honduras time). Switch every day off to turn booking off.')}
        action={<button type="button" className="btn btn--sm" onClick={() => setWeek(TYPICAL_WEEK)}>{t('Fill Mon–Fri 9–17, Sat 9–13')}</button>}>
        <div className="vh__days">
          {week.map((d, i) => (
            <div key={WEEKDAYS[i]} className={`vh__day${d.on ? '' : ' is-off'}`}>
              <button type="button" role="switch" aria-checked={d.on} aria-label={t(WEEKDAYS[i])}
                className={`switch${d.on ? ' is-on' : ''}`} onClick={() => setDay(i, { on: !d.on })} />
              <b className="vh__name">{t(WEEKDAYS[i])}</b>
              {d.on ? (
                <span className="vh__time">
                  <Select className="input input--sm" value={d.open} onChange={(e) => setDay(i, { open: e.target.value })}
                    aria-label={`${t(WEEKDAYS[i])} ${t('from')}`}>
                    {slotOptions(d.open).map((v) => <option key={v} value={v}>{v}</option>)}
                  </Select>
                  <span className="muted">–</span>
                  <Select className="input input--sm" value={d.close} onChange={(e) => setDay(i, { close: e.target.value })}
                    aria-label={`${t(WEEKDAYS[i])} ${t('to')}`}>
                    {slotOptions(d.close).map((v) => <option key={v} value={v}>{v}</option>)}
                  </Select>
                </span>
              ) : <span className="small muted vh__time">{t('Closed')}</span>}
            </div>
          ))}
        </div>
        <div className="field dsec__after"><label>{t('Hours note')}</label>
          <input className="input" name="hours" maxLength={200} defaultValue={dev.hours} placeholder={t('Closed on public holidays')} /></div>
      </Card>
      <Card title={t('Visit booking')} note={t('How many buyers the sales office can see at once, and days it is closed.')}>
        {visit.fields}
      </Card>
    </SectionForm>
  );
}

type TeamPerson = { id: string; name: string; avatar: string; phone: string; whatsapp: string };

/**
 * Хто відповідає покупцям у «Sales office contacts»: людина з команди проекту (її ім'я, фото й номери)
 * або свої номери відділу продажів. Значення йдуть у форму розділу прихованим полем і звичайними полями.
 */
function SalesContactField({ dev }: { dev: Development }) {
  const t = useT();
  const [mode, setMode] = useState<'team' | 'own'>(dev.salesContactId ? 'team' : 'own');
  const [pick, setPick] = useState(dev.salesContactId ?? '');
  const [team, setTeam] = useState<TeamPerson[] | null>(null);
  useEffect(() => {
    fetch(`/api/developments/${dev.id}/team`).then((r) => r.json())
      .then((d) => setTeam(d.members ?? []))
      .catch(() => setTeam([]));
  }, [dev.id]);
  return (
    <div className="sc-field dsec__after">
      <label className="sc-field__lbl">{t('Who answers buyers')}</label>
      <div className="crm-tabs" role="tablist" aria-label={t('Who answers buyers')}>
        <button type="button" role="tab" aria-selected={mode === 'team'} className={`crm-tab${mode === 'team' ? ' is-on' : ''}`}
          onClick={() => setMode('team')}>{t('Someone from the team')}</button>
        <button type="button" role="tab" aria-selected={mode === 'own'} className={`crm-tab${mode === 'own' ? ' is-on' : ''}`}
          onClick={() => setMode('own')}>{t('Own contact')}</button>
      </div>
      <input type="hidden" name="salesContactId" value={mode === 'team' ? pick : ''} />
      {mode === 'team' ? (
        team === null ? <SkRows n={2} title={false} /> : team.length ? (
          <>
            <div className="sc-pick" role="radiogroup" aria-label={t('Someone from the team')}>
              {team.map((m) => (
                <button key={m.id} type="button" role="radio" aria-checked={pick === m.id}
                  className={`sc-pick__row${pick === m.id ? ' is-on' : ''}`} onClick={() => setPick(m.id)}>
                  <Avatar src={m.avatar} name={m.name} className="ava--44" />
                  <span className="sc-pick__who">
                    <b>{m.name || t('No name yet')}</b>
                    <span className="small muted">{m.phone || t('No phone in the profile')}</span>
                  </span>
                  {pick === m.id && <Icon name="check" size={20} />}
                </button>
              ))}
            </div>
            <p className="small muted">{t('The project page shows this person’s name, photo, phone and WhatsApp from their profile.')}</p>
            {!pick && <p className="small err-text">{t('Pick a person, or switch to “Own contact”.')}</p>}
          </>
        ) : <p className="small muted">{t('Nobody in the team yet. Invite people on the Team tab, or add your own contact.')}</p>
      ) : (
        <>
          <div className="form-grid">
            <div className="field"><label>{t('Sales office phone')}</label>
              <PhoneInput name="salesPhone" defaultValue={dev.salesPhone} /></div>
            <div className="field"><label>{t('Sales office WhatsApp')}</label>
              <PhoneInput name="salesWhatsapp" defaultValue={dev.salesWhatsapp} placeholder={t('Same as the phone')} /></div>
          </div>
          <p className="small muted">{t('Shown in “Sales office contacts” on the project page. Leave empty to use the phone and WhatsApp from your profile.')}</p>
        </>
      )}
    </div>
  );
}

function MediaSection({ dev, patch }: { dev: Development; patch: Patch }) {
  const t = useT();
  const [photos, setPhotos] = useState<string[]>(dev.photos);
  return (
    <SectionForm title={t('Photos & video')} hint={t('The first photo is the cover on cards and at the top of the page.')}
      onSave={(fd) => patch({ ...entries(fd), photos })}>
      <Card title={t('Photos')}>
        <PhotoUploader value={photos} onChange={setPhotos} max={30} watermark />
      </Card>
      <Card title={t('Video and tour')}>
        <div className="form-grid">
          <div className="field"><label>{t('Video link')}</label>
            <input className="input" name="video" maxLength={500} defaultValue={dev.video} placeholder="https://youtube.com/watch?v=…" />
            <span className="tiny muted">{t('YouTube or Vimeo — plays right on the page.')}</span></div>
          <div className="field"><label>360° tour or drone flyover</label>
            <input className="input" name="tour" maxLength={500} defaultValue={dev.tour} placeholder="https://my.matterport.com/show/?m=…" />
            <span className="tiny muted">{t('Matterport, Kuula or a YouTube 360 video.')}</span></div>
        </div>
      </Card>
    </SectionForm>
  );
}

/** Доми ЖК: список, додавання й правка в рядку. Квартири привʼязуються при заливці прайсу або у формі квартири. */
function BuildingsEditor({ devId, items, units, onChange }: { devId: string; items: Building[]; units: Listing[]; onChange: () => void }) {
  const t = useT();
  const [editing, setEditing] = useState<Building | 'new' | null>(null);
  const [photo, setPhoto] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  function open(b: Building | 'new') {
    setEditing(b);
    setPhoto(b !== 'new' && b.photo ? [b.photo] : []);
  }

  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editing) return;
    const fd = new FormData(e.currentTarget);
    setSaving(true);
    const res = await fetch(editing === 'new' ? `/api/developments/${devId}/buildings` : `/api/buildings/${editing.id}`, {
      method: editing === 'new' ? 'POST' : 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...Object.fromEntries(fd.entries()), photo: photo[0] ?? '' }),
    });
    setSaving(false);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return toast(data.error ?? t('Something went wrong'));
    toast(t(editing === 'new' ? 'Building added' : 'Building updated'));
    setEditing(null);
    onChange();
  }

  async function remove(b: Building) {
    if (!await ask(t('Delete {name}? Its units stay in the project.', { name: b.name }), { ok: 'Delete', danger: true })) return;
    const res = await fetch(`/api/buildings/${b.id}`, { method: 'DELETE' });
    if (!res.ok) return toast(t('Could not delete'));
    onChange();
  }

  const b = editing === 'new' ? null : editing;
  const ids = new Set(items.map((x) => x.id));
  const loose = units.filter((u) => !u.buildingId || !ids.has(u.buildingId)).length;
  return (
    <div className="units-form">
      <div className="fgroup__head">
        <label><b>{t('Buildings')}</b></label>
        <button type="button" className="btn btn--ghost btn--sm" onClick={() => open('new')}>{t('+ Add building')}</button>
      </div>
      <span className="tiny muted">{t('Each building gets its own card with construction status and its own floor grid on the page.')}</span>
      {(
        <div className="bld-admin">
          {items.map((x) => {
            const own = units.filter((u) => u.buildingId === x.id);
            const free = own.filter((u) => u.status === 'available').length;
            return (
              <div key={x.id} className="bld-admin__card">
                <button type="button" className="bld-admin__photo" onClick={() => open(x)} aria-label={t('Edit {name}', { name: x.name })}>
                  <Photo className="bld-admin__img" src={x.photo} sizes="(max-width: 560px) 100vw, 320px" label={t('No photo')} />
                  <span className={`pill bld-admin__stage bld-admin__stage--${x.stage}`}>{stageLabel(x.stage)}</span>
                </button>
                <div className="bld-admin__body">
                  <b className="bld-admin__name">{x.name}</b>
                  <div className="bld-admin__facts small muted">
                    {x.floors ? <span><Icon name="stairs" size={14} /> {x.floors} floors</span> : null}
                    {x.completion && <span><Icon name="crane" size={14} /> {x.completion}</span>}
                    {x.address && <span><Icon name="pin" size={14} /> {x.address}</span>}
                  </div>
                  <div className="bld-admin__units">
                    {own.length ? (
                      <>
                        <div className="small"><b>{free}</b> <span className="muted">of {own.length} units available</span></div>
                        <i className="bld-admin__bar"><i style={{ width: `${(free / own.length) * 100}%` }} /></i>
                      </>
                    ) : <div className="small muted">{t('No units linked yet')}</div>}
                  </div>
                </div>
                <div className="bld-admin__actions">
                  <RowActions label={t('More actions')} actions={[
                    { label: t('Edit'), icon: 'pencil', onClick: () => open(x) },
                    { label: t('Delete'), icon: 'trash', danger: true, onClick: () => remove(x) },
                  ]} />
                </div>
              </div>
            );
          })}
          <button type="button" className="bld-admin__add" onClick={() => open('new')}>
            <Icon name="plus" size={20} />
            <b>{t('Add building')}</b>
            {!items.length && <span className="tiny muted">{t('No buildings yet — units without a building are shown together.')}</span>}
          </button>
        </div>
      )}
      {items.length > 0 && loose > 0 && (
        <p className="tiny muted" style={{ margin: '10px 0 0' }}>
          {loose} {loose === 1 ? 'unit isn’t' : 'units aren’t'} linked to a building yet — choose one when you upload the price list or in the unit form.
        </p>
      )}
      {editing && (
        <AdminModal title={t(b ? 'Edit {name}' : 'Add building', { name: b?.name ?? '' })} onClose={() => setEditing(null)}>
        <form className="form-grid" onSubmit={save} key={b?.id ?? 'new'}>
          <div className="field"><label>{t('Name')}</label>
            <input className="input" name="name" required maxLength={60} defaultValue={b?.name} placeholder={t('Building A')} /></div>
          <div className="field"><label>{t('Stage')}</label>
            <Select className="input" name="stage" defaultValue={b?.stage ?? 'construction'}>
              {BUILDING_STAGES.map(([k, label]) => <option key={k} value={k}>{t(label)}</option>)}
            </Select></div>
          <div className="field"><label>{t('Floors')}</label>
            <input className="input" name="floors" type="number" min={1} max={200} defaultValue={b?.floors ?? ''} /></div>
          <div className="field"><label>{t('Completion')}</label>
            <input className="input" name="completion" maxLength={40} defaultValue={b?.completion} placeholder="Q4 2026" /></div>
          <div className="field full"><label>{t('Address')}</label>
            <input className="input" name="address" maxLength={120} defaultValue={b?.address} /></div>
          <div className="field"><label>{t('Order on the page')}</label>
            <input className="input" name="sort" type="number" defaultValue={b?.sort ?? items.length} /></div>
          <div className="field full"><label>{t('Photo')}</label>
            <PhotoUploader value={photo} onChange={setPhoto} max={1} /></div>
          <div className="full adm-modal__foot">
            <button type="button" className="btn btn--ghost" onClick={() => setEditing(null)}>{t('Cancel')}</button>
            <button className="btn btn--primary" disabled={saving}>{t(b ? 'Save building' : 'Add building')}</button>
          </div>
        </form>
        </AdminModal>
      )}
    </div>
  );
}

/** Документи ЖК: право на землю, дозволи, акт введення. Файл — PDF або фото скану. */
function DocumentsEditor({ devId, isAdmin }: { devId: string; isAdmin: boolean }) {
  const t = useT();
  const [items, setItems] = useState<DevelopmentDocument[]>([]);
  const [editing, setEditing] = useState<DevelopmentDocument | 'new' | null>(null);
  const [file, setFile] = useState('');
  const [busy, setBusy] = useState(false);
  const [verified, setVerified] = useState(false);

  const load = useCallback(async () => {
    const d = await fetch(`/api/developments/${devId}/documents`).then((r) => r.json()).catch(() => ({}));
    setItems(d.items ?? []);
  }, [devId]);
  useEffect(() => { load(); }, [load]);

  function open(d: DevelopmentDocument | 'new') {
    setEditing(d);
    setFile(d !== 'new' ? d.file : '');
    setVerified(d !== 'new' && d.verified);
  }

  async function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    setBusy(true);
    const res = await uploadPhotos([f]);
    setBusy(false);
    if ('error' in res) return toast(res.error);
    setFile(res.urls[0]);
  }

  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editing) return;
    const fd = new FormData(e.currentTarget);
    setBusy(true);
    const res = await fetch(editing === 'new' ? `/api/developments/${devId}/documents` : `/api/documents/${editing.id}`, {
      method: editing === 'new' ? 'POST' : 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...Object.fromEntries(fd.entries()), file, ...(isAdmin ? { verified } : {}) }),
    });
    setBusy(false);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return toast(data.error ?? t('Something went wrong'));
    toast(t(editing === 'new' ? 'Document added' : 'Document updated'));
    setEditing(null);
    load();
  }

  async function remove(d: DevelopmentDocument) {
    if (!await ask(t('Delete “{title}”?', { title: d.title }), { ok: 'Delete', danger: true })) return;
    const res = await fetch(`/api/documents/${d.id}`, { method: 'DELETE' });
    if (!res.ok) return toast(t('Could not delete'));
    load();
  }

  const d = editing === 'new' ? null : editing;
  return (
    <div className="units-form">
      <div className="fgroup__head">
        <label><b>{t('Documents')}</b></label>
        <button type="button" className="btn btn--ghost btn--sm" onClick={() => open('new')}>{t('+ Add document')}</button>
      </div>
      <span className="tiny muted">{t('Land title, construction permit, environmental licence, completion certificate — buyers check these first.')}</span>
      {(
        <div className="dev-list">
          {!items.length && <p className="muted small">{t('No documents yet.')}</p>}
          {items.map((x) => (
            <div key={x.id} className="dev-list__row">
              <div>
                <b>{x.title}</b>
                <div className="small muted">
                  {DOC_KINDS.find(([k]) => k === x.kind)?.[1]}{x.number && ` · No. ${x.number}`}{x.issued && ` · ${x.issued}`}
                  {x.file ? ' · file attached' : ''}{x.verified ? ' · checked' : ''}
                </div>
              </div>
              <RowActions label={t('More actions')} actions={[
                { label: t('Edit'), icon: 'pencil', onClick: () => open(x) },
                { label: t('Delete'), icon: 'trash', danger: true, onClick: () => remove(x) },
              ]} />
            </div>
          ))}
        </div>
      )}
      {editing && (
        <AdminModal title={t(d ? 'Edit {name}' : 'Add document', { name: d?.title ?? '' })} onClose={() => setEditing(null)}>
        <form className="form-grid" onSubmit={save} key={d?.id ?? 'new'}>
          <div className="field"><label>{t('Type')}</label>
            <Select className="input" name="kind" defaultValue={d?.kind ?? 'permit'}>
              {DOC_KINDS.map(([k, label]) => <option key={k} value={k}>{t(label)}</option>)}
            </Select></div>
          <div className="field"><label>{t('Title')}</label>
            <input className="input" name="title" required maxLength={120} defaultValue={d?.title} placeholder={t('Municipal construction permit')} /></div>
          <div className="field"><label>{t('Number')}</label>
            <input className="input" name="number" maxLength={60} defaultValue={d?.number} /></div>
          <div className="field"><label>{t('Issued')}</label>
            <input className="input" name="issued" maxLength={40} defaultValue={d?.issued} placeholder={t('March 2025')} /></div>
          <div className="field full"><label>{t('Note')}</label>
            <input className="input" name="note" maxLength={300} defaultValue={d?.note} placeholder={t('Issued by the Municipality of Roatán')} /></div>
          <div className="field"><label>{t('Order on the page')}</label>
            <input className="input" name="sort" type="number" defaultValue={d?.sort ?? items.length} /></div>
          <div className="field full"><label>{t('File')}</label>
            <div className="chip-row" style={{ alignItems: 'center' }}>
              <label className="btn btn--ghost btn--sm" style={{ cursor: 'pointer' }}>
                {t(busy ? 'Uploading…' : file ? 'Replace file' : 'Upload PDF or scan')}
                <input type="file" accept="application/pdf,image/jpeg,image/png,image/webp" hidden onChange={pick} disabled={busy} />
              </label>
              {file && <a className="small" href={file} target="_blank" rel="noreferrer">{t('Open current file')}</a>}
              {file && <button type="button" className="btn btn--danger btn--sm btn--icon" title={t('Remove file')} aria-label={t('Remove file')} onClick={() => setFile('')}><Icon name="trash" size={16} /></button>}
            </div>
            <span className="tiny muted">{t('PDF up to 20 MB, or a photo up to 8 MB.')}</span></div>
          {isAdmin && (
            <div className="field full switch-row">
              <span className="switch-row__label">{t('Checked by Hogarli (admins only)')}</span>
              <button type="button" role="switch" aria-checked={verified} aria-label={t('Checked by Hogarli (admins only)')}
                className={`switch${verified ? ' is-on' : ''}`} onClick={() => setVerified(!verified)} />
            </div>
          )}
          <div className="full adm-modal__foot">
            <button type="button" className="btn btn--ghost" onClick={() => setEditing(null)}>{t('Cancel')}</button>
            <button className="btn btn--primary" disabled={busy}>{t(d ? 'Save document' : 'Add document')}</button>
          </div>
        </form>
        </AdminModal>
      )}
    </div>
  );
}

/** Хід будівництва: фото за місяць, для всього ЖК або окремого дому */
function ProgressEditor({ devId, buildings }: { devId: string; buildings: Building[] }) {
  const t = useT();
  const [items, setItems] = useState<ProgressEntry[]>([]);
  const [editing, setEditing] = useState<ProgressEntry | 'new' | null>(null);
  const [photos, setPhotos] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const d = await fetch(`/api/developments/${devId}/progress`).then((r) => r.json()).catch(() => ({}));
    setItems(d.items ?? []);
  }, [devId]);
  useEffect(() => { load(); }, [load]);

  function open(e: ProgressEntry | 'new') {
    setEditing(e);
    setPhotos(e !== 'new' ? e.photos : []);
  }

  async function save(ev: React.FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    if (!editing) return;
    if (!photos.length) return toast(t('Add at least one photo'));
    const fd = new FormData(ev.currentTarget);
    setBusy(true);
    const res = await fetch(editing === 'new' ? `/api/developments/${devId}/progress` : `/api/progress/${editing.id}`, {
      method: editing === 'new' ? 'POST' : 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...Object.fromEntries(fd.entries()), photos }),
    });
    setBusy(false);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return toast(data.error ?? t('Something went wrong'));
    toast(t(editing === 'new' ? 'Update added' : 'Update saved'));
    setEditing(null);
    load();
  }

  async function remove(e: ProgressEntry) {
    if (!await ask(t('Delete the {month} update?', { month: fmtMonth(e.month) }), { ok: 'Delete', danger: true })) return;
    const res = await fetch(`/api/progress/${e.id}`, { method: 'DELETE' });
    if (!res.ok) return toast(t('Could not delete'));
    load();
  }

  const e = editing === 'new' ? null : editing;
  const bname = (id: string | null) => buildings.find((b) => b.id === id)?.name;
  return (
    <div className="units-form">
      <div className="fgroup__head">
        <label><b>{t('Construction progress')}</b></label>
        <button type="button" className="btn btn--ghost btn--sm" onClick={() => open('new')}>{t('+ Add month')}</button>
      </div>
      <span className="tiny muted">{t('Site photos for a month — they appear on the Construction tab, newest first.')}</span>
      {(
        <div className="dev-list">
          {!items.length && <p className="muted small">{t('No updates yet.')}</p>}
          {items.map((x) => (
            <div key={x.id} className="dev-list__row">
              <div>
                <b>{fmtMonth(x.month)}</b>
                <div className="small muted">{[bname(x.buildingId), `${x.photos.length} photos`].filter(Boolean).join(' · ')}</div>
              </div>
              <RowActions label={t('More actions')} actions={[
                { label: t('Edit'), icon: 'pencil', onClick: () => open(x) },
                { label: t('Delete'), icon: 'trash', danger: true, onClick: () => remove(x) },
              ]} />
            </div>
          ))}
        </div>
      )}
      {editing && (
        <AdminModal title={t(e ? 'Edit {name}' : 'Add update', { name: e ? fmtMonth(e.month) : '' })} onClose={() => setEditing(null)}>
        <form className="form-grid" onSubmit={save} key={e?.id ?? 'new'}>
          <div className="field"><label>{t('Month')}</label>
            <input className="input" name="month" type="month" required defaultValue={e?.month.slice(0, 7) ?? new Date().toISOString().slice(0, 7)} /></div>
          {buildings.length > 0 && (
            <div className="field"><label>{t('Building')}</label>
              <Select className="input" name="buildingId" defaultValue={e?.buildingId ?? ''}>
                <option value="">{t('Whole project')}</option>
                {buildings.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </Select></div>
          )}
          <div className="field full"><label>{t('Note')}</label>
            <input className="input" name="note" maxLength={500} defaultValue={e?.note} placeholder={t('Frame up to floor 6, windows going in')} /></div>
          <div className="field full"><label>{t('Photos')}</label>
            <PhotoUploader value={photos} onChange={setPhotos} max={40} watermark /></div>
          <div className="full adm-modal__foot">
            <button type="button" className="btn btn--ghost" onClick={() => setEditing(null)}>{t('Cancel')}</button>
            <button className="btn btn--primary" disabled={busy}>{t(e ? 'Save update' : 'Add update')}</button>
          </div>
        </form>
        </AdminModal>
      )}
    </div>
  );
}

/** Новини ЖК: старт продажів, зміна цін, етапи будівництва */
function NewsEditor({ devId }: { devId: string }) {
  const t = useT();
  const [items, setItems] = useState<DevelopmentNews[]>([]);
  const [editing, setEditing] = useState<DevelopmentNews | 'new' | null>(null);
  const [photo, setPhoto] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const d = await fetch(`/api/developments/${devId}/news`).then((r) => r.json()).catch(() => ({}));
    setItems(d.items ?? []);
  }, [devId]);
  useEffect(() => { load(); }, [load]);

  function open(n: DevelopmentNews | 'new') {
    setEditing(n);
    setPhoto(n !== 'new' && n.photo ? [n.photo] : []);
  }

  async function save(ev: React.FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const fd = new FormData(ev.currentTarget);
    setBusy(true);
    const res = await fetch(!editing || editing === 'new' ? `/api/developments/${devId}/news` : `/api/news/${editing.id}`, {
      method: !editing || editing === 'new' ? 'POST' : 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...Object.fromEntries(fd.entries()), photo: photo[0] ?? '' }),
    });
    setBusy(false);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return toast(data.error ?? t('Something went wrong'));
    toast(t(!editing || editing === 'new' ? 'News published' : 'News updated'));
    setEditing('new');
    setPhoto([]);
    load();
  }

  async function remove(n: DevelopmentNews) {
    if (!await ask(t('Delete “{title}”?', { title: n.title }), { ok: 'Delete', danger: true })) return;
    const res = await fetch(`/api/news/${n.id}`, { method: 'DELETE' });
    if (!res.ok) return toast(t('Could not delete'));
    load();
  }

  // нова новина пишеться одразу зверху — без зайвого кліку «Add news»
  const n = editing && editing !== 'new' ? editing : null;
  return (
    <>
    <div className="units-form">
      <div className="fgroup__head">
        <label><b>{t('Post news')}</b></label>
      </div>
      <span className="tiny muted">{t('Sales launches, price changes, construction milestones — shown on the News tab.')}</span>
      {/* нова новина пишеться одразу зверху; редагування опублікованої — у вікні (DESIGN.md §13) */}
      {(() => {
        const form = (
        <form className="form-grid news-compose" onSubmit={save} key={n?.id ?? `new-${items.length}`}>
          <div className="field full">
            <input className="input" name="title" required maxLength={160} defaultValue={n?.title} placeholder={t('Headline, e.g. Second release: 12 new units on floors 7–9')} /></div>
          <div className="field full">
            <textarea className="input" name="body" rows={4} maxLength={4000} defaultValue={n?.body} placeholder={t('What happened and what it means for buyers…')} /></div>
          <div className="field"><label>{t('Date')}</label>
            <input className="input" name="publishedOn" type="date" required defaultValue={n?.publishedOn ?? new Date().toISOString().slice(0, 10)} /></div>
          <div className="field full"><label>{t('Photo')}</label>
            <PhotoUploader value={photo} onChange={setPhoto} max={1} /></div>
          <div className={n ? 'full adm-modal__foot' : 'full news-compose__send'}>
            {n && <button type="button" className="btn btn--ghost" onClick={() => open('new')}>{t('Cancel')}</button>}
            <button className="btn btn--primary" disabled={busy}>{t(n ? 'Save news' : 'Publish')}</button>
          </div>
        </form>
        );
        return n
          ? <AdminModal title={t('Edit news')} onClose={() => open('new')}>{form}</AdminModal>
          : form;
      })()}
    </div>
    <div className="units-form">
      <div className="fgroup__head">
        <label><b>{t('Published')}</b></label>
      </div>
      {(
        <div className="dev-list">
          {!items.length && <p className="muted small">{t('No news yet.')}</p>}
          {items.map((x) => (
            <div key={x.id} className="dev-list__row">
              <div>
                <b>{x.title}</b>
                <div className="small muted">{fmtDay(x.publishedOn)}</div>
              </div>
              <RowActions label={t('More actions')} actions={[
                { label: t('Edit'), icon: 'pencil', onClick: () => open(x) },
                { label: t('Delete'), icon: 'trash', danger: true, onClick: () => remove(x) },
              ]} />
            </div>
          ))}
        </div>
      )}
    </div>
    </>
  );
}
