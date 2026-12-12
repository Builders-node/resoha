'use client';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import { usePaged } from './usePaged';
import RowActions, { type RowAction } from './RowActions';
import { usePins } from './usePins';
import Icon from './Icon';
import Photo from './Photo';
import { toast } from './Toaster';
import { DEAL_LABELS, fmtNumber, fmtPrice } from '@/lib/format';
import { stageLabel } from '@/lib/units';
import type { Building, Development, Listing } from '@/lib/types';
import { SkPanel } from './Skeleton';
import { DevelopmentManager } from './DevelopmentsPanel';
import OnBehalfNote from './OnBehalfNote';
import Select from './Select';

type Kind = 'development' | 'building' | 'listing';
type AdminDevelopment = Development & { buildings: Building[]; units: number };

/** Один рядок у будь-якому списку: ЖК, дім або оголошення зведені до спільного вигляду. */
type Item = {
  kind: Kind; id: string; name: string; meta: string; photo: string; href: string;
  featured: boolean; rank: number; hidden: boolean;
};

const GROUPS: { kind: Kind; title: string; empty: string }[] = [
  { kind: 'development', title: 'Projects', empty: 'No project is featured yet.' },
  { kind: 'building', title: 'Buildings', empty: 'No building is featured yet.' },
  { kind: 'listing', title: 'Listings', empty: 'No listing is featured yet.' },
];
const KIND_LABEL: Record<Kind, string> = { development: 'Development', building: 'Building', listing: 'Listing' };

const byRank = (a: Item, b: Item) => a.rank - b.rank || a.name.localeCompare(b.name);

/** Зірка: залита — на головній, контур — ні. Один клік перемикає. */
export function StarButton({ on, onClick, label }: { on: boolean; onClick: () => void; label?: string }) {
  const title = on ? 'Remove from the home page' : 'Feature on the home page';
  return (
    <button type="button" className={`btn btn--sm btn--ghost btn--icon star-btn ${on ? 'is-on' : ''}`}
      title={title} aria-label={label ? `${title}: ${label}` : title} aria-pressed={on} onClick={onClick}>
      <Icon name="star" size={16} />
    </button>
  );
}

/**
 * Вкладки адмінки «Featured» (що зараз на головній і в якому порядку + швидкий пошук, щоб додати)
 * і «Projects» (усі ЖК з домами, зірка біля кожного; олівець відкриває той самий редактор ЖК, що й у кабінеті).
 */
export default function FeaturedAdmin({ mode }: { mode: 'featured' | 'developments' }) {
  const [devs, setDevs] = useState<AdminDevelopment[]>([]);
  const [listings, setListings] = useState<Listing[]>([]);
  const [busy, setBusy] = useState(true);
  // «Its projects» з Companies відкриває цю вкладку з пошуком за назвою компанії
  const params = useSearchParams();
  const [q, setQ] = useState(mode === 'developments' ? params.get('q') ?? '' : '');
  const [kind, setKind] = useState<'all' | Kind>('all');
  // вкладка таблиці ЖК
  const [state, setState] = useState('all');
  // хто веде кожен ЖК і який ЖК адмін зараз править
  const [owners, setOwners] = useState<Record<string, string>>({});
  const [managing, setManaging] = useState<AdminDevelopment | null>(null);

  const load = useCallback(async () => {
    const d = await fetch(`/api/admin?section=${mode}`).then((r) => r.json()).catch(() => ({}));
    setDevs(d.developments ?? []);
    setOwners(d.owners ?? {});
    setListings(d.listings ?? []);
    setBusy(false);
  }, [mode]);
  useEffect(() => { load(); }, [load]);

  const items = useMemo<Item[]>(() => {
    const out: Item[] = [];
    devs.forEach((d) => {
      out.push({
        kind: 'development', id: d.id, name: d.name, photo: d.photos[0] ?? '', href: `/developments/${d.slug}`,
        meta: [d.developer, d.neighborhood, `${d.units} units`].filter(Boolean).join(' · '),
        featured: d.featured, rank: d.featuredRank, hidden: !d.active,
      });
      d.buildings.forEach((b) => out.push({
        kind: 'building', id: b.id, name: b.name, photo: b.photo || d.photos[0] || '', href: `/developments/${d.slug}/layouts`,
        meta: [d.name, stageLabel(b.stage), b.completion].filter(Boolean).join(' · '),
        featured: b.featured, rank: b.featuredRank, hidden: !d.active,
      }));
    });
    listings.forEach((l) => out.push({
      kind: 'listing', id: l.id, name: l.title, photo: l.photos[0] ?? '', href: `/listings/${l.id}`,
      meta: `${DEAL_LABELS[l.deal]} · ${l.neighborhood} · ${fmtPrice(l.price, l.deal)}`,
      featured: l.featured, rank: l.featuredRank, hidden: !l.active,
    }));
    return out;
  }, [devs, listings]);

  /** Оптимістично: зірка міняється одразу, сервер наздоганяє. */
  function patchLocal(k: Kind, id: string, featured: boolean, rank?: number) {
    const set = <T extends { id: string; featured: boolean; featuredRank: number }>(x: T): T =>
      x.id === id ? { ...x, featured, featuredRank: rank ?? x.featuredRank } : x;
    if (k === 'listing') setListings((ls) => ls.map(set));
    else if (k === 'development') setDevs((ds) => ds.map(set));
    else setDevs((ds) => ds.map((d) => ({ ...d, buildings: d.buildings.map(set) })));
  }

  async function toggle(it: Item) {
    const next = !it.featured;
    const last = Math.max(0, ...items.filter((x) => x.kind === it.kind && x.featured).map((x) => x.rank));
    patchLocal(it.kind, it.id, next, next ? last + 1 : undefined);
    const res = await fetch('/api/admin', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: it.kind, id: it.id, featured: next, targetName: it.name }),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) { toast(d.error ?? 'Not allowed'); load(); return; }
    toast(next ? `${KIND_LABEL[it.kind]} featured on the home page` : 'Removed from the home page');
  }

  async function move(group: Item[], index: number, dir: -1 | 1) {
    const to = index + dir;
    if (to < 0 || to >= group.length) return;
    const order = [...group];
    [order[index], order[to]] = [order[to], order[index]];
    order.forEach((it, i) => patchLocal(it.kind, it.id, true, i + 1));
    const res = await fetch('/api/admin', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reorder: group[0].kind, ids: order.map((it) => it.id) }),
    });
    if (!res.ok) { toast('Could not save the order'); load(); }
  }

  /** Перша клітинка рядка: фото, назва й підпис — як у таблиці оголошень */
  const objCell = (it: Item, sub?: boolean, meta = it.meta) => (
    <div className={`adm-obj ${sub ? 'adm-obj--sub' : ''}`}>
      <Photo className="thumb adm-thumb" src={it.photo} label="" />
      <div>
        <Link href={it.href} target="_blank" className="adm-obj__name">{it.name}</Link>
        <div className="tiny muted">
          {meta}
          {it.hidden && !sub && <span className="pill pill--off adm-obj__pill">Hidden</span>}
        </div>
      </div>
    </div>
  );
  const star = (it: Item): RowAction => ({
    label: it.featured ? 'Remove from the home page' : 'Feature on the home page', icon: 'star', on: it.featured,
    className: 'star-btn', onClick: () => toggle(it),
  });

  // таблиця ЖК: вкладка, пошук і сторінки (хук — до раннього return); закріплені ЖК — нагорі
  const pins = usePins('development');
  const devTerm = q.trim().toLowerCase();
  const is = (d: AdminDevelopment, v: string) =>
    v === 'pinned' ? pins.isPinned(d.id) : v === 'featured' ? d.featured || d.buildings.some((b) => b.featured) : v === 'hidden' ? !d.active : true;
  const shown = pins.pinFirst(devs.filter((d) => is(d, state)).filter((d) => !devTerm
    || [d.name, d.developer, d.neighborhood, owners[d.agentId] ?? '', ...d.buildings.map((b) => b.name)].some((x) => x.toLowerCase().includes(devTerm))), (d) => d.id);
  const pgDevs = usePaged(shown, `${state}|${q}`);

  if (busy) return <SkPanel />;

  if (mode === 'developments') {
    const itemOf = (k: Kind, id: string) => items.find((x) => x.kind === k && x.id === id)!;
    return (
      <div className="panel">
        {/* назва розділу вже в заголовку сторінки — тут лише пояснення */}
        <p className="muted small" style={{ marginBottom: 12 }}>
          Every project of every client. The pencil opens the same editor the client has in their cabinet; the star puts a project on the home page.
        </p>
        <div className="crm-tabs adm-tabs" role="tablist">
          {[['all', 'All'], ['pinned', 'Pinned'], ['featured', 'On the home page'], ['hidden', 'Hidden']].map(([v, label]) => {
            const n = v === 'all' ? devs.length : devs.filter((d) => is(d, v)).length;
            if (v === 'pinned' && !n && state !== v) return null;
            return (
              <button key={v} type="button" role="tab" aria-selected={state === v}
                className={`crm-tab ${state === v ? 'is-on' : ''} ${n === 0 ? 'is-zero' : ''}`} onClick={() => setState(v)}>
                {label} <span className="crm-tab__n">{fmtNumber(n)}</span>
              </button>
            );
          })}
        </div>
        <div className="adm-bar">
          <div className="dash-filters__search adm-search">
            <Icon name="search" size={16} />
            <input className="input" type="search" value={q} placeholder="Search by project, developer, owner, area or building…"
              onChange={(e) => setQ(e.target.value)} />
          </div>
        </div>
        {shown.length === 0 ? <p className="muted small">Nothing matches this search.</p> : (
          <>
            <table className="table adm-table">
              <thead><tr><th>Project</th><th className="adm-col">Owner</th><th>Units</th><th>State</th><th /></tr></thead>
              <tbody>
                {pgDevs.rows.map((d) => {
                  const it = itemOf('development', d.id);
                  return (
                    <Fragment key={d.id}>
                      <tr>
                        <td data-label="Project">
                          <div className="adm-obj">
                            <Photo className="thumb adm-thumb" src={it.photo} label="" />
                            <div>
                              <button type="button" className="adm-obj__name" onClick={() => setManaging(d)}>
                                {d.name}
                                {pins.isPinned(d.id) && <Icon name="pushpin" size={16} className="pin-mark" aria-hidden={false} role="img" aria-label="Pinned" />}
                              </button>
                              <div className="tiny muted">
                                {[d.developer || 'No developer', d.neighborhood, d.buildings.length ? `${d.buildings.length} ${d.buildings.length === 1 ? 'building' : 'buildings'}` : ''].filter(Boolean).join(' · ')}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td data-label="Owner" className="adm-col small">{owners[d.agentId] || '—'}</td>
                        <td data-label="Units" className="adm-num">{fmtNumber(d.units)}</td>
                        <td data-label="State" className="adm-pills">
                          {d.active ? <span className="pill pill--on">Live</span> : <span className="pill pill--off">Hidden</span>}
                          {d.featured && <span className="pill pill--ink">Featured</span>}
                        </td>
                        <td className="td--act">
                          <RowActions actions={[
                            { label: 'Edit project', icon: 'pencil', onClick: () => setManaging(d) },
                            star(it),
                            { label: pins.isPinned(d.id) ? 'Unpin' : 'Pin to the top', icon: 'pushpin', on: pins.isPinned(d.id), onClick: () => pins.toggle(d.id) },
                            { label: 'Open project page', icon: 'eye', href: it.href, newTab: true, menu: true },
                          ]} />
                        </td>
                      </tr>
                      {/* доми ЖК — підрядками під ним, зі своєю зіркою */}
                      {d.buildings.map((b) => {
                        const bi = itemOf('building', b.id);
                        return (
                          <tr key={b.id} className="adm-subrow">
                            <td data-label="Building">{objCell(bi, true, [stageLabel(b.stage), b.completion].filter(Boolean).join(' · '))}</td>
                            <td className="adm-col" />
                            <td />
                            <td data-label="State" className="adm-pills">{b.featured && <span className="pill pill--ink">Featured</span>}</td>
                            <td className="td--act"><RowActions actions={[star(bi)]} /></td>
                          </tr>
                        );
                      })}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
            {pgDevs.pager}
          </>
        )}
        {/* той самий редактор ЖК, що й у кабінеті клієнта, — з плашкою «від імені клієнта» */}
        {managing && (
          <DevelopmentManager key={managing.id} initial={managing} section="overview" isAdmin
            notice={<OnBehalfNote owner={owners[managing.agentId]} />}
            companyHref={managing.developer ? `/admin?tab=companies&q=${encodeURIComponent(managing.developer)}` : undefined}
            onClose={() => { setManaging(null); load(); }} onDeleted={() => { setManaging(null); load(); }}
            onUnitsAdded={() => {}} />
        )}
      </div>
    );
  }

  // Featured: три впорядковані групи + пошук, щоб додати нове
  const term = q.trim().toLowerCase();
  const candidates = term.length < 2 ? [] : items
    .filter((it) => !it.featured && (kind === 'all' || it.kind === kind))
    .filter((it) => it.name.toLowerCase().includes(term) || it.meta.toLowerCase().includes(term))
    .slice(0, 12);

  return (
    <>
      <div className="panel">
        <div className="fgroup__head"><h3>Add to the home page</h3></div>
        <div className="adm-bar">
          <div className="dash-filters__search adm-search">
            <Icon name="search" size={16} />
            <input className="input" type="search" value={q} placeholder="Find a project, building or listing…"
              onChange={(e) => setQ(e.target.value)} />
          </div>
          <Select className="input" value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
            <option value="all">Everything</option>
            <option value="development">Projects</option>
            <option value="building">Buildings</option>
            <option value="listing">Listings</option>
          </Select>
        </div>
        {term.length >= 2 && (candidates.length === 0
          ? <p className="muted small">Nothing to add matches this search.</p>
          : (
            <table className="table adm-table">
              <thead><tr><th>Found</th><th>Type</th><th /></tr></thead>
              <tbody>
                {candidates.map((it) => (
                  <tr key={`${it.kind}:${it.id}`}>
                    <td data-label="Found">{objCell(it)}</td>
                    <td data-label="Type" className="adm-pills"><span className="pill pill--off">{KIND_LABEL[it.kind]}</span></td>
                    <td className="td--act"><RowActions actions={[star(it)]} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          ))}
      </div>

      {GROUPS.map((g) => {
        const group = items.filter((it) => it.kind === g.kind && it.featured).sort(byRank);
        return (
          <div key={g.kind} className="panel">
            <div className="fgroup__head">
              <h3>{g.title} on the home page</h3>
              <span className="muted small">{group.length}</span>
            </div>
            {group.length === 0 ? <p className="muted small">{g.empty} Use the search above or the star on any row.</p> : (
              <table className="table adm-table">
                <thead><tr><th className="adm-rank">#</th><th>{KIND_LABEL[g.kind]}</th><th /></tr></thead>
                <tbody>
                  {group.map((it, i) => (
                    <tr key={it.id}>
                      <td data-label="#" className="adm-rank adm-num">{i + 1}</td>
                      <td data-label={KIND_LABEL[g.kind]}>
                        {objCell(it)}
                      </td>
                      {/* три кнопки — вище, нижче, зірка: це межа для рядка */}
                      <td className="td--act">
                        <div className="row-acts">
                          <button type="button" className="btn btn--sm btn--ghost btn--icon" title="Move up" aria-label="Move up"
                            disabled={i === 0} onClick={() => move(group, i, -1)}><Icon name="arrowUp" size={16} /></button>
                          <button type="button" className="btn btn--sm btn--ghost btn--icon" title="Move down" aria-label="Move down"
                            disabled={i === group.length - 1} onClick={() => move(group, i, 1)}><Icon name="arrowDown" size={16} /></button>
                          <StarButton on label={it.name} onClick={() => toggle(it)} />
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        );
      })}
    </>
  );
}
