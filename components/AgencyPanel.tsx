'use client';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Icon from './Icon';
import AdminModal from './AdminModal';
import { FormGooglePreview, field } from './GooglePreview';
import { agencySnippet, agentSnippet } from '@/lib/snippet';
import RowActions from './RowActions';
import { toast } from './Toaster';
import type { Agency, Agent } from '@/lib/types';
import Avatar from './Avatar';
import { InviteEmailForm, PendingInvites, useInvites } from './TeamInvites';
import { TeamLogo } from './TeamSwitcher';
import { AGENCY_ROLES, agencyRoleOf, roleLabel, type AgencyRole } from '@/lib/teamRoles';
import { useT } from './LangProvider';
import { SkPanel } from './Skeleton';
import { usePaged } from './usePaged';
import { ask } from './Confirm';
import Select from './Select';
import { goCabinetTab } from '@/lib/cabinetBus';
import PhoneInput from './PhoneInput';

type Member = Agent & { listings?: number };
type Team = { agency: Agency; isOwner: boolean; active: boolean };

const SWATCHES = ['#16305c', '#ff5a00', '#a4145a', '#1b2450', '#0f766e', '#2b2b30', '#7c3aed', '#b45309'];

/**
 * Налаштування агенції в кабінеті, дві сторінки:
 * view 'agency' — профіль агенції, перевірка (children) і «вийти / закрити»;
 * view 'people' — люди, ролі й запрошення (лист або код — в одній модалці «Invite»).
 * Інші агенції людини — у перемикачі над меню, окремого блоку «Your teams» немає.
 */
export default function AgencyPanel({ meId, view, adding, onAdding, onChanged, children }: {
  meId: string;
  view: 'agency' | 'people';
  adding: 'create' | 'join' | null;
  onAdding: (v: 'create' | 'join' | null) => void;
  onChanged: () => void;
  children?: React.ReactNode;
}) {
  const t = useT();
  const router = useRouter();
  const [teams, setTeams] = useState<Team[]>([]);
  // модалка «Agency profile»
  const [open, setOpen] = useState(false);
  const [agency, setAgency] = useState<Agency | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [inviteCode, setInviteCode] = useState<string | null>(null);
  const [myRole, setMyRole] = useState<AgencyRole>('agent');
  const [brand, setBrand] = useState('#16305c');
  const [editing, setEditing] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const [d, x] = await Promise.all([
      fetch('/api/agency/members').then((r) => r.json()),
      fetch('/api/agency/teams').then((r) => r.json()),
    ]);
    setTeams(x.teams ?? []);
    setAgency(d.agency ?? null);
    setMembers(d.members ?? []);
    setInviteCode(d.inviteCode ?? null);
    setMyRole(d.myRole ?? 'agent');
    if (d.agency) setBrand(d.agency.brand);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  // після зміни команди оновлюємо й серверні частини (бокове меню, сесію)
  const changed = () => { onAdding(null); setOpen(false); load(); onChanged(); router.refresh(); };

  const me = members.find((m) => m.id === meId);
  const isOwner = Boolean(me?.isOwner && agency);
  // команду ведуть власник і менеджер (0055); менеджер не чіпає власників
  const canTeam = Boolean(agency) && (isOwner || myRole === 'manager');
  const canEdit = (m: Member) => isOwner || (canTeam && !m.isOwner);

  async function saveAgency(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const res = await fetch('/api/agency', {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: fd.get('name'), phone: fd.get('phone'), email: fd.get('email'),
        about: fd.get('about'), brand, whatsapp: fd.get('whatsapp'), website: fd.get('website'),
      }),
    });
    const d = await res.json();
    toast(res.ok ? t('Agency profile saved') : d.error ?? t('Could not save'));
    load(); onChanged();
  }

  async function openAgency(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const res = await fetch('/api/agency', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: fd.get('name'), phone: fd.get('phone'), email: fd.get('email'),
        about: fd.get('about'), brand,
      }),
    });
    const d = await res.json();
    if (!res.ok) return toast(d.error ?? t('Could not open the agency'));
    toast(teams.length
      ? t('{name} is live — new listings you add now go under it', { name: d.agency.name })
      : t('{name} is live — your listings now publish under it', { name: d.agency.name }));
    changed();
  }

  async function join(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const code = new FormData(e.currentTarget).get('inviteCode');
    const res = await fetch('/api/agency/members', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ inviteCode: code }),
    });
    const d = await res.json();
    if (!res.ok) return toast(d.error ?? t('Could not join'));
    toast(t('You joined {name}', { name: d.agency.name }));
    changed();
  }

  async function saveMember(id: string, e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const res = await fetch(`/api/agency/members/${id}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: fd.get('name'), phone: fd.get('phone'), whatsapp: fd.get('whatsapp'),
        experience: fd.get('experience'), about: fd.get('about'),
        active: fd.get('active') === 'on',
      }),
    });
    const d = await res.json();
    toast(res.ok ? t('Person updated') : d.error ?? t('Not allowed'));
    if (res.ok) setEditing(null);
    load(); onChanged();
  }

  async function setRole(m: Member, role: AgencyRole) {
    const res = await fetch(`/api/agency/members/${m.id}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role }),
    });
    const d = await res.json().catch(() => ({}));
    toast(res.ok ? t('{name} is now {role}', { name: m.name, role: t(roleLabel(role)).toLowerCase() }) : d.error ?? t('Not allowed'));
    load(); onChanged();
  }

  async function remove(m: Member) {
    if (!await ask(t('Remove {name} from {agency}? The account stays, listings become independent.', { name: m.name, agency: agency?.name ?? '' }), { ok: 'Remove', danger: true })) return;
    const res = await fetch(`/api/agency/members/${m.id}`, { method: 'DELETE' });
    toast(res.ok ? t('{name} removed', { name: m.name }) : (await res.json()).error ?? t('Not allowed'));
    load(); onChanged();
  }

  async function rotate() {
    if (!await ask(t('Issue a new invite code? The current one stops working.'), { ok: t('Regenerate') })) return;
    const res = await fetch('/api/agency/invite', { method: 'POST' });
    const d = await res.json();
    if (res.ok) { setInviteCode(d.inviteCode); toast(t('New invite code issued — the old one stopped working')); }
    else toast(d.error ?? t('Not allowed'));
  }

  async function leave() {
    const next = teams.find((t) => !t.active);
    if (!await ask(next
      ? t('Leave {agency}? Your listings there go back to your own name and the dashboard switches to {next}.', { agency: agency?.name ?? '', next: next.agency.name })
      : t('Leave {agency}? You keep your account and go back to listing independently.', { agency: agency?.name ?? '' }))) return;
    const res = await fetch('/api/agency/leave', { method: 'POST' });
    const d = await res.json();
    if (!res.ok) return toast(d.error);
    const rest = teams.length > 1;
    toast(t(d.closed
      ? (rest ? 'Agency closed' : 'Agency closed — you are independent again')
      : 'You left the agency'));
    changed();
  }

  const pgMembers = usePaged(members);
  const invites = useInvites(canTeam);
  const [inviting, setInviting] = useState<'email' | 'code' | null>(null);
  if (loading) return <SkPanel />;

  const createForm = (
    <form className="form-grid" onSubmit={openAgency}>
      <div className="field full"><label>{t('Agency name')}</label>
        <input className="input" name="name" required placeholder={t('Palm Ridge Realty')} /></div>
      <div className="field"><label>{t('Phone')}</label><PhoneInput name="phone" /></div>
      <div className="field"><label>{t('Email')}</label><input className="input" name="email" type="email" placeholder="office@…" /></div>
      <div className="field full"><label>{t('About')}</label>
        <textarea className="input" name="about" placeholder={t('Which areas you cover and what you are known for')} /></div>
      <div className="field full"><label>{t('Brand colour')}</label><BrandPicker value={brand} onChange={setBrand} /></div>
      <div className="full"><button className="btn btn--primary btn--lg">{t('Create agency')}</button></div>
    </form>
  );
  const joinForm = (
    <form onSubmit={join} style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
      <input className="input" name="inviteCode" placeholder={t('ABCD-2345')} style={{ maxWidth: 220 }} required />
      <button className="btn btn--primary">{t('Join agency')}</button>
    </form>
  );
  // «нова агенція» і «вступити за кодом» відкриваються з перемикача агенції в меню
  const addModals = (
    <>
      {adding === 'create' && (
        <AdminModal title={t('New agency')} onClose={() => onAdding(null)}>{createForm}</AdminModal>
      )}
      {adding === 'join' && (
        <AdminModal title={t('Join with a code')} onClose={() => onAdding(null)}>
          <p className="muted small" style={{ margin: '0 0 12px' }}>{t('Enter the invite code you got from the agency.')}</p>
          {joinForm}
        </AdminModal>
      )}
    </>
  );

  /* ---------- незалежний ріелтор ---------- */
  if (!agency) {
    return (
      <>
        {addModals}
        <div className="panel">
          <h3>{t('Open your own agency')}</h3>
          <p className="muted small" style={{ margin: '8px 0 16px' }}>
            {t('You become the owner: your listings move under the agency brand, you get an invite code for other realtors, and you can edit everyone in the team. You can run several agencies from this one account and close any of them at any time.')}
          </p>
          {createForm}
        </div>
        <div className="panel" style={{ marginTop: 20 }}>
          <h3>{t('Or join an existing one')}</h3>
          <p className="muted small" style={{ margin: '8px 0 14px' }}>
            {t('Ask the agency for their invite code. Your listings then publish under their brand and their owner can help manage them.')}
          </p>
          {joinForm}
          <p className="tiny muted" style={{ marginTop: 14 }}>
            {t('Staying independent is fine too — listings simply go out under your own name.')}
          </p>
        </div>
      </>
    );
  }

  const myRoleLabel = t(roleLabel(isOwner ? 'owner' : myRole));
  const otherTeams = teams.length - 1;
  // що станеться при виході — як у RPC leave_agency
  const exit: 'close' | 'handover' | 'leave' = members.length <= 1 ? 'close'
    : isOwner && members.filter((m) => m.isOwner).length <= 1 ? 'handover' : 'leave';

  /* ---------- Налаштування → Агенція ---------- */
  if (view === 'agency') {
    return (
      <>
        {addModals}
        <div className="panel agency-sum">
          <TeamLogo agency={agency} />
          <div className="agency-sum__txt">
            <h3>{agency.name}</h3>
            <span className="small muted">
              {[myRoleLabel, t(members.length === 1 ? '{n} person' : '{n} people', { n: members.length }), agency.phone, agency.email].filter(Boolean).join(' · ')}
            </span>
          </div>
          <div className="agency-sum__acts">
            <Link className="btn btn--ghost" href={`/agency/${agency.id}`} target="_blank">
              <Icon name="eye" size={18} /> {t('View public page')}
            </Link>
            {canTeam && (
              <button type="button" className="btn btn--primary" onClick={() => { setBrand(agency.brand); setOpen(true); }}>
                <Icon name="pencil" size={18} /> {t('Edit profile')}
              </button>
            )}
          </div>
          {agency.about && <p className="muted small agency-sum__about">{agency.about}</p>}
        </div>

        {open && canTeam && (
          <AdminModal title={t('Agency profile')} onClose={() => setOpen(false)}>
            <form className="form-grid" onSubmit={async (e) => { await saveAgency(e); setOpen(false); }}>
              <div className="field full"><label>{t('Agency name')}</label>
                <input className="input" name="name" defaultValue={agency.name} required /></div>
              <div className="field"><label>{t('Phone')}</label><PhoneInput name="phone" defaultValue={agency.phone} /></div>
              <div className="field"><label>{t('Email')}</label><input className="input" name="email" defaultValue={agency.email} /></div>
              <div className="field"><label>{t('WhatsApp')}</label>
                <PhoneInput name="whatsapp" defaultValue={agency.whatsapp} placeholder={t('Same as phone')} /></div>
              <div className="field"><label>{t('Website')}</label>
                <input className="input" name="website" inputMode="url" maxLength={300} defaultValue={agency.website}
                  placeholder="https://…" /></div>
              <div className="field full"><label>{t('About')}</label>
                <textarea className="input" name="about" defaultValue={agency.about} /></div>
              <div className="field full"><label>{t('Brand colour — shown on the agency tile')}</label>
                <BrandPicker value={brand} onChange={setBrand} /></div>
              <div className="field full"><label>{t('How it looks on Google')}</label>
                <FormGooglePreview
                  build={(fd, l) => agencySnippet({ id: agency.id, name: field(fd, 'name', agency.name), about: field(fd, 'about', agency.about) }, l)}
                  hint={t('Write at least 70 characters in About to use your own words in Google instead of the standard line.')} /></div>
              <div className="full adm-modal__foot">
                <button type="button" className="link-under" onClick={() => setOpen(false)}>{t('Cancel')}</button>
                <button className="btn btn--primary">{t('Save agency')}</button>
              </div>
            </form>
          </AdminModal>
        )}

        {children}

        <section className="panel agency-leave" aria-labelledby="agency-leave-title">
          <div className="agency-leave__head">
            <span className="agency-leave__ico" aria-hidden><Icon name={exit === 'close' ? 'warning' : 'logout'} size={20} /></span>
            <div className="agency-leave__text">
              <h3 id="agency-leave-title">{t(exit === 'close' ? 'Close {name}' : 'Leave {name}', { name: agency.name })}</h3>
              <p className="small muted">{t(exit === 'close'
                ? 'You are the only person in the agency, so leaving closes it.'
                : exit === 'handover'
                  ? 'You are the only owner. Make someone else an owner on People first, then you can leave.'
                  : 'The agency stays as it is — only you leave it.')}</p>
            </div>
            {exit === 'handover'
              ? <button type="button" className="btn agency-leave__btn" onClick={() => goCabinetTab('people')}>{t('Go to People')}</button>
              : <button type="button" className="btn btn--danger agency-leave__btn" onClick={leave}>
                  {t(exit === 'close' ? 'Close agency…' : 'Leave agency…')}
                </button>}
          </div>
          <ul className="agency-leave__list">
            <li><Icon name="check" size={16} /> {t('You keep your account and your profile.')}</li>
            <li><Icon name="check" size={16} /> {t('Your listings in {name} go back to your own name.', { name: agency.name })}</li>
            {exit === 'close'
              ? <li><Icon name="info" size={16} /> {t('The agency and its public page are removed.')}</li>
              : <li><Icon name="info" size={16} /> {t('You lose access to the agency’s leads and settings.')}</li>}
            {otherTeams > 0 && <li><Icon name="info" size={16} /> {t('Your other agencies are not affected — switch to them above the menu.')}</li>}
          </ul>
        </section>
      </>
    );
  }

  /* ---------- Налаштування → Люди ---------- */
  return (
    <>
      {addModals}
      <div className="panel">
        <div className="fgroup__head">
          <h3>{t('People in {name}', { name: agency.name })}</h3>
          {canTeam && (
            <button type="button" className="btn btn--primary btn--sm" onClick={() => setInviting('email')}>
              <Icon name="plus" size={16} /> {t('Invite')}
            </button>
          )}
        </div>
        <table className="table">
          <thead><tr><th>{t('Person')}</th><th>{t('Listings')}</th><th>{t('Role')}</th><th></th></tr></thead>
          <tbody>
            {pgMembers.rows.map((m) => (
              <tr key={m.id}>
                <td data-label={t('Person')}>
                  <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                    <Avatar src={m.avatar} name={m.name} className="ava--34" />
                    <div>
                      <div style={{ fontWeight: 600 }}>
                        {m.name}{m.id === meId && <span className="muted"> · {t('you')}</span>}{' '}
                        {m.verified && <Icon name="verified" size={16} className="ico ico--verified" />}
                        {!m.active && <span className="pill pill--off" style={{ marginLeft: 6 }}>{t('Suspended')}</span>}
                      </div>
                      <div className="tiny muted">{m.email}</div>
                    </div>
                  </div>
                </td>
                <td data-label={t('Listings')}>{m.listings ?? 0}</td>
                <td data-label={t('Role')}>
                  {canEdit(m) && m.id !== meId ? (
                    <Select className="input input--sm role-select" value={agencyRoleOf(m)} aria-label={t('Role of {name}', { name: m.name })}
                      onChange={(e) => setRole(m, e.target.value as AgencyRole)}>
                      {AGENCY_ROLES.filter((r) => isOwner || r.role !== 'owner').map((r) => (
                        <option key={r.role} value={r.role} title={t(r.hint)}>{t(r.label)}</option>
                      ))}
                    </Select>
                  ) : (
                    <span className={`pill ${m.isOwner ? 'pill--ink' : 'pill--off'}`}>{t(roleLabel(agencyRoleOf(m)))}</span>
                  )}
                </td>
                <td className="td--act">
                  {canEdit(m) && (
                    <RowActions label={t('More actions')} actions={[
                      { label: t('Edit'), icon: 'pencil', onClick: () => setEditing(m.id) },
                      ...(isOwner && !m.isOwner ? [{ label: t('Remove from the agency'), icon: 'trash', danger: true, onClick: () => remove(m) }] : []),
                    ]} />
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {pgMembers.pager}
        {canTeam && (
          <details className="role-help">
            <summary className="small">{t('What each role can do')}</summary>
            <ul className="small muted">
              {AGENCY_ROLES.map((r) => <li key={r.role}><b>{t(r.label)}</b> — {t(r.hint)}</li>)}
            </ul>
          </details>
        )}
      </div>

      {canTeam && <PendingInvites items={invites.pending} onRevoke={invites.revoke} onCopy={invites.copy} />}

      {inviting && canTeam && (
        <AdminModal title={t('Invite to {name}', { name: agency.name })} onClose={() => setInviting(null)}>
          <div className="crm-tabs" role="tablist" style={{ marginBottom: 16 }}>
            <button type="button" role="tab" aria-selected={inviting === 'email'} className={`crm-tab ${inviting === 'email' ? 'is-on' : ''}`} onClick={() => setInviting('email')}>{t('By email')}</button>
            {inviteCode && <button type="button" role="tab" aria-selected={inviting === 'code'} className={`crm-tab ${inviting === 'code' ? 'is-on' : ''}`} onClick={() => setInviting('code')}>{t('Invite code')}</button>}
          </div>
          {inviting === 'email' ? (
            <InviteEmailForm agencyName={agency.name} canInviteOwner={isOwner} onSent={() => { invites.load(); setInviting(null); }} />
          ) : (
            <div className="invite">
              <div className="invite__txt">
                <code className="invite__code">{inviteCode}</code>
                <span className="small muted">{t('One code for everyone: a realtor enters it at signup or in their dashboard and joins {name} as an agent. Change their role here afterwards.', { name: agency.name })}</span>
              </div>
              <div className="invite__acts">
                <button type="button" className="btn btn--sm" onClick={() => {
                  navigator.clipboard?.writeText(inviteCode ?? ''); toast(t('Invite code copied'));
                }}><Icon name="copy" size={16} /> {t('Copy')}</button>
                <button type="button" className="btn btn--sm btn--ghost btn--icon" onClick={rotate}
                  title={t('Issue a new code')} aria-label={t('Issue a new code')}><Icon name="refresh" size={16} /></button>
              </div>
            </div>
          )}
        </AdminModal>
      )}

      {(() => {
        const m = members.find((x) => x.id === editing);
        if (!m || !canEdit(m)) return null;
        return (
          <AdminModal title={t('Edit {name}', { name: m.name })} onClose={() => setEditing(null)}>
            <form className="form-grid" onSubmit={(e) => saveMember(m.id, e)}>
              <div className="field"><label>{t('Name')}</label><input className="input" name="name" defaultValue={m.name} /></div>
              <div className="field"><label>{t('Years of experience')}</label>
                <input className="input" name="experience" type="number" inputMode="numeric" defaultValue={m.experience} /></div>
              <div className="field"><label>{t('Phone')}</label><PhoneInput name="phone" defaultValue={m.phone} /></div>
              <div className="field"><label>{t('WhatsApp')}</label><PhoneInput name="whatsapp" defaultValue={m.whatsapp} /></div>
              <div className="field full"><label>{t('About')}</label><textarea className="input" name="about" defaultValue={m.about} /></div>
              <div className="field full"><label>{t('How it looks on Google')}</label>
                <FormGooglePreview
                  build={(fd, l) => agentSnippet({ id: m.id, name: field(fd, 'name', m.name), agency: agency.name, about: field(fd, 'about', m.about) }, l)}
                  hint={t('Write at least 70 characters in About to use your own words in Google instead of the standard line.')} /></div>
              <div className="field full switch-inline">
                <label><input type="checkbox" name="active" defaultChecked={m.active} /> {t('Account active')}</label>
              </div>
              <div className="full adm-modal__foot">
                <button type="button" className="link-under" onClick={() => setEditing(null)}>{t('Cancel')}</button>
                <button className="btn btn--primary">{t('Save')}</button>
              </div>
            </form>
          </AdminModal>
        );
      })()}
    </>
  );
}

export function BrandPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const t = useT();
  return (
    <div className="brand-pick">
      {SWATCHES.map((c) => (
        <button key={c} type="button" className={`brand-dot ${value === c ? 'is-on' : ''}`}
          style={{ background: c }} onClick={() => onChange(c)} aria-label={c} />
      ))}
      <input type="color" value={value} onChange={(e) => onChange(e.target.value)} aria-label={t('Custom colour')} />
      <code>{value}</code>
    </div>
  );
}
