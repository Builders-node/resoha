'use client';
import { useCallback, useEffect, useState } from 'react';
import AdminModal from './AdminModal';
import { ask } from './Confirm';
import EmptyState from './EmptyState';
import Icon from './Icon';
import { useLang, useT } from './LangProvider';
import RowActions from './RowActions';
import { SkRows } from './Skeleton';
import { toast } from './Toaster';
import { usePaged } from './usePaged';
import type { ImportRun, ImportSource } from '@/lib/importSources';

type Status = ImportSource['lastStatus'];
const STATUS: Record<Exclude<Status, ''>, { label: string; pill: string }> = {
  ok: { label: 'Synced', pill: 'pill--on' },
  partial: { label: 'Synced with skips', pill: 'pill--warn' },
  guarded: { label: 'Nothing unpublished', pill: 'pill--warn' },
  failed: { label: 'Failed', pill: 'pill--bad' },
};

const host = (url: string) => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return url; } };

function useWhen() {
  const lang = useLang();
  return (iso: string | null) => iso
    ? new Intl.DateTimeFormat(lang === 'es' ? 'es-HN' : 'en-US', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(iso))
    : '';
}

/** «3 new · 5 updated · 1 unpublished» */
function useCountsLine() {
  const t = useT();
  return (c: Record<string, number>) => [
    c.found !== undefined && t('{n} in the feed', { n: c.found }),
    c.created && t('{n} new', { n: c.created }),
    c.updated && t('{n} updated', { n: c.updated }),
    c.unpublished && t('{n} unpublished', { n: c.unpublished }),
    c.restored && t('{n} back on sale', { n: c.restored }),
    c.errors && t('{n} skipped', { n: c.errors }),
  ].filter(Boolean).join(' · ');
}

/**
 * Підключені фіди (міграція 0097): Hogarli щодня сам забирає фід Kyero з CRM агенції,
 * оновлює оголошення й знімає зниклі. Таблиця з «Sync now», правка в модалці, журнал запусків.
 */
export default function FeedSync({ isAdmin }: { isAdmin: boolean }) {
  const t = useT();
  const when = useWhen();
  const countsLine = useCountsLine();
  const [all, setAll] = useState(false);
  const [items, setItems] = useState<ImportSource[] | null>(null);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState<ImportSource | 'new' | null>(null);
  const [history, setHistory] = useState<ImportSource | null>(null);
  const [running, setRunning] = useState<string | null>(null);

  const load = useCallback(() => fetch(`/api/import/sources${all ? '?all=1' : ''}`)
    .then(async (res) => {
      const d = await res.json().catch(() => ({}));
      if (!res.ok) setError(d.error ?? t('Feed sync is not available'));
      else { setError(''); setItems(d.items); }
    })
    .catch(() => setError(t('Feed sync is not available'))), [all, t]);
  useEffect(() => { load(); }, [load]);

  const pg = usePaged(items ?? [], String(all));

  async function syncNow(s: ImportSource) {
    setRunning(s.id);
    toast(t('Syncing {name}…', { name: s.name || host(s.url) }));
    const res = await fetch(`/api/import/sources/${s.id}/run`, { method: 'POST' }).catch(() => null);
    const d = await res?.json().catch(() => ({}));
    setRunning(null);
    if (!res?.ok) toast(d?.error ?? t('Sync failed'));
    else toast(d.status === 'failed' ? d.message : `${t(STATUS[d.status as Exclude<Status, ''>].label)}: ${countsLine(d.counts) || t('no changes')}`);
    load();
  }

  async function patch(s: ImportSource, body: Record<string, unknown>, done: string) {
    const res = await fetch(`/api/import/sources/${s.id}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    const d = await res.json().catch(() => ({}));
    toast(res.ok ? done : d.error ?? t('Could not save'));
    load();
  }

  async function disconnect(s: ImportSource) {
    if (!await ask(t('Disconnect {name}?', { name: s.name || host(s.url) }), {
      ok: 'Disconnect', danger: true,
    })) return;
    const res = await fetch(`/api/import/sources/${s.id}`, { method: 'DELETE' });
    toast(t(res.ok ? 'Feed disconnected. Its listings stay as they are.' : 'Could not disconnect'));
    load();
  }

  return (
    <div className="feeds">
      <div className="fgroup__head">
        <div>
          <h4 className="feeds__title">{t('Connected feeds')}</h4>
          <p className="small muted" style={{ margin: 0 }}>
            {t('Connect the Kyero XML link from your CRM once. Every night Hogarli adds new listings, updates prices and photos, unpublishes what left the feed and brings back what returned.')}
          </p>
        </div>
        {!error && (
          <button type="button" className="btn btn--sm btn--primary" onClick={() => setEditing('new')}>
            <Icon name="plus" size={16} /> {t('Connect a feed')}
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
        <EmptyState icon={<Icon name="refresh" size={28} />} title={t('Feed sync is not available')} text={error} />
      ) : !items ? (
        <SkRows n={2} title={false} />
      ) : !items.length ? (
        <EmptyState icon={<Icon name="refresh" size={28} />} title={t('No feeds connected yet')}
          text={t('Connect your CRM once and your listings stay up to date on their own.')} />
      ) : (
        <div className="feeds__card">
          <table className="table feeds__table">
            <thead><tr>
              <th>{t('Feed')}</th><th>{t('Schedule')}</th><th>{t('Last sync')}</th><th>{t('Listings')}</th><th className="td--act" aria-label={t('Actions')} />
            </tr></thead>
            <tbody>
              {pg.rows.map((s) => (
                <tr key={s.id}>
                  <td>
                    <button type="button" className="feeds__name" onClick={() => setEditing(s)}>{s.name || host(s.url)}</button>
                    <div className="tiny muted feeds__url" title={s.url}>{all && s.agentName ? `${s.agentName} · ` : ''}{s.url}</div>
                  </td>
                  <td data-label={t('Schedule')} className="feeds__sched">
                    {!s.active ? <span className="pill pill--off">{t('Paused')}</span>
                      : <span className="small">{t(s.schedule === 'daily' ? 'Every night' : 'By hand')}</span>}
                  </td>
                  <td data-label={t('Last sync')}>
                    {running === s.id ? <span className="small muted">{t('Syncing…')}</span>
                      : s.lastStatus ? (
                        <>
                          <span className={`pill ${STATUS[s.lastStatus].pill}`}>{t(STATUS[s.lastStatus].label)}</span>
                          <div className="tiny muted">{when(s.lastRunAt)}{countsLine(s.lastCounts) && ` · ${countsLine(s.lastCounts)}`}</div>
                          {s.lastStatus === 'failed' && s.lastError && <div className="tiny err-text">{t(s.lastError)}</div>}
                        </>
                      ) : <span className="small muted">{t('Not synced yet')}</span>}
                  </td>
                  <td data-label={t('Listings')} className="small">{s.listings}</td>
                  <td className="td--act">
                    <RowActions actions={[
                      { label: t('Sync now'), icon: 'refresh', onClick: () => { if (!running) syncNow(s); } },
                      { label: t('Edit'), icon: 'pencil', onClick: () => setEditing(s) },
                      { label: t('History'), icon: 'clock', onClick: () => setHistory(s), menu: true },
                      { label: t(s.active ? 'Pause' : 'Resume'), icon: s.active ? 'lock' : 'play', menu: true,
                        onClick: () => patch(s, { active: !s.active }, t(s.active ? 'Feed paused' : 'Feed resumed')) },
                      { label: t('Disconnect'), icon: 'trash', danger: true, onClick: () => disconnect(s) },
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
        <SourceModal source={editing === 'new' ? null : editing} onClose={() => setEditing(null)}
          onSaved={(id, created) => {
            setEditing(null);
            load().then(() => {
              // новий фід синхронізуємо одразу: людина бачить результат, а не чекає ночі
              if (created) syncNow({ id, name: '', url: '' } as ImportSource);
            });
          }} />
      )}
      {history && <HistoryModal source={history} onClose={() => setHistory(null)} />}
    </div>
  );
}

function SourceModal({ source, onClose, onSaved }: {
  source: ImportSource | null;
  onClose: () => void;
  onSaved: (id: string, created: boolean) => void;
}) {
  const t = useT();
  const [url, setUrl] = useState(source?.url ?? '');
  const [name, setName] = useState(source?.name ?? '');
  const [schedule, setSchedule] = useState<'daily' | 'manual'>(source?.schedule ?? 'daily');
  const [unpublish, setUnpublish] = useState(source?.unpublishMissing ?? true);
  const [hookUrl, setHookUrl] = useState(source?.webhookUrl ?? '');
  const [hookSecret, setHookSecret] = useState('');
  const [saving, setSaving] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!/^https?:\/\//i.test(url.trim())) return toast(t('Paste the full link to the feed, starting with https://'));
    setSaving(true);
    const res = await fetch(source ? `/api/import/sources/${source.id}` : '/api/import/sources', {
      method: source ? 'PATCH' : 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        url: url.trim(), name: name.trim(), schedule, unpublishMissing: unpublish,
        webhookUrl: hookUrl.trim(), webhookSecret: hookSecret.trim(),
      }),
    }).catch(() => null);
    const d = await res?.json().catch(() => ({}));
    setSaving(false);
    if (!res?.ok) return toast(d?.error ?? t('Could not save'));
    toast(t(source ? 'Feed saved' : 'Feed connected — syncing it now'));
    onSaved(source?.id ?? d.id, !source);
  }

  return (
    <AdminModal title={t(source ? 'Edit feed' : 'Connect a feed')} onClose={onClose}>
      <form className="form-grid" onSubmit={save}>
        <div className="field full">
          <label htmlFor="feed-url">{t('Feed link (Kyero v3 XML)')}</label>
          <input id="feed-url" className="input" type="url" required value={url} onChange={(e) => setUrl(e.target.value)}
            placeholder="https://your-crm.com/feeds/kyero.xml" />
          <span className="tiny muted">{t('Most CRMs (Inmobalia, Witei, Resales Online, Casafari, WordPress plugins) export Kyero. Ask your CRM for the “Kyero feed” link. Prices must be in USD.')}</span>
        </div>
        <div className="field full">
          <label htmlFor="feed-name">{t('Name (optional)')}</label>
          <input id="feed-name" className="input" maxLength={80} value={name} onChange={(e) => setName(e.target.value)}
            placeholder={t('e.g. Our website')} />
        </div>
        <div className="field full">
          <label>{t('When to sync')}</label>
          <div className="crm-tabs" role="tablist" style={{ margin: 0 }}>
            <button type="button" role="tab" aria-selected={schedule === 'daily'} className={`crm-tab ${schedule === 'daily' ? 'is-on' : ''}`} onClick={() => setSchedule('daily')}>{t('Every night')}</button>
            <button type="button" role="tab" aria-selected={schedule === 'manual'} className={`crm-tab ${schedule === 'manual' ? 'is-on' : ''}`} onClick={() => setSchedule('manual')}>{t('Only when I press Sync')}</button>
          </div>
        </div>
        <div className="switch-row full">
          <span>
            <span className="switch-row__label">{t('Unpublish listings that leave the feed')}</span>
            <span className="tiny muted" style={{ display: 'block' }}>
              {t('Sold or withdrawn in your CRM — hidden here too, and back on sale if they return. If more than half disappear at once, we change nothing and warn you.')}
            </span>
          </span>
          <button type="button" role="switch" aria-checked={unpublish} aria-label={t('Unpublish listings that leave the feed')}
            className={`switch ${unpublish ? 'is-on' : ''}`} onClick={() => setUnpublish(!unpublish)} />
        </div>
        <div className="field full">
          <label htmlFor="feed-hook">{t('Send enquiries to (optional)')}</label>
          <input id="feed-hook" className="input" type="url" value={hookUrl} onChange={(e) => setHookUrl(e.target.value)}
            placeholder="https://your-crm.com/api/hogarli/leads" />
          <span className="tiny muted">{t('Every enquiry, WhatsApp tap and viewing request on these listings is also sent to this link, signed with the secret below.')}</span>
        </div>
        {hookUrl.trim() && (
          <div className="field full">
            <label htmlFor="feed-hook-secret">{t('Signing secret')}</label>
            <input id="feed-hook-secret" className="input" type="password" autoComplete="new-password" maxLength={200}
              value={hookSecret} onChange={(e) => setHookSecret(e.target.value)}
              required={!source?.webhookSecretSet} minLength={16}
              placeholder={t(source?.webhookSecretSet ? 'Saved — leave empty to keep it' : 'At least 16 characters')} />
          </div>
        )}
        <div className="full adm-modal__foot">
          <button type="button" className="link-under" onClick={onClose}>{t('Cancel')}</button>
          <button className="btn btn--primary" disabled={saving}>{t(saving ? 'Saving…' : source ? 'Save' : 'Connect and sync')}</button>
        </div>
      </form>
    </AdminModal>
  );
}

const TRIGGER: Record<ImportRun['trigger'], string> = { cron: 'Nightly', manual: 'By hand', admin: 'By Hogarli' };

function HistoryModal({ source, onClose }: { source: ImportSource; onClose: () => void }) {
  const t = useT();
  const when = useWhen();
  const countsLine = useCountsLine();
  const [runs, setRuns] = useState<ImportRun[] | null>(null);
  const [open, setOpen] = useState<ImportRun | null>(null);
  useEffect(() => {
    fetch(`/api/import/sources/${source.id}/runs`).then((r) => r.json()).then((d) => setRuns(d.items ?? [])).catch(() => setRuns([]));
  }, [source.id]);
  const pg = usePaged(runs ?? [], source.id);

  return (
    <AdminModal title={t('Sync history')} sub={source.name || host(source.url)} onClose={onClose} wide>
      {!runs ? <SkRows n={3} title={false} /> : !runs.length ? (
        <EmptyState icon={<Icon name="clock" size={28} />} title={t('No syncs yet')} text={t('The first one runs tonight, or press Sync now.')} />
      ) : (
        <>
          <table className="table feeds__runs">
            <thead><tr><th>{t('When')}</th><th>{t('Result')}</th><th>{t('Changes')}</th></tr></thead>
            <tbody>
              {pg.rows.map((r) => (
                <tr key={r.id} className={open?.id === r.id ? 'is-picked' : ''} onClick={() => setOpen(open?.id === r.id ? null : r)} style={{ cursor: 'pointer' }}>
                  <td><b className="small">{when(r.startedAt)}</b><div className="tiny muted">{t(TRIGGER[r.trigger])}</div></td>
                  <td data-label={t('Result')}><span className={`pill ${STATUS[r.status].pill}`}>{t(STATUS[r.status].label)}</span></td>
                  <td data-label={t('Changes')} className="small">{countsLine(r.counts) || t('no changes')}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {pg.pager}
          {open && (open.message || open.errors.length > 0) && (
            <div className="feeds__detail">
              {open.message && <p className={`small ${open.status === 'failed' ? 'err-text' : ''}`} style={{ margin: 0 }}>{open.message}</p>}
              {open.errors.length > 0 && (
                <ul className="imp-errors small">
                  {open.errors.slice(0, 200).map((e, i) => <li key={i}>{e.ref && <b>{e.ref}: </b>}{t(e.error)}</li>)}
                </ul>
              )}
            </div>
          )}
          {!open && <p className="tiny muted">{t('Click a run to see what was skipped and why.')}</p>}
        </>
      )}
    </AdminModal>
  );
}
