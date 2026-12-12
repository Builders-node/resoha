'use client';
import Link from 'next/link';
import { Fragment, useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Icon from './Icon';
import AdminModal from './AdminModal';
import RowActions from './RowActions';
import { toast } from './Toaster';
import type { Agency, Agent } from '@/lib/types';
import Avatar from './Avatar';
import TeamInvites from './TeamInvites';
import { AGENCY_ROLES, agencyRoleOf, roleLabel, type AgencyRole } from '@/lib/teamRoles';
import { useT } from './LangProvider';
import { SkPanel } from './Skeleton';
import { usePaged } from './usePaged';
import { ask } from './Confirm';
import Select from './Select';

type Member = Agent & { listings?: number };
type Team = { agency: Agency; isOwner: boolean; active: boolean };

const SWATCHES = ['#16305c', '#ff5a00', '#a4145a', '#1b2450', '#0f766e', '#2b2b30', '#7c3aed', '#b45309'];

export default function AgencyPanel({ meId, onChanged }: { meId: string; onChanged: () => void }) {
  const t = useT();
  const router = useRouter();
  const [teams, setTeams] = useState<Team[]>([]);
  const [adding, setAdding] = useState<'create' | 'join' | null>(null);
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
  const changed = () => { setAdding(null); setOpen(false); load(); onChanged(); router.refresh(); };

  async function switchTeam(x: Team) {
    const res = await fetch('/api/agency/teams', {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ agencyId: x.agency.id }),
    });
    const d = await res.json();
    if (!res.ok) return toast(d.error ?? t('Could not switch'));
    toast(t('Now working in {name}', { name: x.agency.name }));
    changed();
  }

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
        about: fd.get('about'), brand,
      }),
    });
    const d = await res.json();
    toast(res.ok ? 'Agency profile saved' : d.error ?? t('Could not save'));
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
    toast(res.ok ? 'Agent updated' : d.error ?? t('Not allowed'));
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

  if (loading) return <SkPanel />;

  const createForm = (
    <form className="form-grid" onSubmit={openAgency}>
      <div className="field full"><label>{t('Agency name')}</label>
        <input className="input" name="name" required placeholder={t('Palm Ridge Realty')} /></div>
      <div className="field"><label>{t('Phone')}</label><input className="input" name="phone" placeholder="+504 …" /></div>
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

  /* ---------- незалежний ріелтор ---------- */
  if (!agency) {
    return (
      <>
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

  /* ---------- у складі агенції ---------- */
  return (
    <>
      <div className="panel" style={{ marginBottom: 20 }}>
        <div className="fgroup__head">
          <h3>{t('Your teams')}</h3>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button className="btn btn--sm" onClick={() => setAdding('create')}>
              <Icon name="plus" size={16} /> {t('New team')}
            </button>
            <button className="btn btn--sm" onClick={() => setAdding('join')}>{t('Join with a code')}</button>
          </div>
        </div>
        <div className="team-list">
          {teams.map((x) => (
            <div key={x.agency.id} className={`team-row${x.active ? ' is-active' : ''}`}>
              <span className="team-row__dot" style={{ background: x.agency.brand }} />
              <span className="team-row__txt">
                <span className="team-row__name">{x.agency.name}</span>
                <span className="tiny muted">
                  {x.active ? t('Working here now') + ' · ' + t(members.length === 1 ? '{n} agent' : '{n} agents', { n: members.length }) : t(x.isOwner ? 'Owner' : 'Agent')}
                </span>
              </span>
              {x.active && <span className={`pill ${x.isOwner ? 'pill--ink' : 'pill--off'}`}>{t(x.isOwner ? 'Owner' : 'Agent')}</span>}
              <span className="team-row__acts">
                {x.active ? (<>
                  <Link className="btn btn--sm btn--ghost btn--icon" href={`/agency/${x.agency.id}`}
                    title={t('View public page')} aria-label={t('View public page')}><Icon name="eye" size={16} /></Link>
                  {canTeam && (
                    <button type="button" className="btn btn--sm" onClick={() => { setBrand(x.agency.brand); setOpen(true); }}>
                      <Icon name="pencil" size={16} /> {t('Edit')}
                    </button>
                  )}
                </>) : (
                  <button type="button" className="btn btn--sm" onClick={() => switchTeam(x)}>{t('Switch')}</button>
                )}
              </span>
            </div>
          ))}
        </div>
        <p className="tiny muted" style={{ marginTop: 10 }}>
          {t('The dashboard shows the team you are working in. New listings and developments go under it; the ones you already published stay with their team.')}
        </p>
        {!canTeam && agency.about && <p className="muted small" style={{ marginTop: 10 }}>{agency.about}</p>}
      </div>

      {adding === 'create' && (
        <AdminModal title={t('New team')} onClose={() => setAdding(null)}>{createForm}</AdminModal>
      )}
      {adding === 'join' && (
        <AdminModal title={t('Join with a code')} onClose={() => setAdding(null)}>
          <p className="muted small" style={{ margin: '0 0 12px' }}>{t('Enter the invite code you got from the agency.')}</p>
          {joinForm}
        </AdminModal>
      )}

      {open && canTeam && (
        <AdminModal title={t('Agency profile')} onClose={() => setOpen(false)}>
          <form className="form-grid" onSubmit={async (e) => { await saveAgency(e); setOpen(false); }}>
            <div className="field full"><label>{t('Agency name')}</label>
              <input className="input" name="name" defaultValue={agency.name} required /></div>
            <div className="field"><label>{t('Phone')}</label><input className="input" name="phone" defaultValue={agency.phone} /></div>
            <div className="field"><label>{t('Email')}</label><input className="input" name="email" defaultValue={agency.email} /></div>
            <div className="field full"><label>{t('About')}</label>
              <textarea className="input" name="about" defaultValue={agency.about} /></div>
            <div className="field full"><label>{t('Brand colour — shown on the agency tile')}</label>
              <BrandPicker value={brand} onChange={setBrand} /></div>
            <div className="full adm-modal__foot">
              <button type="button" className="btn btn--ghost" onClick={() => setOpen(false)}>{t('Cancel')}</button>
              <button className="btn btn--primary">{t('Save agency')}</button>
            </div>
          </form>
        </AdminModal>
      )}

      {canTeam && <TeamInvites agencyName={agency.name} canInviteOwner={isOwner} />}

      {canTeam && inviteCode && (
        <div className="panel" style={{ marginTop: 20 }}>
          <div className="invite">
            <div className="invite__txt">
              <span className="invite__k">{t('Invite code')}</span>
              <code className="invite__code">{inviteCode}</code>
              <span className="small muted">{t('A realtor enters this at signup or in their dashboard to join {name}.', { name: agency.name })}</span>
            </div>
            <div className="invite__acts">
              <button type="button" className="btn btn--sm" onClick={() => {
                navigator.clipboard?.writeText(inviteCode ?? ''); toast(t('Invite code copied'));
              }}><Icon name="copy" size={16} /> {t('Copy')}</button>
              <button type="button" className="btn btn--sm btn--ghost btn--icon" onClick={rotate}
                title={t('Regenerate')} aria-label={t('Regenerate')}><Icon name="refresh" size={16} /></button>
            </div>
          </div>
        </div>
      )}

      <div className="panel" style={{ marginTop: 20 }}>
        <h3 style={{ marginBottom: 12 }}>{t('Team')}</h3>
        <table className="table">
          <thead><tr><th>{t('Agent')}</th><th>{t('Listings')}</th><th>{t('Role')}</th><th></th></tr></thead>
          <tbody>
            {pgMembers.rows.map((m) => (
              <Fragment key={m.id}>
                <tr>
                  <td data-label={t('Agent')}>
                    <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                      <Avatar src={m.avatar} name={m.name} className="ava--34" />
                      <div>
                        <div style={{ fontWeight: 600 }}>
                          {m.name}{' '}
                          {m.verified && <Icon name="verified" size={14} className="ico ico--verified" />}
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
                        ...(isOwner && !m.isOwner ? [{ label: t('Remove from the team'), icon: 'trash', danger: true, onClick: () => remove(m) }] : []),
                      ]} />
                    )}
                  </td>
                </tr>

              </Fragment>
            ))}
          </tbody>
        </table>
        {pgMembers.pager}

        {(() => {
          const m = members.find((x) => x.id === editing);
          if (!m || !canEdit(m)) return null;
          return (
            <AdminModal title={t('Edit {name}', { name: m.name })} onClose={() => setEditing(null)}>
              <form className="form-grid" onSubmit={(e) => saveMember(m.id, e)}>
                <div className="field"><label>{t('Name')}</label><input className="input" name="name" defaultValue={m.name} /></div>
                <div className="field"><label>{t('Years of experience')}</label>
                  <input className="input" name="experience" type="number" defaultValue={m.experience} /></div>
                <div className="field"><label>{t('Phone')}</label><input className="input" name="phone" defaultValue={m.phone} /></div>
                <div className="field"><label>{t('WhatsApp')}</label><input className="input" name="whatsapp" defaultValue={m.whatsapp} /></div>
                <div className="field full"><label>{t('About')}</label><textarea className="input" name="about" defaultValue={m.about} /></div>
                <div className="field full switch-inline">
                  <label><input type="checkbox" name="active" defaultChecked={m.active} /> {t('Account active')}</label>
                </div>
                <div className="full adm-modal__foot">
                  <button type="button" className="btn btn--ghost" onClick={() => setEditing(null)}>{t('Cancel')}</button>
                  <button className="btn btn--primary">{t('Save agent')}</button>
                </div>
              </form>
            </AdminModal>
          );
        })()}

        <div style={{ marginTop: 20, display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <button className="btn btn--danger btn--sm" onClick={leave}>Leave {agency.name}</button>
          <span className="tiny muted">
            You keep your account and listings — the ones in {agency.name} simply go back to your own name.
            {isOwner && ' As the last owner, hand the role to someone first (or leave to close the agency).'}
          </span>
        </div>
      </div>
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
