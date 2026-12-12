'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import AdminModal from './AdminModal';
import Avatar from './Avatar';
import ConfirmAction, { type Ask } from './ConfirmAction';
import EmptyState from './EmptyState';
import Icon from './Icon';
import RowActions, { type RowAction } from './RowActions';
import { SkInline, SkRows } from './Skeleton';
import { toast } from './Toaster';
import { usePaged } from './usePaged';
import { fmtDate } from '@/lib/format';
import { uploadPhotos } from '@/lib/uploadPhotos';
import {
  KIND_NAMES, STATUS_NAMES, STATUS_PILL,
  type AccountInvite, type InviteKind, type InviteStatus,
} from '@/lib/accountInvitesShared';
import Select from './Select';

type Plan = { id: string; audience: string; name: string; active: boolean };
type Pick = { id: string; name: string; slug?: string };
type Data = { ready: boolean; error?: string; items: AccountInvite[]; plans: Plan[]; agencies: Pick[]; developers: Pick[] };

type Filter = 'all' | 'waiting' | 'activated' | 'closed';
const FILTERS: { v: Filter; label: string; is: (s: InviteStatus) => boolean }[] = [
  { v: 'all', label: 'All', is: () => true },
  { v: 'waiting', label: 'Waiting', is: (s) => s === 'draft' || s === 'sent' || s === 'opened' },
  { v: 'activated', label: 'Activated', is: (s) => s === 'accepted' },
  { v: 'closed', label: 'Expired or revoked', is: (s) => s === 'expired' || s === 'revoked' },
];

const KIND_ICON: Record<InviteKind, string> = { agent: 'user', agency: 'briefcase', developer: 'crane' };
const initials = (s: string) => s.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
const isOpen = (s: InviteStatus) => s === 'draft' || s === 'sent' || s === 'opened';
const titleOf = (i: AccountInvite) => i.agency?.name || i.developer?.name || i.profile.name || i.email;
const claimUrl = (token: string) => `${window.location.origin}/claim/${token}`;
const yearAhead = () => new Date(Date.now() + 365 * 864e5).toISOString().slice(0, 10);

/**
 * Акаунти «під ключ»: адмін заводить ріелтора, агенцію чи забудовника (або бере наявну компанію),
 * а людина активує все одноразовим посиланням із листа. Міграція 0081.
 */
export default function AccountsAdmin({ creating, onCreating }: { creating: boolean; onCreating: (v: boolean) => void }) {
  const [data, setData] = useState<Data | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [q, setQ] = useState('');
  const [editing, setEditing] = useState<AccountInvite | null>(null);
  const [ask, setAsk] = useState<Ask | null>(null);

  const load = useCallback(async () => {
    const d = await fetch('/api/admin/accounts').then((r) => r.json()).catch(() => null);
    setData(d ?? { ready: false, items: [], plans: [], agencies: [], developers: [] });
  }, []);
  useEffect(() => { load(); }, [load]);

  async function post(body: Record<string, unknown>) {
    const res = await fetch('/api/admin/accounts', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) { toast(d.error ?? 'Not allowed'); return null; }
    return d;
  }

  async function copy(token: string) {
    try { await navigator.clipboard.writeText(claimUrl(token)); toast('Link copied: send it in WhatsApp or anywhere'); }
    catch { toast(claimUrl(token)); }
  }

  const items = useMemo(() => data?.items ?? [], [data]);
  const planName = useMemo(() => new Map((data?.plans ?? []).map((p) => [p.id, p.name])), [data]);
  const shown = useMemo(() => {
    const f = FILTERS.find((x) => x.v === filter)!;
    const n = q.trim().toLowerCase();
    return items.filter((i) => f.is(i.status)
      && (!n || [titleOf(i), i.email, i.profile.name, i.profile.phone].some((h) => h.toLowerCase().includes(n))));
  }, [items, filter, q]);
  const pg = usePaged(shown, `${filter}|${q}`);

  function actions(i: AccountInvite): RowAction[] {
    const page = i.developer ? `/developers/${i.developer.slug}` : i.agency ? `/agency/${i.agency.id}`
      : i.acceptedBy ? `/agents/${i.acceptedBy}` : '';
    const list: RowAction[] = [];
    if (isOpen(i.status) || i.status === 'expired' || i.status === 'revoked') {
      list.push({
        label: i.sendCount ? 'Send again' : 'Send the email', icon: 'refresh',
        onClick: async () => {
          if (await post({ action: 'send', id: i.id, name: titleOf(i) })) { toast(`Sent to ${i.email}. The old link no longer works.`); load(); }
        },
      });
    }
    if (isOpen(i.status) && i.sendCount > 0) list.push({ label: 'Copy the link', icon: 'copy', onClick: () => copy(i.token) });
    if (i.status !== 'accepted') list.push({ label: 'Edit', icon: 'pencil', onClick: () => setEditing(i) });
    if (page) list.push({ label: 'Open the public page', icon: 'eye', href: page, newTab: true, menu: i.status !== 'accepted' });
    if (isOpen(i.status)) {
      list.push({
        label: 'Revoke the link', icon: 'close', danger: true,
        onClick: () => setAsk({
          title: `Revoke the invitation for ${i.email}?`,
          text: 'The link stops working right away. The company stays on the site under your account; you can send a new invitation later.',
          confirmLabel: 'Revoke', danger: true,
          onConfirm: async (reason) => {
            if (await post({ action: 'revoke', id: i.id, name: titleOf(i), reason })) { toast('Invitation revoked'); load(); }
          },
        }),
      });
    }
    return list;
  }

  const count = (f: (typeof FILTERS)[number]) => items.filter((i) => f.is(i.status)).length;

  return (
    <>
      <div className="panel">
        <p className="muted small" style={{ marginBottom: 12 }}>
          Set up a realtor, agency or developer for a client, then email them a one-time link. They create a password or
          continue with Google using that email, and the company, its listings and projects move to their account.
          Until then the company stays under your account: switch to the agency team or pick the developer in your
          dashboard to add listings and projects first.
        </p>
        {data && !data.ready && <p className="adm-warn small">{data.error ?? 'Accounts are not set up on this database yet (migration 0081).'}</p>}

        <div className="crm-tabs adm-tabs" role="tablist">
          {FILTERS.map((f) => {
            const n = count(f);
            return (
              <button key={f.v} type="button" role="tab" aria-selected={filter === f.v}
                className={`crm-tab ${filter === f.v ? 'is-on' : ''} ${n === 0 ? 'is-zero' : ''}`} onClick={() => setFilter(f.v)}>
                {f.label} <span className="crm-tab__n">{data ? n : <SkInline width={16} />}</span>
              </button>
            );
          })}
        </div>
        <div className="adm-bar">
          <div className="dash-filters__search adm-search">
            <Icon name="search" size={16} />
            <input className="input" type="search" value={q} placeholder="Find by company, name or email" onChange={(e) => setQ(e.target.value)} />
          </div>
        </div>

        {!data ? <SkRows n={4} title={false} /> : shown.length === 0 ? (
          <EmptyState icon={<Icon name="user" size={32} />}
            title={items.length ? 'Nothing matches' : 'No accounts set up yet'}
            text={items.length ? 'Try another tab or search.' : 'Create the first account for a client: they get an email to activate it.'}>
            {items.length ? (
              <button type="button" className="btn" onClick={() => { setFilter('all'); setQ(''); }}>Clear filters</button>
            ) : null}
          </EmptyState>
        ) : (
          <table className="table adm-table">
            <thead><tr><th>Account</th><th className="adm-col">Plan</th><th>Status</th><th className="adm-col">Sent</th><th /></tr></thead>
            <tbody>
              {pg.rows.map((i) => {
                const company = i.agency?.name || i.developer?.name || '';
                return (
                  <tr key={i.id}>
                    <td data-label="Account">
                      <div className="adm-obj">
                        {i.developer?.logo ? (
                          <img className="adm-logo adm-logo--img" src={i.developer.logo} alt="" />
                        ) : company ? (
                          <span className="adm-logo" style={{ background: i.agency?.brand || 'var(--dark)' }} aria-hidden>{initials(company)}</span>
                        ) : (
                          <Avatar src={i.profile.avatar} name={i.profile.name || i.email} className="ava--44" />
                        )}
                        <div style={{ minWidth: 0 }}>
                          <button type="button" className="linkbtn adm-obj__name tbl-title" title={titleOf(i)}
                            onClick={() => (i.status === 'accepted' ? undefined : setEditing(i))}>
                            {titleOf(i)}
                          </button>
                          <div className="tiny muted with-ico">
                            <Icon name={KIND_ICON[i.kind]} size={16} /> {KIND_NAMES[i.kind]}
                            {company && i.profile.name ? ` · ${i.profile.name}` : ''} · {i.email}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td data-label="Plan" className="adm-col small">
                      {i.planId ? <>{planName.get(i.planId) ?? i.planId}<div className="tiny muted">until {fmtDate(i.planUntil!)}</div></> : <span className="muted">Free</span>}
                    </td>
                    <td data-label="Status">
                      <span className={`pill ${STATUS_PILL[i.status]}`}>{STATUS_NAMES[i.status]}</span>
                      <div className="tiny muted">
                        {i.status === 'accepted' ? `${i.acceptedName || 'Account'} · ${fmtDate(i.acceptedAt!)}`
                          : i.status === 'opened' ? `Opened ${fmtDate(i.openedAt!)}`
                            : isOpen(i.status) && i.sendCount ? `Link works until ${fmtDate(i.expiresAt)}` : i.lang === 'es' ? 'Spanish email' : 'English email'}
                      </div>
                    </td>
                    <td data-label="Sent" className="adm-col small adm-num">
                      {i.sentAt ? fmtDate(i.sentAt) : '—'}
                      {i.sendCount > 1 && <div className="tiny muted">{i.sendCount} emails</div>}
                    </td>
                    <td className="td--act"><RowActions actions={actions(i)} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
        {pg.pager}
      </div>

      {(creating || editing) && data && (
        <AccountForm invite={editing} data={data}
          onClose={() => { setEditing(null); onCreating(false); }}
          onSaved={(msg) => { setEditing(null); onCreating(false); toast(msg); load(); }}
          post={post} />
      )}
      <ConfirmAction ask={ask} onClose={() => setAsk(null)} />
    </>
  );
}

type FormState = {
  kind: InviteKind; source: 'new' | 'existing'; existingId: string;
  company: { name: string; phone: string; email: string; website: string; about: string; brand: string; logo: string };
  profile: { name: string; email: string; phone: string; whatsapp: string; avatar: string; languages: string; experience: string; about: string };
  lang: 'en' | 'es'; planId: string; planUntil: string; note: string; send: boolean;
};

/** Модалка «новий акаунт» і правка запрошення до активації. */
function AccountForm({ invite, data, onClose, onSaved, post }: {
  invite: AccountInvite | null;
  data: Data;
  onClose: () => void;
  onSaved: (message: string) => void;
  post: (body: Record<string, unknown>) => Promise<Record<string, unknown> | null>;
}) {
  const [f, setF] = useState<FormState>(() => ({
    kind: invite?.kind ?? 'agency', source: 'new', existingId: '',
    company: { name: '', phone: '', email: '', website: '', about: '', brand: '#ff4800', logo: '' },
    profile: {
      name: invite?.profile.name ?? '', email: invite?.email ?? '', phone: invite?.profile.phone ?? '',
      whatsapp: invite?.profile.whatsapp ?? '', avatar: invite?.profile.avatar ?? '',
      languages: invite?.profile.languages.join(', ') ?? 'Spanish, English',
      experience: invite?.profile.experience ? String(invite.profile.experience) : '', about: invite?.profile.about ?? '',
    },
    lang: invite?.lang ?? 'es', planId: invite?.planId ?? '', planUntil: invite?.planUntil?.slice(0, 10) ?? yearAhead(),
    note: invite?.note ?? '', send: true,
  }));
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState<'' | 'avatar' | 'logo'>('');
  const avatarInput = useRef<HTMLInputElement>(null);
  const logoInput = useRef<HTMLInputElement>(null);

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setF((s) => ({ ...s, [k]: v }));
  const co = (k: keyof FormState['company'], v: string) => setF((s) => ({ ...s, company: { ...s.company, [k]: v } }));
  const pr = (k: keyof FormState['profile'], v: string) => setF((s) => ({ ...s, profile: { ...s.profile, [k]: v } }));

  const audience = f.kind === 'developer' ? 'developer' : 'agency';
  const plans = data.plans.filter((p) => p.audience === audience);
  const picks = f.kind === 'agency' ? data.agencies : data.developers;
  const emailMoved = !!invite && f.profile.email.trim().toLowerCase() !== invite.email.toLowerCase();

  async function upload(file: File, what: 'avatar' | 'logo') {
    setUploading(what);
    const r = await uploadPhotos([file]);
    setUploading('');
    if ('error' in r) return toast(r.error);
    if (what === 'avatar') pr('avatar', r.urls[0]); else co('logo', r.urls[0]);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const profile = {
      name: f.profile.name, phone: f.profile.phone, whatsapp: f.profile.whatsapp, avatar: f.profile.avatar,
      about: f.profile.about, experience: f.profile.experience,
      languages: f.profile.languages.split(',').map((x) => x.trim()).filter(Boolean),
    };
    const common = { email: f.profile.email.trim(), lang: f.lang, profile, planId: f.planId, planUntil: f.planId ? f.planUntil : '', note: f.note };
    const d = invite
      ? await post({ action: 'update', id: invite.id, name: titleOf(invite), ...common })
      : await post({
        action: 'create', kind: f.kind, send: f.send, ...common,
        ...(f.kind === 'agency' && f.source === 'existing' && { agencyId: f.existingId }),
        ...(f.kind === 'developer' && f.source === 'existing' && { developerId: f.existingId }),
        ...(f.kind !== 'agent' && f.source === 'new' && { company: f.company }),
      });
    setSaving(false);
    if (!d) return;
    const resent = (d.invite as { resent?: boolean } | undefined)?.resent;
    onSaved(invite
      ? (resent ? `Saved. A new link went to ${common.email}; the old one no longer works.` : 'Invitation saved')
      : f.send ? `Account created. The email is on its way to ${common.email}.` : 'Account created. Send the email from the list when ready.');
  }

  const canSave = !!f.profile.email.trim() && (invite || f.kind === 'agent'
    || (f.source === 'new' ? !!f.company.name.trim() : !!f.existingId));

  return (
    <AdminModal wide title={invite ? `Edit the invitation for ${titleOf(invite)}` : 'Create an account'} onClose={onClose}
      sub={invite ? `${KIND_NAMES[invite.kind]} · ${STATUS_NAMES[invite.status]}. Changes apply when they activate.`
        : 'The client gets an email to activate it. Nothing is shared with them before that.'}>
      <form className="form-grid" onSubmit={submit}>
        {!invite && (
          <>
            <div className="field full"><label>Account type</label>
              <div className="crm-tabs" role="tablist">
                {(['agency', 'developer', 'agent'] as InviteKind[]).map((k) => (
                  <button key={k} type="button" role="tab" aria-selected={f.kind === k} className={`crm-tab ${f.kind === k ? 'is-on' : ''}`}
                    onClick={() => setF((s) => ({ ...s, kind: k, existingId: '', planId: '' }))}>
                    {k === 'agent' ? 'Realtor without a company' : KIND_NAMES[k]}
                  </button>
                ))}
              </div>
            </div>

            {f.kind !== 'agent' && (
              <>
                <h4 className="full acc-form__h">Company</h4>
                <div className="field full">
                  <div className="crm-tabs" role="tablist">
                    <button type="button" role="tab" aria-selected={f.source === 'new'} className={`crm-tab ${f.source === 'new' ? 'is-on' : ''}`}
                      onClick={() => set('source', 'new')}>New company</button>
                    <button type="button" role="tab" aria-selected={f.source === 'existing'} className={`crm-tab ${f.source === 'existing' ? 'is-on' : ''}`}
                      onClick={() => set('source', 'existing')}>Already on Hogarli</button>
                  </div>
                </div>
                {f.source === 'existing' ? (
                  <div className="field full"><label>{f.kind === 'agency' ? 'Agency' : 'Developer'}</label>
                    <Select className="input" value={f.existingId} required onChange={(e) => set('existingId', e.target.value)}>
                      <option value="">Pick one…</option>
                      {picks.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                    </Select>
                    <span className="tiny muted">It moves to the client with its listings and projects. An earlier open invitation for it stops working.</span>
                  </div>
                ) : (
                  <>
                    <div className="field full"><label>Company name</label>
                      <input className="input" required maxLength={120} value={f.company.name} onChange={(e) => co('name', e.target.value)} /></div>
                    {f.kind === 'developer' ? (
                      <div className="field full"><label>Logo</label>
                        <div className="acc-form__pic">
                          {f.company.logo
                            ? <img className="adm-logo adm-logo--img" src={f.company.logo} alt="" />
                            : <span className="adm-logo" style={{ background: 'var(--dark)' }} aria-hidden>{initials(f.company.name || 'D')}</span>}
                          <button type="button" className="btn btn--sm btn--ghost" disabled={!!uploading} onClick={() => logoInput.current?.click()}>
                            <Icon name="camera" size={16} /> {uploading === 'logo' ? 'Uploading…' : f.company.logo ? 'Change logo' : 'Add a logo'}
                          </button>
                          <input ref={logoInput} type="file" accept="image/jpeg,image/png,image/webp,image/avif" hidden
                            onChange={(e) => { const x = e.target.files?.[0]; if (x) upload(x, 'logo'); e.target.value = ''; }} />
                        </div>
                      </div>
                    ) : (
                      <div className="field"><label>Brand colour</label>
                        <input className="input" type="color" value={f.company.brand} onChange={(e) => co('brand', e.target.value)} /></div>
                    )}
                    <div className="field"><label>Company phone</label>
                      <input className="input" maxLength={40} value={f.company.phone} placeholder="+504 9999 0000" onChange={(e) => co('phone', e.target.value)} /></div>
                    <div className="field"><label>Company email</label>
                      <input className="input" type="email" maxLength={120} value={f.company.email} onChange={(e) => co('email', e.target.value)} /></div>
                    {f.kind === 'developer' && (
                      <div className="field"><label>Website</label>
                        <input className="input" maxLength={300} value={f.company.website} placeholder="example.com" onChange={(e) => co('website', e.target.value)} /></div>
                    )}
                    <div className="field full"><label>About the company</label>
                      <textarea className="input" maxLength={2000} value={f.company.about} onChange={(e) => co('about', e.target.value)} /></div>
                  </>
                )}
              </>
            )}
          </>
        )}

        <h4 className="full acc-form__h">{f.kind === 'agent' ? 'Realtor' : 'Owner of the account'}</h4>
        <div className="field full"><label>Photo</label>
          <div className="acc-form__pic">
            <Avatar src={f.profile.avatar} name={f.profile.name || f.profile.email || '?'} className="ava--44" />
            <button type="button" className="btn btn--sm btn--ghost" disabled={!!uploading} onClick={() => avatarInput.current?.click()}>
              <Icon name="camera" size={16} /> {uploading === 'avatar' ? 'Uploading…' : f.profile.avatar ? 'Change photo' : 'Add a photo'}
            </button>
            <input ref={avatarInput} type="file" accept="image/jpeg,image/png,image/webp,image/avif" hidden
              onChange={(e) => { const x = e.target.files?.[0]; if (x) upload(x, 'avatar'); e.target.value = ''; }} />
          </div>
        </div>
        <div className="field"><label>Full name</label>
          <input className="input" maxLength={120} value={f.profile.name} onChange={(e) => pr('name', e.target.value)} /></div>
        <div className="field"><label>Email for the invitation</label>
          <input className="input" type="email" required maxLength={200} value={f.profile.email} onChange={(e) => pr('email', e.target.value)} />
          {emailMoved && <span className="tiny muted">Saving sends a new link to this address; the old link stops working.</span>}
        </div>
        <div className="field"><label>Phone</label>
          <input className="input" maxLength={40} value={f.profile.phone} placeholder="+504 9999 0000" onChange={(e) => pr('phone', e.target.value)} /></div>
        <div className="field"><label>WhatsApp</label>
          <input className="input" maxLength={40} value={f.profile.whatsapp} placeholder="+504 9999 0000" onChange={(e) => pr('whatsapp', e.target.value)} /></div>
        <div className="field"><label>Languages (comma separated)</label>
          <input className="input" value={f.profile.languages} onChange={(e) => pr('languages', e.target.value)} /></div>
        <div className="field"><label>Years in real estate</label>
          <input className="input" type="number" min={0} max={80} value={f.profile.experience} onChange={(e) => pr('experience', e.target.value)} /></div>
        <div className="field full"><label>About</label>
          <textarea className="input" maxLength={2000} value={f.profile.about} onChange={(e) => pr('about', e.target.value)} /></div>

        <h4 className="full acc-form__h">Plan and email</h4>
        <div className="field"><label>Plan</label>
          <Select className="input" value={f.planId} onChange={(e) => set('planId', e.target.value)}>
            <option value="">Free (no plan)</option>
            {plans.map((p) => <option key={p.id} value={p.id}>{p.name}{p.active ? '' : ' (by hand only)'}</option>)}
          </Select>
          <span className="tiny muted">Given for free until the date, like Billing → manual plan. Starts when they activate.</span>
        </div>
        <div className="field"><label>Plan until</label>
          <input className="input" type="date" value={f.planUntil} disabled={!f.planId} min={new Date().toISOString().slice(0, 10)}
            onChange={(e) => set('planUntil', e.target.value)} /></div>
        <div className="field"><label>Email language</label>
          <div className="crm-tabs" role="tablist">
            {(['es', 'en'] as const).map((l) => (
              <button key={l} type="button" role="tab" aria-selected={f.lang === l} className={`crm-tab ${f.lang === l ? 'is-on' : ''}`}
                onClick={() => set('lang', l)}>{l === 'es' ? 'Spanish' : 'English'}</button>
            ))}
          </div>
        </div>
        <div className="field"><label>Note for the team</label>
          <input className="input" maxLength={500} value={f.note} placeholder="e.g. paid by transfer for 6 months" onChange={(e) => set('note', e.target.value)} /></div>
        {!invite && (
          <div className="switch-row full">
            <span><span className="switch-row__label">Send the email now</span><span className="tiny muted" style={{ display: 'block' }}>
              Turn off to fill in listings or projects first and send later from the list.</span></span>
            <button type="button" role="switch" aria-checked={f.send} aria-label="Send the email now"
              className={`switch ${f.send ? 'is-on' : ''}`} onClick={() => set('send', !f.send)} />
          </div>
        )}

        <div className="full adm-modal__foot">
          <button type="button" className="link-under" onClick={onClose}>Cancel</button>
          <button className="btn btn--primary" disabled={saving || !!uploading || !canSave}>
            {saving ? 'Saving…' : invite ? 'Save changes' : f.send ? 'Create and send' : 'Create account'}
          </button>
        </div>
      </form>
    </AdminModal>
  );
}
