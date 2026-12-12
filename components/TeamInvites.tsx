'use client';
import { useCallback, useEffect, useState } from 'react';
import Icon from './Icon';
import RowActions from './RowActions';
import { toast } from './Toaster';
import { fmtDate } from '@/lib/format';
import type { Invite } from '@/lib/team';
import { AGENCY_ROLES, roleLabel, type AgencyRole } from '@/lib/teamRoles';
import { useT } from './LangProvider';
import { usePaged } from './usePaged';
import { ask } from './Confirm';
import Select from './Select';

/** Запрошення листом (0055): список і дії. Прийняті сюди не потрапляють — людина вже в таблиці команди. */
export function useInvites(enabled: boolean) {
  const t = useT();
  const [items, setItems] = useState<Invite[]>([]);
  const load = useCallback(() => {
    if (!enabled) return;
    fetch('/api/agency/invites').then((r) => r.json()).catch(() => ({}))
      .then((d) => setItems(d.items ?? []));
  }, [enabled]);
  useEffect(() => { load(); }, [load]);

  async function revoke(i: Invite) {
    if (!await ask(t('Withdraw the invitation for {email}? The link in the email stops working.', { email: i.email }), { ok: 'Withdraw', danger: true })) return;
    const res = await fetch(`/api/agency/invites/${i.id}`, { method: 'DELETE' });
    const d = await res.json().catch(() => ({}));
    toast(res.ok ? t('Invitation withdrawn') : d.error ?? t('Not allowed'));
    load();
  }
  function copy(i: Invite) {
    navigator.clipboard?.writeText(`${window.location.origin}/invite/${i.token}`);
    toast(t('Invitation link copied'));
  }
  return { pending: items.filter((i) => i.status === 'pending'), load, revoke, copy };
}

/** Форма «запросити листом»: email + роль з поясненням, що ця роль бачить. */
export function InviteEmailForm({ agencyName, canInviteOwner, onSent }: { agencyName: string; canInviteOwner: boolean; onSent: () => void }) {
  const t = useT();
  const [role, setRole] = useState<AgencyRole>('agent');
  const [sending, setSending] = useState(false);

  async function invite(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const email = String(new FormData(form).get('email') ?? '');
    setSending(true);
    const res = await fetch('/api/agency/invites', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, role }),
    });
    const d = await res.json().catch(() => ({}));
    setSending(false);
    if (!res.ok) return toast(d.error ?? t('Could not send the invitation'));
    toast(t('Invitation sent to {email}', { email }));
    form.reset();
    onSent();
  }

  const roles = AGENCY_ROLES.filter((r) => canInviteOwner || r.role !== 'owner');
  return (
    <form className="form-grid" onSubmit={invite}>
      <p className="muted small full" style={{ margin: 0 }}>
        {t('We email a personal link to join {name}. It works once, for 14 days.', { name: agencyName })}
      </p>
      <div className="field full"><label htmlFor="inv-email">{t('Email')}</label>
        <input className="input" id="inv-email" name="email" type="email" required maxLength={200} placeholder="colleague@agency.com" /></div>
      <div className="field full"><label>{t('Role')}</label>
        <Select className="input" value={role} onChange={(e) => setRole(e.target.value as AgencyRole)} aria-label={t('Role')}>
          {roles.map((r) => <option key={r.role} value={r.role}>{t(r.label)}</option>)}
        </Select>
        <span className="small muted">{t(AGENCY_ROLES.find((r) => r.role === role)?.hint ?? '')}.</span>
      </div>
      <div className="full adm-modal__foot">
        <button className="btn btn--primary" disabled={sending}>
          <Icon name="inbox" size={18} /> {t(sending ? 'Sending…' : 'Send invitation')}
        </button>
      </div>
    </form>
  );
}

/** Ще не прийняті запрошення — під таблицею команди. */
export function PendingInvites({ items, onRevoke, onCopy }: {
  items: Invite[]; onRevoke: (i: Invite) => void; onCopy: (i: Invite) => void;
}) {
  const t = useT();
  const pg = usePaged(items);
  if (!items.length) return null;
  return (
    <div className="panel" style={{ marginTop: 16 }}>
      <h3 style={{ marginBottom: 12 }}>{t('Waiting to join')}</h3>
      <table className="table">
        <thead><tr><th>{t('Email')}</th><th>{t('Role')}</th><th>{t('Sent')}</th><th></th></tr></thead>
        <tbody>
          {pg.rows.map((i) => (
            <tr key={i.id}>
              <td data-label={t('Email')}>{i.email}</td>
              <td data-label={t('Role')}>{t(roleLabel(i.role))}</td>
              <td data-label={t('Sent')}>{fmtDate(i.createdAt)}</td>
              <td className="td--act">
                <RowActions label={t('More actions')} actions={[
                  { label: t('Copy link'), icon: 'link', onClick: () => onCopy(i) },
                  { label: t('Withdraw'), icon: 'close', danger: true, onClick: () => onRevoke(i) },
                ]} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {pg.pager}
    </div>
  );
}
