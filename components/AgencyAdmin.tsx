'use client';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import AdminModal from './AdminModal';
import Avatar from './Avatar';
import EmptyState from './EmptyState';
import Icon from './Icon';
import ListingForm from './ListingForm';
import Photo from './Photo';
import PhotoUploader from './PhotoUploader';
import RowActions from './RowActions';
import { BrandPicker } from './AgencyPanel';
import { ask } from './Confirm';
import { Sk, SkRows } from './Skeleton';
import { toast } from './Toaster';
import { usePaged } from './usePaged';
import { DEAL_LABELS, fmtDate, fmtNumber, fmtPrice } from '@/lib/format';
import { AGENCY_ROLES, roleLabel, type AgencyRole } from '@/lib/teamRoles';
import { limitOf, STATUS_LABEL, UNLIMITED_LISTINGS, unlimitedListings, type LimitKey, type Plan } from '@/lib/billingShared';
import type { AdminAgency } from '@/lib/adminAgency';
import type { AgencyOffice, Listing } from '@/lib/types';
import Select from './Select';
import PhoneInput from './PhoneInput';
import GooglePreview from './GooglePreview';
import { agencySnippet } from '@/lib/snippet';

type Tab = 'profile' | 'team' | 'listings' | 'plan';
const EMPTY_OFFICE: AgencyOffice = { name: '', city: '', address: '', phone: '', email: '', website: '' };

/**
 * Адмінка → Agencies → «Edit agency»: усе про агенцію в одному вікні.
 * Профіль (лого, обкладинка, контакти, офіси, колір, перевірка), команда з ролями й передачею власника,
 * оголошення агенції і тариф. Кожна вкладка зберігається окремо; список агенцій лишається під вікном.
 */
export default function AgencyAdmin({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: () => void }) {
  const [d, setD] = useState<AdminAgency | null>(null);
  const [failed, setFailed] = useState('');
  const [tab, setTab] = useState<Tab>('profile');

  const load = useCallback(async () => {
    const r = await fetch(`/api/admin/agencies/${id}`);
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return setFailed(j.error ?? 'Could not load the agency');
    setD(j);
  }, [id]);
  useEffect(() => { load(); }, [load]);

  const reload = () => { load(); onChanged(); };
  const a = d?.agency;

  return (
    <AdminModal wide title="Edit agency" sub={a ? <>{a.name} · joined {fmtDate(a.createdAt)}</> : undefined} onClose={onClose}>
      {failed ? (
        <EmptyState icon={<Icon name="briefcase" size={28} />} title="Couldn’t open the agency" text={failed} />
      ) : !d || !a ? (
        <><Sk className="acc__kpi--sk" style={{ height: 72, borderRadius: 16 }} /><SkRows n={5} /></>
      ) : (
        <div className="acc">
          <div className="acc__head">
            {a.logo
              ? <img className="agadm__logo" src={a.logo} alt="" />
              : <span className="adm-logo agadm__logo" style={{ background: a.brand }} aria-hidden>{initials(a.name)}</span>}
            <div className="acc__who">
              <b className="acc__name">{a.name}{a.verified && <Icon name="verified" size={20} className="ico adm-verified" aria-hidden={false} role="img" aria-label="Verified" />}</b>
              <span className="small muted">{[a.email, a.phone].filter(Boolean).join(' · ') || 'No contacts yet'}</span>
              <div className="adm-pills">
                <span className={`pill ${a.verified ? 'pill--on' : 'pill--warn'}`}>{a.verified ? 'Verified' : 'Unverified'}</span>
                {d.billing && <span className="pill pill--off">{d.billing.override.unlimited ? 'No limits' : d.billing.plan.name}</span>}
                <Link href={`/agency/${a.id}`} target="_blank" className="link-under small">Open page</Link>
              </div>
            </div>
          </div>

          <div className="crm-tabs" role="tablist">
            {([
              ['profile', 'Profile', null], ['team', 'Team', d.members.length],
              ['listings', 'Listings', d.listings.length], ['plan', 'Plan', null],
            ] as [Tab, string, number | null][]).map(([v, label, n]) => (
              <button key={v} type="button" role="tab" aria-selected={tab === v} className={`crm-tab ${tab === v ? 'is-on' : ''}`} onClick={() => setTab(v)}>
                {label}{n != null && <span className="crm-tab__n">{fmtNumber(n)}</span>}
              </button>
            ))}
          </div>

          {tab === 'profile' && <ProfileTab data={d} onSaved={reload} onClose={onClose} />}
          {tab === 'team' && <TeamTab data={d} onChanged={reload} />}
          {tab === 'listings' && <ListingsTab data={d} onChanged={reload} />}
          {tab === 'plan' && <PlanTab data={d} onChanged={reload} />}
        </div>
      )}
    </AdminModal>
  );
}

const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();

async function call(url: string, method: string, body: unknown, ok: string) {
  const r = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  toast(r.ok ? ok : j.error ?? 'Something went wrong');
  return r.ok;
}

/* ---------- Profile ---------- */

function ProfileTab({ data, onSaved, onClose }: { data: AdminAgency; onSaved: () => void; onClose: () => void }) {
  const a = data.agency;
  const [f, setF] = useState({
    name: a.name, email: a.email, phone: a.phone, whatsapp: a.whatsapp ?? '', website: a.website ?? '',
    address: a.address ?? '', about: a.about, brand: a.brand, verified: a.verified,
    logo: a.logo ? [a.logo] : [] as string[], cover: a.cover ? [a.cover] : [] as string[],
    offices: (a.offices ?? []) as AgencyOffice[],
  });
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  const setOffice = (i: number, k: keyof AgencyOffice, v: string) =>
    setF({ ...f, offices: f.offices.map((o, j) => (j === i ? { ...o, [k]: v } : o)) });

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const body = {
      name: f.name, email: f.email, phone: f.phone, about: f.about, brand: f.brand, verified: f.verified,
      ...(data.profileReady ? {
        whatsapp: f.whatsapp, website: f.website, address: f.address,
        logo: f.logo[0] ?? '', cover: f.cover[0] ?? '', offices: f.offices,
      } : {}),
    };
    if (await call(`/api/admin/agencies/${a.id}`, 'PATCH', body, 'Agency saved')) onSaved();
    setBusy(false);
  }

  return (
    <form className="dsecs" onSubmit={save}>
      <section className="dsec">
        <div className="dsec__head"><div><h4>Basics</h4><p className="small muted">Shown on the agency page and on every listing of the agency.</p></div></div>
        <div className="form-grid">
          <div className="field full"><label>Agency name</label><input className="input" required maxLength={120} value={f.name} onChange={set('name')} /></div>
          <div className="field full"><label>About</label><textarea className="input" maxLength={4000} value={f.about} onChange={set('about')} placeholder="Which areas they cover and what they are known for" /></div>
          <div className="field full"><label>Brand colour</label><BrandPicker value={f.brand} onChange={(brand) => setF({ ...f, brand })} /></div>
          <div className="field full"><label>How it looks on Google</label>
            <GooglePreview build={(l) => agencySnippet({ id: a.id, name: f.name, about: f.about }, l)}
              hint="Write at least 70 characters in About to use their own words in Google instead of the standard line." /></div>
          <div className="switch-row full">
            <span className="switch-row__label">Verified<span className="small muted"> — the orange badge next to the agency name</span></span>
            <button type="button" role="switch" aria-checked={f.verified} aria-label="Verified"
              className={`switch${f.verified ? ' is-on' : ''}`} onClick={() => setF({ ...f, verified: !f.verified })} />
          </div>
        </div>
      </section>

      {data.profileReady && (
        <section className="dsec">
          <div className="dsec__head"><div><h4>Logo and cover</h4><p className="small muted">Square logo; a wide photo of the office or team for the cover.</p></div></div>
          <div className="form-grid">
            <div className="field"><label>Logo</label><PhotoUploader value={f.logo} onChange={(v) => setF({ ...f, logo: v.slice(-1) })} max={1} /></div>
            <div className="field"><label>Cover</label><PhotoUploader value={f.cover} onChange={(v) => setF({ ...f, cover: v.slice(-1) })} max={1} /></div>
          </div>
        </section>
      )}

      <section className="dsec">
        <div className="dsec__head"><div><h4>Contacts</h4><p className="small muted">The main office. Buyers see these on the agency page.</p></div></div>
        <div className="form-grid">
          <div className="field"><label>Email</label><input className="input" type="email" maxLength={160} value={f.email} onChange={set('email')} /></div>
          <div className="field"><label>Phone</label><PhoneInput value={f.phone} onChange={(v) => setF({ ...f, phone: v })} /></div>
          {data.profileReady && <>
            <div className="field"><label>WhatsApp</label><PhoneInput value={f.whatsapp} onChange={(v) => setF({ ...f, whatsapp: v })} /></div>
            <div className="field"><label>Website</label><input className="input" maxLength={300} value={f.website} onChange={set('website')} placeholder="agency.com" /></div>
            <div className="field full"><label>Address</label><input className="input" maxLength={300} value={f.address} onChange={set('address')} placeholder="Street, town, island" /></div>
          </>}
        </div>
      </section>

      {data.profileReady && (
        <section className="dsec">
          <div className="dsec__head">
            <div><h4>Offices</h4><p className="small muted">{f.offices.length ? `${f.offices.length} ${f.offices.length === 1 ? 'office' : 'offices'} — empty rows are dropped on save.` : 'Branches with their own address and phone.'}</p></div>
            <button type="button" className="btn btn--sm" disabled={f.offices.length >= 60} onClick={() => setF({ ...f, offices: [...f.offices, { ...EMPTY_OFFICE }] })}>
              <Icon name="plus" size={16} /> Add office
            </button>
          </div>
          {f.offices.length > 0 && (
            <div className="agadm__offices">
              {f.offices.map((o, i) => (
                <div key={i} className="agadm__office">
                  <div className="agadm__office-head">
                    <b>{o.name || `Office ${i + 1}`}</b>
                    <button type="button" className="btn btn--sm btn--ghost btn--icon" title="Remove office" aria-label="Remove office"
                      onClick={async () => {
                        if (o.name || o.address ? await ask(`Remove “${o.name || o.address}”?`, { ok: 'Remove', danger: true }) : true) {
                          setF((s) => ({ ...s, offices: s.offices.filter((_, j) => j !== i) }));
                        }
                      }}><Icon name="trash" size={16} /></button>
                  </div>
                  <div className="form-grid">
                    <div className="field"><label>Name</label><input className="input" maxLength={120} value={o.name} onChange={(e) => setOffice(i, 'name', e.target.value)} placeholder="Roatán office" /></div>
                    <div className="field"><label>City</label><input className="input" maxLength={80} value={o.city} onChange={(e) => setOffice(i, 'city', e.target.value)} /></div>
                    <div className="field full"><label>Address</label><input className="input" maxLength={300} value={o.address} onChange={(e) => setOffice(i, 'address', e.target.value)} /></div>
                    <div className="field"><label>Phone</label><PhoneInput value={o.phone} onChange={(v) => setOffice(i, 'phone', v)} /></div>
                    <div className="field"><label>Email</label><input className="input" type="email" maxLength={160} value={o.email} onChange={(e) => setOffice(i, 'email', e.target.value)} /></div>
                    <div className="field full"><label>Website</label><input className="input" maxLength={300} value={o.website} onChange={(e) => setOffice(i, 'website', e.target.value)} /></div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      <div className="adm-modal__foot">
        <button type="button" className="link-under" onClick={onClose}>Cancel</button>
        <button className="btn btn--primary" disabled={busy}>{busy ? 'Saving…' : 'Save agency'}</button>
      </div>
    </form>
  );
}

/* ---------- Team ---------- */

function TeamTab({ data, onChanged }: { data: AdminAgency; onChanged: () => void }) {
  const a = data.agency;
  const [adding, setAdding] = useState(false);
  const [add, setAdd] = useState<{ email: string; role: AgencyRole }>({ email: '', role: 'agent' });
  const pg = usePaged(data.members, a.id);
  const owners = data.members.filter((m) => m.teamRole === 'owner').length;
  const url = `/api/admin/agencies/${a.id}`;

  async function setRole(m: AdminAgency['members'][number], role: AgencyRole) {
    if (role === m.teamRole) return;
    if (m.teamRole === 'owner' && owners <= 1) return toast('Make someone else the owner first — the agency always needs one');
    const msg = role === 'owner'
      ? `Make ${m.name} an owner of ${a.name}? Owners control everything, including the team and closing the agency.`
      : m.teamRole === 'owner' ? `Take owner rights from ${m.name}? They stay in the team as ${roleLabel(role).toLowerCase()}.` : null;
    if (msg && !await ask(msg, { ok: role === 'owner' ? 'Make owner' : 'Change role' })) return;
    if (await call(url, 'POST', { action: 'role', memberId: m.id, role, name: m.name, agencyName: a.name }, `${m.name} is now ${roleLabel(role).toLowerCase()}`)) onChanged();
  }

  async function remove(m: AdminAgency['members'][number]) {
    if (!await ask(`Remove ${m.name} from ${a.name}? The account stays; their ${m.listings} listings here go back to their own name.`, { ok: 'Remove', danger: true })) return;
    if (await call(url, 'POST', { action: 'remove', memberId: m.id, name: m.name, agencyName: a.name }, `${m.name} removed`)) onChanged();
  }

  return (
    <section className="dsec">
      <div className="dsec__head">
        <div>
          <h4>Who works here</h4>
          <p className="small muted">To hand the agency to someone else, make them Owner, then change the old owner’s role.</p>
        </div>
        <button type="button" className="btn btn--sm" onClick={() => setAdding(true)}><Icon name="plus" size={16} /> Add person</button>
      </div>

      {data.members.length === 0 ? (
        <EmptyState icon={<Icon name="users" size={28} />} title="Nobody in the team" text="Add a realtor by their account email." />
      ) : (
        <div className="agadm__card">
          <table className="table">
            <thead><tr><th>Person</th><th>Listings</th><th>Role</th><th /></tr></thead>
            <tbody>
              {pg.rows.map((m) => (
                <tr key={m.id}>
                  <td data-label="Person">
                    <div className="adm-obj">
                      <Avatar src={m.avatar} name={m.name} className="ava--44" />
                      <div>
                        <Link href={`/agents/${m.id}`} target="_blank" className="adm-obj__name">
                          {m.name}{m.verified && <Icon name="verified" size={16} className="ico ico--verified" />}
                        </Link>
                        <div className="tiny muted">{m.email} · joined {fmtDate(m.joinedAt)}{!m.active && ' · suspended'}</div>
                      </div>
                    </div>
                  </td>
                  <td data-label="Listings" className="adm-num">{fmtNumber(m.listings)}</td>
                  <td data-label="Role">
                    <Select className="input input--sm role-select" value={m.teamRole} aria-label={`Role of ${m.name}`}
                      onChange={(e) => setRole(m, e.target.value as AgencyRole)}>
                      {AGENCY_ROLES.map((r) => <option key={r.role} value={r.role} title={r.hint}>{r.label}</option>)}
                    </Select>
                  </td>
                  <td className="td--act">
                    <RowActions actions={[
                      { label: 'Open public profile', icon: 'eye', href: `/agents/${m.id}`, newTab: true },
                      { label: 'Remove from the team…', icon: 'trash', danger: true, onClick: () => remove(m) },
                    ]} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {pg.pager}
        </div>
      )}

      {adding && (
        <AdminModal title="Add to the team" sub={a.name} onClose={() => setAdding(false)}>
          <form className="form-grid" onSubmit={async (e) => {
            e.preventDefault();
            if (await call(url, 'POST', { action: 'add', email: add.email, role: add.role, agencyName: a.name }, 'Added to the team')) {
              setAdding(false); setAdd({ email: '', role: 'agent' }); onChanged();
            }
          }}>
            <div className="field full"><label>Account email</label>
              <input className="input" type="email" required value={add.email} onChange={(e) => setAdd({ ...add, email: e.target.value })} placeholder="realtor@…" /></div>
            <div className="field full"><label>Role</label>
              <Select className="input" value={add.role} onChange={(e) => setAdd({ ...add, role: e.target.value as AgencyRole })}>
                {AGENCY_ROLES.map((r) => <option key={r.role} value={r.role}>{r.label} — {r.hint}</option>)}
              </Select></div>
            <p className="full small muted">The person needs a realtor account. No account yet? Send an invitation from Accounts.</p>
            <div className="full adm-modal__foot">
              <button type="button" className="link-under" onClick={() => setAdding(false)}>Cancel</button>
              <button className="btn btn--primary">Add</button>
            </div>
          </form>
        </AdminModal>
      )}
    </section>
  );
}

/* ---------- Listings ---------- */

function ListingsTab({ data, onChanged }: { data: AdminAgency; onChanged: () => void }) {
  const [q, setQ] = useState('');
  const [state, setState] = useState<'all' | 'live' | 'hidden'>('all');
  const [editing, setEditing] = useState<Listing | null>(null);
  const names = useMemo(() => new Map(data.members.map((m) => [m.id, m.name])), [data.members]);
  const list = data.listings.filter((l) => (state === 'all' || (state === 'live') === l.active)
    && (!q || [l.title, l.neighborhood, names.get(l.agentId)].some((s) => s?.toLowerCase().includes(q.toLowerCase()))));
  const pg = usePaged(list, `${q}|${state}`);
  const live = data.listings.filter((l) => l.active).length;

  async function toggle(l: Listing) {
    if (!await ask(l.active ? `Take “${l.title}” down? Buyers stop seeing it; you can put it back later.` : `Put “${l.title}” back up?`,
      { ok: l.active ? 'Take down' : 'Put back up', danger: l.active })) return;
    if (await call('/api/admin', 'POST', { kind: 'listing', id: l.id, active: !l.active, targetName: l.title, reason: 'From the agency editor' },
      l.active ? 'Listing taken down' : 'Listing restored')) onChanged();
  }

  return (
    <section className="dsec">
      <div className="crm-tabs" role="tablist">
        {([['all', 'All', data.listings.length], ['live', 'Live', live], ['hidden', 'Hidden', data.listings.length - live]] as const).map(([v, label, n]) => (
          <button key={v} type="button" role="tab" aria-selected={state === v} className={`crm-tab ${state === v ? 'is-on' : ''}`} onClick={() => setState(v)}>
            {label}<span className="crm-tab__n">{fmtNumber(n)}</span>
          </button>
        ))}
      </div>
      <label className="dash-filters__search">
        <Icon name="search" size={18} />
        <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by title, area or realtor…" />
      </label>

      {list.length === 0 ? (
        <EmptyState icon={<Icon name="home" size={28} />} title={data.listings.length ? 'Nothing matches' : 'No listings yet'}
          text={data.listings.length ? 'Try another search or tab.' : 'Listings the team publishes appear here.'} />
      ) : (
        <div className="agadm__card">
          <table className="table">
            <thead><tr><th>Property</th><th>Price</th><th>State</th><th /></tr></thead>
            <tbody>
              {pg.rows.map((l) => (
                <tr key={l.id}>
                  <td data-label="Property">
                    <div className="adm-obj">
                      <Photo className="thumb" src={l.photos[0]} label="" />
                      <div>
                        <button type="button" className="adm-obj__name tbl-title" title={l.title} onClick={() => setEditing(l)}>{l.title}</button>
                        <div className="tiny muted">{DEAL_LABELS[l.deal]} · {l.neighborhood} · {names.get(l.agentId) ?? 'Former member'}</div>
                      </div>
                    </div>
                  </td>
                  <td data-label="Price" className="adm-num">{fmtPrice(l.price, l.deal)}</td>
                  <td data-label="State"><span className={`pill ${l.active ? 'pill--on' : 'pill--off'}`}>{l.active ? 'Live' : 'Hidden'}</span></td>
                  <td className="td--act">
                    <RowActions actions={[
                      { label: 'Edit', icon: 'pencil', onClick: () => setEditing(l) },
                      { label: 'Open listing page', icon: 'eye', href: `/listings/${l.id}`, newTab: true },
                      { label: l.active ? 'Take down…' : 'Put back up…', icon: l.active ? 'close' : 'check', danger: l.active, menu: true, onClick: () => toggle(l) },
                    ]} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {pg.pager}
        </div>
      )}

      {editing && (
        <AdminModal wide title="Edit listing" sub={editing.title} onClose={() => setEditing(null)}>
          <ListingForm listing={editing} asAdmin onSaved={() => { setEditing(null); onChanged(); }}
            onUpdated={onChanged} onCancel={() => setEditing(null)} />
        </AdminModal>
      )}
    </section>
  );
}

/* ---------- Plan ---------- */

function PlanTab({ data, onChanged }: { data: AdminAgency; onChanged: () => void }) {
  const a = data.agency;
  const b = data.billing;
  const [plans, setPlans] = useState<Plan[]>([]);
  const [granting, setGranting] = useState(false);
  const [g, setG] = useState({ planId: '', until: '', note: '' });

  useEffect(() => {
    fetch('/api/admin/billing').then((r) => r.json()).then((j) => setPlans((j.plans ?? []).filter((p: Plan) => p.audience === 'agency'))).catch(() => {});
  }, []);

  if (!b) {
    return <EmptyState icon={<Icon name="card" size={28} />} title="Plans aren’t turned on" text="Run the billing migrations to see this agency’s plan." />;
  }

  const sub = b.subscription;
  const meters: { k: LimitKey; label: string; ico: string }[] = [
    { k: 'listings', label: 'Listings', ico: 'home' }, { k: 'developments', label: 'Projects', ico: 'building' }, { k: 'seats', label: 'Team', ico: 'users' },
  ];
  const post = (body: unknown, ok: string) => call('/api/admin/billing', 'POST', body, ok);

  /** Лише публікація без ліміту; проєкти й команда — за тарифом, докуплені місця лишаються. */
  async function togglePublishing() {
    const o = b!.override;
    const on = !unlimitedListings(o);
    if (!await ask(on ? `Give ${a.name} unlimited publishing? Projects and team members stay on the plan.` : `Put ${a.name}’s listings back on the plan limit? Published listings stay; new ones over the limit wait.`, { ok: on ? 'Unlimited publishing' : 'Back to the limit' })) return;
    const ok = on || o.developments || o.seats
      ? await post({ action: 'override', kind: 'agency', id: a.id, unlimited: false, listings: on ? UNLIMITED_LISTINGS : 0,
        developments: o.developments, seats: o.seats, note: 'From the agency editor' }, on ? 'Unlimited publishing on' : 'Listing limit is back')
      : await post({ action: 'clearOverride', kind: 'agency', id: a.id }, 'Listing limit is back');
    if (ok) onChanged();
  }

  async function toggleUnlimited() {
    const on = !b!.override.unlimited;
    if (!await ask(on ? `Remove all plan limits for ${a.name}?` : `Put ${a.name} back on its plan limits? Published items stay; new ones over the limit wait.`, { ok: on ? 'No limits' : 'Back to limits' })) return;
    const ok = on
      ? await post({ action: 'override', kind: 'agency', id: a.id, unlimited: true, listings: 0, developments: 0, seats: 0, note: 'From the agency editor' }, 'No limits for this agency')
      : await post({ action: 'clearOverride', kind: 'agency', id: a.id }, 'Limits are back');
    if (ok) onChanged();
  }

  return (
    <div className="dsecs">
      <section className="dsec">
        <div className="dsec__head">
          <div>
            <h4>{b.plan.name}</h4>
            <p className="small muted">
              {sub
                ? <>{sub.manual ? 'Granted by an admin' : STATUS_LABEL[sub.status]}{sub.periodEnd && ` · until ${fmtDate(sub.periodEnd)}`}{sub.note && ` · “${sub.note}”`}</>
                : 'Free plan — no subscription'}
            </p>
          </div>
          <button type="button" className="btn btn--sm" onClick={() => setGranting(true)}><Icon name="plus" size={16} /> Grant a plan</button>
          {sub?.manual && (
            <button type="button" className="btn btn--sm btn--danger" onClick={async () => {
              if (await ask(`End the granted ${b.plan.name} plan for ${a.name} now?`, { ok: 'End plan', danger: true })
                && await post({ action: 'revoke', id: sub.id }, 'Plan ended')) onChanged();
            }}>End granted plan</button>
          )}
        </div>
        <div className="acc__kpis agadm__kpis">
          {meters.map((m) => {
            const max = limitOf(b, m.k);
            return (
              <div key={m.k} className="acc__kpi">
                <span className="acc__kpi-l">{m.label}<Icon name={m.ico} size={20} /></span>
                <b>{fmtNumber(b.usage[m.k])}<span className="unit"> / {max == null ? '∞' : fmtNumber(max)}</span></b>
              </div>
            );
          })}
        </div>
        <div className="switch-row">
          <span className="switch-row__label">Unlimited publishing<span className="small muted"> — any number of published listings, no paid plan needed; projects and team stay on the plan</span></span>
          <button type="button" role="switch" aria-checked={unlimitedListings(b.override)} aria-label="Unlimited publishing"
            disabled={b.override.unlimited} title={b.override.unlimited ? 'Already included in No limits' : undefined}
            className={`switch${unlimitedListings(b.override) ? ' is-on' : ''}`} onClick={togglePublishing} />
        </div>
        <div className="switch-row">
          <span className="switch-row__label">No limits<span className="small muted"> — any number of listings, projects and team members, whatever the plan</span></span>
          <button type="button" role="switch" aria-checked={b.override.unlimited} aria-label="No limits"
            className={`switch${b.override.unlimited ? ' is-on' : ''}`} onClick={toggleUnlimited} />
        </div>
        <p className="small muted">Extra slots, prices and every subscription live in <Link className="link-under" href="/admin?tab=billing">Billing</Link>.</p>
      </section>

      {granting && (
        <AdminModal title="Grant a plan" sub={`${a.name} — works until the date, no card needed.`} onClose={() => setGranting(false)}>
          <form className="form-grid" onSubmit={async (e) => {
            e.preventDefault();
            if (await post({ action: 'grant', kind: 'agency', id: a.id, planId: g.planId, until: `${g.until}T23:59:59Z`, note: g.note }, 'Plan granted')) {
              setGranting(false); setG({ planId: '', until: '', note: '' }); onChanged();
            }
          }}>
            <div className="field full"><label>Plan</label>
              <Select className="input" required value={g.planId} onChange={(e) => setG({ ...g, planId: e.target.value })}>
                <option value="">Pick a plan…</option>
                {plans.filter((p) => p.id !== 'free').map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </Select></div>
            <div className="field"><label>Until</label>
              <input className="input" type="date" required value={g.until} onChange={(e) => setG({ ...g, until: e.target.value })} /></div>
            <div className="field"><label>Note</label>
              <input className="input" maxLength={300} value={g.note} onChange={(e) => setG({ ...g, note: e.target.value })} placeholder="Partner, paid by transfer…" /></div>
            <div className="full adm-modal__foot">
              <button type="button" className="link-under" onClick={() => setGranting(false)}>Cancel</button>
              <button className="btn btn--primary">Grant</button>
            </div>
          </form>
        </AdminModal>
      )}
    </div>
  );
}
