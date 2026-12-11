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
  return (c: Record<string, number>) => [
    c.created && t('{n} new', { n: c.created }),
    c.updated && t('{n} updated', { n: c.updated }),
    c.unchanged && t('{n} unchanged', { n: c.unchanged }),
    c.errors && t('{n} skipped', { n: c.errors }),
  ].filter(Boolean).join(' · ');
}

const origin = () => (typeof window === 'undefined' ? 'https://hogarli.com' : window.location.origin);

/**
 * Ключі відкритого API (міграція 0100): PMS чи CRM шле оголошення й статуси на /api/v1,
 * і сайт оновлюється одразу. Таблиця ключів, створення в модалці (ключ видно один раз), журнал запитів.
 */
export default function ApiKeys({ isAdmin }: { isAdmin: boolean }) {
  const t = useT();
  const when = useWhen();
  const [all, setAll] = useState(false);
  const [items, setItems] = useState<ApiKey[] | null>(null);
  const [error, setError] = useState('');
  const [creating, setCreating] = useState(false);
  const [renaming, setRenaming] = useState<ApiKey | null>(null);
  const [history, setHistory] = useState<ApiKey | null>(null);

  const load = useCallback(() => fetch(`/api/api-keys${all ? '?all=1' : ''}`)
    .then(async (res) => {
      const d = await res.json().catch(() => ({}));
      if (!res.ok) setError(d.error ?? t('The API is not available'));
      else { setError(''); setItems(d.items); }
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
        {!error && (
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

      {error ? (
        <EmptyState icon={<Icon name="key" size={28} />} title={t('The API is not available')} text={error} />
      ) : !items ? (
        <SkRows n={2} title={false} />
      ) : !items.length ? (
        <EmptyState icon={<Icon name="key" size={28} />} title={t('No API keys yet')}
          text={t('Create a key and paste it into your PMS or CRM. Each system gets its own key.')} />
      ) : (
        <div className="feeds__card">
          <table className="table feeds__table">
            <thead><tr>
              <th>{t('Key')}</th><th>{t('Last used')}</th><th>{t('Listings')}</th><th>{t('Status')}</th><th className="td--act" aria-label={t('Actions')} />
            </tr></thead>
            <tbody>
              {pg.rows.map((k) => (
                <tr key={k.id}>
                  <td>
                    <button type="button" className="feeds__name" onClick={() => setHistory(k)}>{k.name || t('Unnamed key')}</button>
                    <div className="tiny muted api-key__prefix">{all && k.agentName ? `${k.agentName} · ` : ''}{k.prefix}…</div>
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
                        { label: t('Rename'), icon: 'pencil', onClick: () => setRenaming(k) },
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

      {creating && <CreateModal onClose={() => { setCreating(false); load(); }} />}
      {renaming && <RenameModal apiKey={renaming} onClose={() => setRenaming(null)} onSaved={() => { setRenaming(null); load(); }} />}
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
      <a className="link-under small" href="/api/v1/openapi.json" target="_blank" rel="noreferrer">{t('Full API description (OpenAPI)')}</a>
    </div>
  );
}

function CreateModal({ onClose }: { onClose: () => void }) {
  const t = useT();
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  const [key, setKey] = useState('');

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const res = await fetch('/api/api-keys', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: name.trim() }),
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
        <div className="full adm-modal__foot">
          <button type="button" className="link-under" onClick={onClose}>{t('Cancel')}</button>
          <button className="btn btn--primary" disabled={saving}>{t(saving ? 'Saving…' : 'Create key')}</button>
        </div>
      </form>
    </AdminModal>
  );
}

function RenameModal({ apiKey, onClose, onSaved }: { apiKey: ApiKey; onClose: () => void; onSaved: () => void }) {
  const t = useT();
  const [name, setName] = useState(apiKey.name);
  const [saving, setSaving] = useState(false);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const res = await fetch(`/api/api-keys/${apiKey.id}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: name.trim() }),
    }).catch(() => null);
    setSaving(false);
    toast(t(res?.ok ? 'Key saved' : 'Could not save'));
    if (res?.ok) onSaved();
  }
  return (
    <AdminModal title={t('Rename key')} sub={`${apiKey.prefix}…`} onClose={onClose}>
      <form className="form-grid" onSubmit={save}>
        <div className="field full">
          <label htmlFor="api-key-rename">{t('Name')}</label>
          <input id="api-key-rename" className="input" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} autoFocus />
        </div>
        <div className="full adm-modal__foot">
          <button type="button" className="link-under" onClick={onClose}>{t('Cancel')}</button>
          <button className="btn btn--primary" disabled={saving}>{t(saving ? 'Saving…' : 'Save')}</button>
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
          {open && open.errors.length > 0 && (
            <div className="feeds__detail">
              <ul className="imp-errors small">
                {open.errors.map((e, i) => <li key={i}>{e.ref && <b>{e.ref}: </b>}{e.error}</li>)}
              </ul>
            </div>
          )}
          {!open && <p className="tiny muted">{t('Click a request to see what was skipped and why.')}</p>}
        </>
      )}
    </AdminModal>
  );
}
