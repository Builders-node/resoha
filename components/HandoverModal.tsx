'use client';
import { useCallback, useEffect, useState } from 'react';
import AdminModal from './AdminModal';
import Icon from './Icon';
import { toast } from './Toaster';
import { ask } from './Confirm';
import { SkRows } from './Skeleton';
import { useLang, useT } from './LangProvider';
import { fmtDate } from '@/lib/format';
import type { Developer } from '@/lib/types';
import type { HandoverStatus } from '@/lib/developerHandover';

/**
 * Передача сторінки компанії самій компанії — одним вікном: що саме перейде, що лишиться,
 * попередження, що назад сам уже не забереш, стан посилання й скасування (міграція 0083).
 */
export default function HandoverModal({ dev, onClose }: { dev: Developer; onClose: () => void }) {
  const t = useT();
  const lang = useLang();
  const [st, setSt] = useState<HandoverStatus | null>(null);
  const [failed, setFailed] = useState('');
  const [email, setEmail] = useState(dev.email || '');
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch(`/api/developers/${dev.id}/handover`);
    const d = await res.json().catch(() => ({}));
    if (!res.ok) { setFailed(d.error ?? t('Something went wrong')); return; }
    setSt(d);
  }, [dev.id, t]);
  useEffect(() => { load(); }, [load]);

  const h = st?.handover;
  const pending = h?.status === 'pending' && !!h.token;
  const link = pending ? `${location.origin}/developer/claim/${h!.token}` : '';

  async function copy(url: string) {
    try { await navigator.clipboard.writeText(url); toast(t('Link copied — send it to the developer')); }
    catch { toast(t('Copy the link from the field')); }
  }

  async function create(e: React.FormEvent) {
    e.preventDefault();
    if (pending && !await ask(t('Create a new link? The current one stops working.'), { ok: t('Create a new link') })) return;
    setBusy(true);
    const mail = email.trim();
    const res = await fetch(`/api/developers/${dev.id}/handover`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(mail ? { email: mail } : {}),
    });
    const d = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return toast(d.error ?? t('Could not create the link'));
    setAgree(false);
    await load();
    if (mail) toast(t('Sent to {email}', { email: mail }));
    else copy(`${location.origin}/developer/claim/${d.token}`);
  }

  async function revoke() {
    if (!await ask(t('Cancel the handover of {name}? The link stops working and the developer stays with you.', { name: dev.name }),
      { ok: t('Cancel the link'), danger: true })) return;
    const res = await fetch(`/api/developers/${dev.id}/handover`, { method: 'DELETE' });
    if (!res.ok) return toast(t('Not allowed'));
    toast(t('Handover cancelled'));
    load();
  }

  return (
    <AdminModal title={t('Hand over {name}', { name: dev.name })}
      sub={t('Give this developer page to the developer itself.')} onClose={onClose}>
      {failed ? <p className="err-text">{failed}</p> : !st ? <SkRows n={4} title={false} /> : (
        <form className="ho" onSubmit={create}>
          {/* стан останнього посилання: чекає, прийняте, скасоване, протерміноване */}
          {h && (h.status === 'pending' || h.status === 'accepted') && (
            <div className="ho__status">
              <div className="ho__status-top">
                <span className={`pill ${h.status === 'accepted' ? 'pill--on' : 'pill--warn'}`}>
                  {t(h.status === 'accepted' ? 'Handed over' : 'Waiting to be accepted')}
                </span>
                <span className="small muted">
                  {h.status === 'accepted'
                    ? fmtDate(h.acceptedAt!, lang)
                    : [h.email ? t('Sent to {email}', { email: h.email }) : t('Link created {date}', { date: fmtDate(h.createdAt, lang) }),
                      t('works until {date}', { date: fmtDate(h.expiresAt, lang) })].join(' · ')}
                </span>
              </div>
              {pending && (
                <>
                  <input className="input small" readOnly value={link} onFocus={(e) => e.currentTarget.select()}
                    aria-label={t('Handover link for {name}', { name: dev.name })} />
                  <div className="ho__status-acts">
                    <button type="button" className="btn btn--sm" onClick={() => copy(link)}>
                      <Icon name="copy" size={16} /> {t('Copy link')}
                    </button>
                    <button type="button" className="btn btn--sm btn--danger" onClick={revoke}>{t('Cancel the link')}</button>
                  </div>
                </>
              )}
            </div>
          )}

          <div className="ho__block">
            <h4>{t('What moves to the new owner')}</h4>
            <ul className="ho__list">
              <li><Icon name="briefcase" size={20} /><span><b>{t('The developer page')}</b> {t('with its logo, contacts and description')}</span></li>
              <li><Icon name="building" size={20} /><span><b>{t(st.projects === 1 ? '{n} development' : '{n} developments', { n: st.projects })}</b> {t('you added for this developer')}</span></li>
              <li><Icon name="home" size={20} /><span><b>{t(st.units === 1 ? '{n} unit' : '{n} units', { n: st.units })}</b> {t('in those projects')}</span></li>
            </ul>
            <p className="small muted">{t('Projects other agents added for this developer stay with them. Nothing is deleted, and the Verified badge does not change.')}</p>
          </div>

          <div className="ho__warn">
            <Icon name="warning" size={20} />
            <span>{t('Once they accept, you can no longer edit this developer, its projects or units, and you cannot take it back yourself. Until then you can cancel the link at any time.')}</span>
          </div>

          <div className="field">
            <label htmlFor="ho-email">{t('Company email')}</label>
            <input id="ho-email" className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)}
              placeholder="sales@company.com" />
            <span className="tiny muted">{t('We email them a button to take over the page. Leave empty to only create a link and send it yourself.')}</span>
          </div>

          <label className="ho__agree">
            <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} required />
            <span>{t('I understand that whoever opens the link and signs in becomes the owner. The link works for 30 days.')}</span>
          </label>

          <div className="adm-modal__foot">
            <button type="button" className="link-under" onClick={onClose}>{t('Cancel')}</button>
            <button className="btn btn--primary" disabled={busy || !agree}>
              {t(busy ? 'Creating…' : email.trim() ? (pending ? 'Send a new link' : 'Send the link') : (pending ? 'Create a new link' : 'Create the link'))}
            </button>
          </div>
        </form>
      )}
    </AdminModal>
  );
}
