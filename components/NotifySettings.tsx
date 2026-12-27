'use client';
import { useCallback, useEffect, useState } from 'react';
import Icon from './Icon';
import { toast } from './Toaster';
import { useT } from './LangProvider';
import { SkRows } from './Skeleton';
import { ADMIN_CATEGORIES, USER_CATEGORIES } from '@/lib/notifyCategories';
import type { NotifySettings as Settings } from '@/lib/types';

type Loaded = Partial<Settings> & { telegramLink?: string; whatsappLink?: string };

/**
 * Які листи й повідомлення отримувати (0132): кожен вид — свій перемикач.
 * Ріелтору — заявки, оголошення, звіти; усім — добірки, прохання про відгук, поради;
 * адміну — окремий блок (копії заявок, модерація, скарги, перевірка, нові ріелтори).
 * Те, що адмін вимкнув для всього сайту, показуємо вимкненим і без перемикача.
 */
export default function NotifySettings({ agent }: { agent: boolean }) {
  const t = useT();
  const [s, setS] = useState<Loaded | null>(null);
  const [email, setEmail] = useState('');
  const [admin, setAdmin] = useState(false);
  const [siteOff, setSiteOff] = useState<string[]>([]);
  const [ready, setReady] = useState(false);

  const load = useCallback(async () => {
    const d = await fetch('/api/notify/settings').then((r) => r.json()).catch(() => ({}));
    setS(d.settings ?? null);
    setEmail(d.email ?? '');
    setAdmin(Boolean(d.admin));
    setSiteOff(Array.isArray(d.siteOff) ? d.siteOff : []);
    setReady(true);
  }, []);
  useEffect(() => { load(); }, [load]);

  // вернувся з Telegram чи WhatsApp — перевіримо, чи привʼязався чат
  useEffect(() => {
    const onFocus = () => {
      if (s && ((!s.telegramLinked && s.telegramLink) || (!s.whatsappLinked && s.whatsappLink))) load();
    };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [s, load]);

  async function save(patch: Record<string, boolean>) {
    setS((cur) => (cur ? { ...cur, ...patch } : cur));
    const res = await fetch('/api/notify/settings', {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(patch),
    });
    toast(res.ok ? t('Saved') : t('Could not save'));
    load();
  }

  // до міграції 0050 налаштувань немає — блок не показуємо; поки вантажимо — скелетон
  if (ready && !s) return null;

  const userRows = USER_CATEGORIES.filter((c) => agent || !c.agentOnly);
  const adminRows = admin ? ADMIN_CATEGORIES : [];
  const switchable = [...userRows, ...adminRows].filter((c) => !siteOff.includes(c.key));
  const anyOn = !!s && switchable.some((c) => s[c.field] !== false);

  const row = (c: (typeof USER_CATEGORIES)[number] | (typeof ADMIN_CATEGORIES)[number]) => {
    const blocked = siteOff.includes(c.key);
    const on = !blocked && s?.[c.field] !== false;
    const label = t(c.label);
    return (
      <div className="switch-row notify-row" key={c.key}>
        <span className="switch-row__label">
          <b>{label}</b>
          <span className="small muted">{blocked ? t('Turned off for everyone by the Hogarli team.') : t(c.hint)}</span>
        </span>
        <button type="button" className={`switch ${on ? 'is-on' : ''}`} disabled={blocked}
          onClick={() => save({ [c.field]: !on })} aria-label={label} aria-pressed={on} />
      </div>
    );
  };

  return (
    <div className="panel notify" id="notifications">
      <div className="notify__head">
        <div>
          <h3>{t('Notifications')}</h3>
          <p className="muted small">{t('Emails go to {email}. Sign-in emails, invites and the copy of your own enquiries always arrive.', { email: email || '—' })}</p>
        </div>
        {ready && switchable.length > 1 && (
          <button type="button" className="link-under small" onClick={() => {
            const patch: Record<string, boolean> = {};
            for (const c of switchable) patch[c.field] = !anyOn;
            save(patch);
          }}>
            {anyOn ? t('Turn all off') : t('Turn all on')}
          </button>
        )}
      </div>

      {!ready || !s ? <SkRows n={4} title={false} /> : (
        <>
          <h4 className="notify-group">{t('Email')}</h4>
          <div className="notify-list">{userRows.map(row)}</div>

          {adminRows.length > 0 && (
            <>
              <h4 className="notify-group">{t('Admin')}</h4>
              <p className="small muted notify-group__hint">{t('Only admins see these. They turn off both email and Telegram.')}</p>
              <div className="notify-list">{adminRows.map(row)}</div>
              <p className="small muted notify-group__hint">
                <a className="link-under" href="/admin?tab=settings#emails">{t('Turn a kind of email off for the whole site')}</a>
              </p>
            </>
          )}

          {((s.whatsappLinked || s.whatsappLink) || ((agent || admin) && (s.telegramLinked || s.telegramLink))) && (
            <h4 className="notify-group">{t('Messengers')}</h4>
          )}
          <div className="notify-list">
            {(s.whatsappLinked || s.whatsappLink) && (
              <div className="notify-row">
                <span>
                  <b>WhatsApp</b>
                  <span className="small muted">
                    {s.whatsappLinked
                      ? t(agent ? 'Connected. Enquiries, saved searches and price drops also arrive in WhatsApp. Reply STOP there to turn it off.'
                        : 'Connected. Saved searches and price drops also arrive in WhatsApp. Reply STOP there to turn it off.')
                      : t(agent ? 'Get enquiries, saved searches and price drops in WhatsApp. Press Connect and send the prepared message.'
                        : 'Get saved searches and price drops in WhatsApp. Press Connect and send the prepared message.')}
                  </span>
                </span>
                {s.whatsappLinked ? (
                  <button type="button" className="btn btn--sm btn--ghost" onClick={() => save({ unlinkWhatsapp: true })}>{t('Disconnect')}</button>
                ) : (
                  <a className="btn btn--sm btn--primary" href={s.whatsappLink} target="_blank" rel="noreferrer">
                    <Icon name="chat" size={16} /> {t('Connect')}
                  </a>
                )}
              </div>
            )}
            {(agent || admin) && (s.telegramLinked || s.telegramLink) && (
              <div className="notify-row">
                <span>
                  <b>Telegram</b>
                  <span className="small muted">
                    {s.telegramLinked
                      ? t('Connected. Enquiries and visit bookings also arrive in Telegram.')
                      : t('Get enquiries and visit bookings in Telegram as well. Press Connect, then Start in the bot.')}
                  </span>
                </span>
                {s.telegramLinked ? (
                  <button type="button" className="btn btn--sm btn--ghost" onClick={() => save({ unlinkTelegram: true })}>{t('Disconnect')}</button>
                ) : (
                  <a className="btn btn--sm btn--primary" href={s.telegramLink} target="_blank" rel="noreferrer">
                    <Icon name="chat" size={16} /> {t('Connect')}
                  </a>
                )}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
