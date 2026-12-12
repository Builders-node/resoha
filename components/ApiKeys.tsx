'use client';
import { useCallback, useEffect, useState } from 'react';
import AdminModal from './AdminModal';
import { ask } from './Confirm';
import CopyBox from './CopyBox';
import EmptyState from './EmptyState';
import Icon from './Icon';
import { useLang, useT } from './LangProvider';
import RowActions from './RowActions';
import { SkRows } from './Skeleton';
import { toast } from './Toaster';
import { usePaged } from './usePaged';
import type { ApiKey, ApiRequestRow } from '@/lib/apiKeys';

function useWhen() {
  const lang = useLang();
  return (iso: string | null) => iso
    ? new Intl.DateTimeFormat(lang === 'es' ? 'es-HN' : 'en-US', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(iso))
    : '';
}

/** «2 created · 5 updated · 1 skipped» */
function useCountsLine() {
  const t = useT();
  return (c0: ApiRequestRow['counts']) => {
    const c = c0 as Record<string, number>;
    return [
    c.created && t('{n} new', { n: c.created }),
    c.updated && t('{n} updated', { n: c.updated }),
    c.unchanged && t('{n} unchanged', { n: c.unchanged }),
    c.errors && t('{n} skipped', { n: c.errors }),
  ].filter(Boolean).join(' · ');
  };
}

/** «title · price · photos (16)» — поле і, якщо не в усіх, скільки оголошень */
function fieldsLine(m: unknown, total: number) {
  if (!m || typeof m !== 'object' || Array.isArray(m)) return '';
  return Object.entries(m as Record<string, number>)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([k, n]) => (n < total ? `${k} (${n})` : k)).join(' · ');
}

const origin = () => (typeof window === 'undefined' ? 'https://www.hogarli.com' : window.location.origin);
const hostOf = (url: string) => { try { return new URL(url).host; } catch { return url; } };

/** «Куди слати заявки» + секрет підпису — однаково при створенні й правці ключа */
function WebhookFields({ url, setUrl, secret, setSecret, secretSaved }: {
  url: string; setUrl: (v: string) => void; secret: string; setSecret: (v: string) => void; secretSaved?: boolean;
}) {
  const t = useT();
  return (
    <>
      <div className="field full">
        <label htmlFor="api-key-hook">{t('Send enquiries to (optional)')}</label>
        <input id="api-key-hook" className="input" type="url" inputMode="url" maxLength={1000} value={url}
          onChange={(e) => setUrl(e.target.value)} placeholder="https://your-system.com/hogarli/leads" />
        <span className="tiny muted">{t('Every enquiry, WhatsApp tap and viewing request on listings sent with this key is POSTed here, signed with the secret below.')}</span>
      </div>
      {url.trim() && (
        <div className="field full">
          <label htmlFor="api-key-secret">{t('Signing secret')}</label>
          <input id="api-key-secret" className="input" type="password" autoComplete="new-password" maxLength={200} value={secret}
            onChange={(e) => setSecret(e.target.value)} placeholder={secretSaved ? t('Saved — leave empty to keep it') : t('Any long random text, the same as in your system')} />
        </div>
      )}
    </>
  );
}

/**
 * Ключі відкритого API (міграція 0100): PMS чи CRM шле оголошення й статуси на /api/v1,
 * і сайт оновлюється одразу. Таблиця ключів, створення в модалці (ключ видно один раз), журнал запитів.
 */
export default function ApiKeys({ isAdmin }: { isAdmin: boolean }) {
  const t = useT();
  const when = useWhen();
  const [all, setAll] = useState(false);
  const [items, setItems] = useState<ApiKey[] | null>(null);
  // активна команда, якщо людина веде її оголошення: можна створити ключ команди
  const [team, setTeam] = useState<{ id: string; name: string } | null>(null);
  const [access, setAccess] = useState<{ ok: boolean; plan: string }>({ ok: true, plan: '' });
  const [error, setError] = useState('');
  const [creating, setCreating] = useState(false);
  const [renaming, setRenaming] = useState<ApiKey | null>(null);
  const [history, setHistory] = useState<ApiKey | null>(null);

  const load = useCallback(() => fetch(`/api/api-keys${all ? '?all=1' : ''}`)
    .then(async (res) => {
      const d = await res.json().catch(() => ({}));
      if (!res.ok) setError(d.error ?? t('The API is not available'));
      else { setError(''); setItems(d.items); setTeam(d.team ?? null); setAccess(d.access ?? { ok: true, plan: '' }); }
    })
    .catch(() => setError(t('The API is not available'))), [all, t]);
  useEffect(() => { load(); }, [load]);

  const pg = usePaged(items ?? [], String(all));

  async function revoke(k: ApiKey) {
    if (!await ask(t('Revoke “{name}”?', { name: k.name || k.prefix }), { ok: 'Revoke', danger: true })) return;
    const res = await fetch(`/api/api-keys/${k.id}`, { method: 'DELETE' });
    toast(t(res.ok ? 'Key revoked. Listings sent with it stay as they are.' : 'Could not revoke the key'));
    load();
  }

  return (
    <div className="feeds">
      <div className="fgroup__head">
        <div>
          <h4 className="feeds__title">{t('API keys')}</h4>
          <p className="small muted" style={{ margin: 0 }}>
            {t('Your PMS or CRM sends listings, prices and availability to Hogarli the moment they change: a unit rented or sold there is updated here in seconds, without waiting for the nightly feed.')}
          </p>
        </div>
        {!error && access.ok && (
          <button type="button" className="btn btn--sm btn--primary" onClick={() => setCreating(true)}>
            <Icon name="plus" size={16} /> {t('Create a key')}
          </button>
        )}
      </div>

      {isAdmin && (
        <div className="crm-tabs" role="tablist">
          <button type="button" role="tab" aria-selected={!all} className={`crm-tab ${!all ? 'is-on' : ''}`} onClick={() => setAll(false)}>{t('Mine')}</button>
          <button type="button" role="tab" aria-selected={all} className={`crm-tab ${all ? 'is-on' : ''}`} onClick={() => setAll(true)}>{t('Everyone')}</button>
        </div>
      )}

      {!error && !access.ok && (
        <div className="plan-over api-plan">
          <span className="plan-over__ico"><Icon name="code" size={20} /></span>
          <span className="plan-over__txt">
            <b>{t('The API comes with the Business plan')}</b>
            <span>{items?.length
              ? t('Your keys are paused: requests get a “plan required” answer. Listings already sent stay on Hogarli.')
              : t('Business and developer plans include the API, team keys and enquiries sent to your system. You are on {plan}.', { plan: access.plan || 'Free' })}</span>
          </span>
          <a className="btn btn--sm btn--primary plan-over__cta" href="/agent?tab=plan">{t('See plans')}</a>
        </div>
      )}

      {error ? (
        <EmptyState icon={<Icon name="key" size={28} />} title={t('The API is not available')} text={error} />
      ) : !items ? (
        <SkRows n={2} title={false} />
      ) : !items.length ? (!access.ok ? null :
        <EmptyState icon={<Icon name="key" size={28} />} title={t('No API keys yet')}
          text={t('Create a key and paste it into your PMS or CRM. Each system gets its own key.')} />
      ) : (
        <div className="feeds__card">
          <table className="table feeds__table">
            <thead><tr>
              <th>{t('Key')}</th><th>{t('Access')}</th><th>{t('Last used')}</th><th>{t('Listings')}</th><th>{t('Status')}</th><th className="td--act" aria-label={t('Actions')} />
            </tr></thead>
            <tbody>
              {pg.rows.map((k) => (
                <tr key={k.id}>
                  <td>
                    <button type="button" className="feeds__name" onClick={() => setHistory(k)}>{k.name || t('Unnamed key')}</button>
                    <div className="tiny muted api-key__prefix">{(all || k.agencyId) && k.agentName ? `${k.agentName} · ` : ''}{k.prefix}…</div>
                    {k.webhookUrl && <div className="tiny muted api-key__hook">{t('Enquiries to {host}', { host: hostOf(k.webhookUrl) })}</div>}
                  </td>
                  <td data-label={t('Access')}>
                    {k.agencyId
                      ? <span className="pill pill--info" title={t('Every listing of the team')}>{t('Team')}{k.agencyName ? ` · ${k.agencyName}` : ''}</span>
                      : <span className="pill pill--off" title={t('Listings of the person who created the key')}>{t('Personal')}</span>}
                  </td>
                  <td data-label={t('Last used')} className="small">{k.lastUsedAt ? when(k.lastUsedAt) : <span className="muted">{t('Never')}</span>}</td>
                  <td data-label={t('Listings')} className="small">{k.listings}</td>
                  <td data-label={t('Status')}>
                    {k.revokedAt ? <span className="pill pill--off">{t('Revoked')}</span> : <span className="pill pill--on">{t('Active')}</span>}
                  </td>
                  <td className="td--act">
                    <RowActions actions={[
                      { label: t('Requests'), icon: 'clock', onClick: () => setHistory(k) },
                      ...(!k.revokedAt ? [
                        { label: t('Edit'), icon: 'pencil', onClick: () => setRenaming(k) },
                        { label: t('Revoke'), icon: 'trash', danger: true, onClick: () => revoke(k) },
                      ] : []),
                    ]} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {pg.pager}
        </div>
      )}

      <HowTo />

      {creating && <CreateModal team={team} onClose={() => { setCreating(false); load(); }} />}
      {renaming && <EditModal apiKey={renaming} onClose={() => setRenaming(null)} onSaved={() => { setRenaming(null); load(); }} />}
      {history && <RequestsModal apiKey={history} onClose={() => setHistory(null)} />}
    </div>
  );
}

/** Коротка підказка інтегратору: адреса, заголовок, приклад */
function HowTo() {
  const t = useT();
  const base = `${origin()}/api/v1`;
  const example = `curl -X PATCH ${base}/listings/A-101 \\
  -H "Authorization: Bearer hog_live_…" \\
  -H "Content-Type: application/json" \\
  -d '{"status":"rented"}'`;
  return (
    <div className="api-howto">
      <h4 className="feeds__title">{t('How to connect')}</h4>
      <ul className="small api-howto__list">
        <li>{t('Address')}: <code>{base}</code></li>
        <li>{t('Send the key in the header')} <code>Authorization: Bearer hog_live_…</code></li>
        <li>{t('Listings are matched by externalId — your code for the property. Sending the same listing again updates it, never duplicates it.')}</li>
        <li>{t('status: available, reserved, sold or rented. Sold and rented leave the catalogue; available brings the listing back.')}</li>
      </ul>
      <pre className="api-howto__code">{example}</pre>
      <span className="api-howto__links small">
        <a className="link-under" href="/docs/api" target="_blank" rel="noreferrer">{t('API documentation')}</a>
        <a className="link-under" href="/api/v1/openapi.json" target="_blank" rel="noreferrer">{t('OpenAPI file')}</a>
      </span>
    </div>
  );
}

function CreateModal({ team, onClose }: { team: { id: string; name: string } | null; onClose: () => void }) {
  const t = useT();
  const [name, setName] = useState('');
  const [forTeam, setForTeam] = useState(false);
  const [hook, setHook] = useState('');
  const [secret, setSecret] = useState('');
  const [saving, setSaving] = useState(false);
  const [key, setKey] = useState('');

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const res = await fetch('/api/api-keys', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: name.trim(), team: forTeam, webhookUrl: hook.trim(), webhookSecret: secret.trim() }),
    }).catch(() => null);
    const d = await res?.json().catch(() => ({}));
    setSaving(false);
    if (!res?.ok) return toast(d?.error ?? t('Could not create the key'));
    setKey(d.key);
  }

  if (key) return (
    <AdminModal title={t('Your new API key')} onClose={onClose}>
      <div className="form-grid">
        <div className="field full">
          <p className="small" style={{ margin: 0 }}>
            {t('Copy it now and paste it into your PMS or CRM. For your safety we show it only once — if it is lost, revoke it and create a new one.')}
          </p>
        </div>
        <div className="full"><CopyBox text={key} label={t('Copy key')} done={t('Key copied')} rows={2} /></div>
        <div className="full adm-modal__foot">
          <span />
          <button type="button" className="btn btn--primary" onClick={onClose}>{t('Done')}</button>
        </div>
      </div>
    </AdminModal>
  );

  return (
    <AdminModal title={t('Create a key')} onClose={onClose}>
      <form className="form-grid" onSubmit={create}>
        <div className="field full">
          <label htmlFor="api-key-name">{t('Name')}</label>
          <input id="api-key-name" className="input" maxLength={80} value={name} onChange={(e) => setName(e.target.value)}
            placeholder={t('e.g. Stayboard')} autoFocus />
          <span className="tiny muted">{t('Where the key is used, so you can tell keys apart later.')}</span>
        </div>
        {team && (
          <div className="field full">
            <label>{t('Whose listings')}</label>
            <div className="crm-tabs" role="tablist">
              <button type="button" role="tab" aria-selected={!forTeam} className={`crm-tab ${!forTeam ? 'is-on' : ''}`} onClick={() => setForTeam(false)}>{t('Only mine')}</button>
              <button type="button" role="tab" aria-selected={forTeam} className={`crm-tab ${forTeam ? 'is-on' : ''}`} onClick={() => setForTeam(true)}>{t('Whole team')}</button>
            </div>
            <span className="tiny muted">{forTeam
              ? t('The key sees and updates every listing of {team} and can publish for any realtor in it (the agent field). Owners, managers and listing editors see this key too.', { team: team.name || t('the team') })
              : t('The key works only with listings you publish yourself.')}</span>
          </div>
        )}
        <WebhookFields url={hook} setUrl={setHook} secret={secret} setSecret={setSecret} />
        <div className="full adm-modal__foot">
          <button type="button" className="link-under" onClick={onClose}>{t('Cancel')}</button>
          <button className="btn btn--primary" disabled={saving || (!!hook.trim() && !secret.trim())}>{t(saving ? 'Saving…' : 'Create key')}</button>
        </div>
      </form>
    </AdminModal>
  );
}

function EditModal({ apiKey, onClose, onSaved }: { apiKey: ApiKey; onClose: () => void; onSaved: () => void }) {
  const t = useT();
  const [name, setName] = useState(apiKey.name);
  const [hook, setHook] = useState(apiKey.webhookUrl);
  const [secret, setSecret] = useState('');
  const [saving, setSaving] = useState(false);
  const needSecret = !!hook.trim() && !secret.trim() && !(apiKey.webhookSecretSet && hook.trim() === apiKey.webhookUrl);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const res = await fetch(`/api/api-keys/${apiKey.id}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: name.trim(), webhookUrl: hook.trim(), webhookSecret: secret.trim() }),
    }).catch(() => null);
    const d = await res?.json().catch(() => ({}));
    setSaving(false);
    if (!res?.ok) return toast(d?.error ?? t('Could not save'));
    toast(t('Key saved'));
    onSaved();
  }
  return (
    <AdminModal title={t('Edit key')} sub={`${apiKey.prefix}…${apiKey.agencyId ? ` · ${t('Team')}${apiKey.agencyName ? ` · ${apiKey.agencyName}` : ''}` : ''}`} onClose={onClose}>
      <form className="form-grid" onSubmit={save}>
        <div className="field full">
          <label htmlFor="api-key-rename">{t('Name')}</label>
          <input id="api-key-rename" className="input" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} autoFocus />
        </div>
        <WebhookFields url={hook} setUrl={setHook} secret={secret} setSecret={setSecret} secretSaved={apiKey.webhookSecretSet && hook.trim() === apiKey.webhookUrl} />
        <div className="full adm-modal__foot">
          <button type="button" className="link-under" onClick={onClose}>{t('Cancel')}</button>
          <button className="btn btn--primary" disabled={saving || needSecret}>{t(saving ? 'Saving…' : 'Save')}</button>
        </div>
      </form>
    </AdminModal>
  );
}

function RequestsModal({ apiKey, onClose }: { apiKey: ApiKey; onClose: () => void }) {
  const t = useT();
  const when = useWhen();
  const countsLine = useCountsLine();
  const [rows, setRows] = useState<ApiRequestRow[] | null>(null);
  const [open, setOpen] = useState<ApiRequestRow | null>(null);
  useEffect(() => {
    fetch(`/api/api-keys/${apiKey.id}/requests`).then((r) => r.json()).then((d) => setRows(d.items ?? [])).catch(() => setRows([]));
  }, [apiKey.id]);
  const pg = usePaged(rows ?? [], apiKey.id);

  return (
    <AdminModal title={t('API requests')} sub={`${apiKey.name || t('Unnamed key')} · ${apiKey.prefix}…`} onClose={onClose} wide>
      {!rows ? <SkRows n={3} title={false} /> : !rows.length ? (
        <EmptyState icon={<Icon name="clock" size={28} />} title={t('No requests yet')} text={t('Requests made with this key in the last 30 days appear here.')} />
      ) : (
        <>
          <table className="table feeds__runs">
            <thead><tr><th>{t('When')}</th><th>{t('Request')}</th><th>{t('Result')}</th><th>{t('Changes')}</th></tr></thead>
            <tbody>
              {pg.rows.map((r) => (
                <tr key={r.id} className={open?.id === r.id ? 'is-picked' : ''} onClick={() => setOpen(open?.id === r.id ? null : r)} style={{ cursor: 'pointer' }}>
                  <td><b className="small">{when(r.at)}</b></td>
                  <td data-label={t('Request')} className="small api-key__path"><b>{r.method}</b> {r.path}</td>
                  <td data-label={t('Result')}>
                    <span className={`pill ${r.status < 300 ? 'pill--on' : r.status < 500 ? 'pill--warn' : 'pill--bad'}`}>{r.status}</span>
                  </td>
                  <td data-label={t('Changes')} className="small">{countsLine(r.counts) || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {pg.pager}
          {open && (() => {
            const c = open.counts as Record<string, number>;
            const total = (c.created || 0) + (c.updated || 0) + (c.unchanged || 0) + (c.errors || 0);
            const sent = fieldsLine(open.counts.sent, total);
            const changed = fieldsLine(open.counts.changed, total);
            if (!sent && !open.errors.length) return <p className="tiny muted">{t('No details for this request.')}</p>;
            return (
              <div className="feeds__detail">
                {sent && (
                  <dl className="log-dl api-req__fields">
                    <div><dt>{t('Fields sent')}</dt><dd>{sent}</dd></div>
                    <div><dt>{t('Fields changed')}</dt><dd>{changed || t('Nothing changed')}</dd></div>
                  </dl>
                )}
                {open.errors.length > 0 && (
                  <ul className="imp-errors small">
                    {open.errors.map((e, i) => <li key={i}>{e.ref && <b>{e.ref}: </b>}{e.error}</li>)}
                  </ul>
                )}
              </div>
            );
          })()}
          {!open && <p className="tiny muted">{t('Click a request to see which fields were sent and what was skipped.')}</p>}
        </>
      )}
    </AdminModal>
  );
}
