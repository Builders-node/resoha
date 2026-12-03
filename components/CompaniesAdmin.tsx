'use client';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import AdminModal from './AdminModal';
import EmptyState from './EmptyState';
import HandoverModal from './HandoverModal';
import Icon from './Icon';
import OnBehalfNote from './OnBehalfNote';
import Photo from './Photo';
import RowActions from './RowActions';
import { DeveloperForm } from './DeveloperPanel';
import { SkPanel } from './Skeleton';
import { toast } from './Toaster';
import { ask } from './Confirm';
import { usePaged } from './usePaged';
import { usePins } from './usePins';
import { fmtNumber } from '@/lib/format';
import type { Developer } from '@/lib/types';

type Company = Developer & { ownerName: string; projects: number; units: number };
type Filter = 'all' | 'pinned' | 'noowner' | 'noprojects';
const FILTERS: { v: Filter; label: string; is: (c: Company, pinned: boolean) => boolean }[] = [
  { v: 'all', label: 'All', is: () => true },
  { v: 'pinned', label: 'Pinned', is: (_c, p) => p },
  { v: 'noowner', label: 'No owner', is: (c) => !c.ownerId },
  { v: 'noprojects', label: 'No projects', is: (c) => c.projects === 0 },
];

const initials = (name: string) =>
  name.replace(/[^\p{L}\p{N} ]/gu, ' ').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '·';
/** Проєкти компанії — вкладка Projects з пошуком за її назвою */
const projectsHref = (c: Company) => `/admin?tab=developments&q=${encodeURIComponent(c.name)}`;

/**
 * Адмінка → Companies: усі компанії забудовників, чиї вони, скільки в них ЖК і квартир.
 * Олівець відкриває ту саму форму компанії, що й у кабінеті клієнта, з плашкою «від імені клієнта».
 */
export default function CompaniesAdmin() {
  const [items, setItems] = useState<Company[] | null>(null);
  // «Company» у редакторі ЖК веде сюди з ?q=<назва>
  const params = useSearchParams();
  const [q, setQ] = useState(params.get('q') ?? '');
  const [filter, setFilter] = useState<Filter>('all');
  const [editing, setEditing] = useState<Company | null>(null);
  const [handing, setHanding] = useState<Company | null>(null);
  const pins = usePins('developer');

  const load = useCallback(async () => {
    const d = await fetch('/api/admin?section=companies').then((r) => r.json()).catch(() => ({}));
    setItems(d.items ?? []);
  }, []);
  useEffect(() => { load(); }, [load]);

  const needle = q.trim().toLowerCase();
  const rule = FILTERS.find((f) => f.v === filter)!;
  const shown = pins.pinFirst((items ?? []).filter((c) => rule.is(c, pins.isPinned(c.id))
    && (!needle || [c.name, c.ownerName, c.website, c.phone, c.email].some((v) => v?.toLowerCase().includes(needle)))), (c) => c.id);
  const pg = usePaged(shown, `${q}|${filter}`);

  if (items === null) return <SkPanel />;

  async function remove(c: Company) {
    if (!await ask(`Delete the ${c.name} page? Its projects stay, they just lose the link to the company.`, { ok: 'Delete', danger: true })) return;
    const res = await fetch(`/api/developers/${c.id}`, { method: 'DELETE' });
    toast(res.ok ? 'Developer page deleted' : 'Not allowed');
    if (res.ok) load();
  }

  return (
    <div className="panel adm-panel">
      <p className="muted small" style={{ marginBottom: 12 }}>
        A company owns its projects, and projects hold the units. The owner is the account that runs the company in its cabinet.
      </p>
      <div className="crm-tabs adm-tabs" role="tablist">
        {FILTERS.map((f) => {
          const n = items.filter((c) => f.is(c, pins.isPinned(c.id))).length;
          if (f.v === 'pinned' && !n && filter !== f.v) return null;
          return (
            <button key={f.v} type="button" role="tab" aria-selected={filter === f.v}
              className={`crm-tab ${filter === f.v ? 'is-on' : ''} ${n === 0 ? 'is-zero' : ''}`} onClick={() => setFilter(f.v)}>
              {f.label} <span className="crm-tab__n">{fmtNumber(n)}</span>
            </button>
          );
        })}
      </div>
      <div className="adm-bar">
        <div className="dash-filters__search adm-search">
          <Icon name="search" size={16} />
          <input className="input" type="search" value={q} placeholder="Search by developer, owner, website or phone…"
            onChange={(e) => setQ(e.target.value)} />
        </div>
      </div>

      {shown.length === 0 ? (
        <EmptyState icon={<Icon name="briefcase" size={32} />}
          title={items.length ? 'Nothing matches' : 'No developers yet'}
          text={items.length ? 'Try another search or tab.' : 'Developers appear here once an agent, a developer account or an admin creates one.'} />
      ) : (
        <>
          <table className="table adm-table">
            <thead><tr><th>Developer</th><th className="adm-col">Owner</th><th>Projects</th><th>Units</th><th /></tr></thead>
            <tbody>
              {pg.rows.map((c) => (
                <tr key={c.id}>
                  <td data-label="Developer">
                    <div className="adm-obj">
                      {c.logo
                        ? <Photo className="adm-logo adm-logo--img" src={c.logo} alt="" sizes="88px" label="" />
                        : <span className="adm-logo adm-logo--ini" aria-hidden>{initials(c.name)}</span>}
                      <div>
                        <button type="button" className="adm-obj__name" onClick={() => setEditing(c)}>
                          {c.name}
                          {c.verified && <Icon name="verified" size={16} className="ico adm-verified" aria-hidden={false} role="img" aria-label="Verified" />}
                          {pins.isPinned(c.id) && <Icon name="pushpin" size={16} className="pin-mark" aria-hidden={false} role="img" aria-label="Pinned" />}
                        </button>
                        <div className="tiny muted">{c.website.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '') || c.phone || 'No contacts yet'}</div>
                      </div>
                    </div>
                  </td>
                  <td data-label="Owner" className="adm-col small">{c.ownerName || <span className="muted">No owner</span>}</td>
                  <td data-label="Projects" className="adm-num">{fmtNumber(c.projects)}</td>
                  <td data-label="Units" className="adm-num">{fmtNumber(c.units)}</td>
                  <td className="td--act">
                    <RowActions actions={[
                      { label: 'Edit developer', icon: 'pencil', onClick: () => setEditing(c) },
                      { label: 'Its projects', icon: 'crane', href: projectsHref(c) },
                      { label: 'Open developer page', icon: 'eye', href: `/developers/${c.slug}`, newTab: true, menu: true },
                      { label: pins.isPinned(c.id) ? 'Unpin' : 'Pin to the top', icon: 'pushpin', onClick: () => pins.toggle(c.id), menu: true },
                      { label: 'Hand over…', icon: 'link', onClick: () => setHanding(c), menu: true },
                      { label: 'Delete developer page…', icon: 'trash', danger: true, onClick: () => remove(c) },
                    ]} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {pg.pager}
        </>
      )}

      {editing && (
        <AdminModal title="Edit developer" sub={editing.name} onClose={() => setEditing(null)}>
          <OnBehalfNote owner={editing.ownerName} />
          {/* зв'язки компанії: чия вона, що в ній і де її сторінка */}
          <div className="co-links">
            <span className="co-link"><Icon name="user" size={16} />Owner <b>{editing.ownerName || 'none'}</b></span>
            <Link className="co-link" href={projectsHref(editing)} onClick={() => setEditing(null)}>
              <Icon name="crane" size={16} /><b>{fmtNumber(editing.projects)}</b> {editing.projects === 1 ? 'project' : 'projects'}
            </Link>
            <span className="co-link"><Icon name="home" size={16} /><b>{fmtNumber(editing.units)}</b> {editing.units === 1 ? 'unit' : 'units'}</span>
            <Link className="co-link" href={`/developers/${editing.slug}`} target="_blank"><Icon name="eye" size={16} />Open page</Link>
          </div>
          <DeveloperForm modal admin dev={editing} onCancel={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />
        </AdminModal>
      )}
      {handing && <HandoverModal dev={handing} onClose={() => { setHanding(null); load(); }} />}
    </div>
  );
}
