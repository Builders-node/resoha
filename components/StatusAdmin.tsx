'use client';
import { useCallback, useEffect, useState } from 'react';
import AdminModal from './AdminModal';
import EmptyState from './EmptyState';
import Icon from './Icon';
import RowActions from './RowActions';
import Select from './Select';
import { ask } from './Confirm';
import { SkRows } from './Skeleton';
import { toast } from './Toaster';
import { usePaged } from './usePaged';
import {
  IMPACT_LABEL, IMPACTS, INCIDENT_STATES, STATE_LABEL, type Impact, type Incident, type IncidentState,
} from '@/lib/statusShared';

type Draft = {
  id: number | null; title: string; message: string; impact: Impact; state: IncidentState;
  services: string[]; startedAt: string; resolvedAt: string;
};
type Filter = '' | 'open' | 'resolved' | 'scheduled';

/** ISO ↔ значение datetime-local во времени браузера админа */
const toLocal = (iso: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
const fromLocal = (v: string) => (v ? new Date(v).toISOString() : '');
const fmt = (iso: string) => new Date(iso).toLocaleString('en-US', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const PILL: Record<IncidentState, string> = {
  investigating: 'pill--bad', identified: 'pill--warn', monitoring: 'pill--info', resolved: 'pill--on', scheduled: 'pill--off',
};
const isOpen = (i: Incident) => i.state !== 'resolved' && i.state !== 'scheduled';

/**
 * Admin → Status: инциденты и плановые работы для публичной страницы /status.
 * Сами проверки сайта идут автоматически (миграция 0114); здесь — то, что люди должны прочитать словами.
 */
export default function StatusAdmin() {
  const [list, setList] = useState<Incident[] | null>(null);
  const [services, setServices] = useState<{ key: string; name: string }[]>([]);
  const [err, setErr] = useState('');
  const [filter, setFilter] = useState<Filter>('');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => {
    fetch('/api/admin/status', { cache: 'no-store' })
      .then(async (r) => ({ ok: r.ok, d: await r.json().catch(() => ({})) }))
      .then(({ ok, d }) => { if (!ok) setErr(d.error ?? 'Could not load'); setList(d.incidents ?? []); setServices(d.services ?? []); })
      .catch(() => setList([]));
  }, []);
  useEffect(() => { load(); }, [load]);

  const fresh = (scheduled = false): Draft => ({
    id: null, title: '', message: '', impact: scheduled ? 'maintenance' : 'minor', state: scheduled ? 'scheduled' : 'investigating',
    services: [], startedAt: toLocal(new Date().toISOString()), resolvedAt: '',
  });

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!draft) return;
    setSaving(true);
    const body = { ...draft, startedAt: fromLocal(draft.startedAt), resolvedAt: fromLocal(draft.resolvedAt) };
    const res = await fetch(draft.id ? `/api/admin/status/${draft.id}` : '/api/admin/status', {
      method: draft.id ? 'PATCH' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    const d = await res.json().catch(() => ({}));
    setSaving(false);
    if (!res.ok) return toast(d.error ?? 'Could not save');
    toast(draft.id ? 'Saved — the status page is updated' : 'Posted on the status page');
    setDraft(null);
    load();
  }

  async function resolve(i: Incident) {
    const res = await fetch(`/api/admin/status/${i.id}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...i, state: 'resolved', resolvedAt: new Date().toISOString() }),
    });
    if (!res.ok) return toast('Could not save');
    toast('Marked as resolved');
    load();
  }

  async function remove(i: Incident) {
    if (!await ask(`Delete “${i.title}”? It disappears from the status page history.`, { ok: 'Delete', danger: true })) return;
    const res = await fetch(`/api/admin/status/${i.id}`, { method: 'DELETE' });
    if (!res.ok) return toast('Could not delete');
    toast('Deleted');
    load();
  }

  const all = list ?? [];
  const shown = all.filter((i) => !filter || (filter === 'open' ? isOpen(i) : i.state === filter));
  const pg = usePaged(shown, filter);
  const count = (f: Filter) => all.filter((i) => !f || (f === 'open' ? isOpen(i) : i.state === f)).length;
  const names = new Map(services.map((s) => [s.key, s.name]));
  const edit = (i: Incident) => setDraft({
    id: i.id, title: i.title, message: i.message, impact: i.impact, state: i.state, services: i.services,
    startedAt: toLocal(i.startedAt), resolvedAt: toLocal(i.resolvedAt),
  });

  return (
    <div className="panel">
      <div className="fgroup__head st-adm__head">
        <p className="small muted">
          Checks of the site run by themselves every 5 minutes. Post here what people should read in words: an outage, a fix,
          or planned maintenance. Everything appears on the public <a className="link-under" href="/status" target="_blank" rel="noreferrer">status page</a>.
        </p>
        <span className="st-adm__acts">
          <button type="button" className="btn btn--ghost" onClick={() => setDraft(fresh(true))}>Plan maintenance</button>
          <button type="button" className="btn btn--primary" onClick={() => setDraft(fresh())}><Icon name="plus" size={16} /> Report incident</button>
        </span>
      </div>

      {draft && (
        <AdminModal title={draft.id ? 'Edit incident' : draft.state === 'scheduled' ? 'Plan maintenance' : 'Report incident'}
          sub="Shown on hogarli.com/status" onClose={() => setDraft(null)}>
          <form className="form-grid" onSubmit={save}>
            <div className="field full"><label>Title</label>
              <input className="input" required minLength={3} maxLength={160} value={draft.title}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })} placeholder="Photos load slowly" /></div>
            <div className="field"><label>Impact</label>
              <Select className="input" value={draft.impact} onChange={(e) => setDraft({ ...draft, impact: e.target.value as Impact })}>
                {IMPACTS.map((k) => <option key={k} value={k}>{IMPACT_LABEL[k]}</option>)}
              </Select></div>
            <div className="field"><label>State</label>
              <Select className="input" value={draft.state} onChange={(e) => setDraft({ ...draft, state: e.target.value as IncidentState })}>
                {INCIDENT_STATES.map((k) => <option key={k} value={k}>{STATE_LABEL[k]}</option>)}
              </Select></div>
            <div className="field full"><label>What happened and what we are doing (optional)</label>
              <textarea className="input" maxLength={4000} value={draft.message}
                onChange={(e) => setDraft({ ...draft, message: e.target.value })}
                placeholder="Some photos do not load. We found the cause and are rolling out a fix." /></div>
            {services.length > 0 && (
              <div className="field full"><label>Affected systems</label>
                <div className="chip-row">
                  {services.map((s) => {
                    const on = draft.services.includes(s.key);
                    return (
                      <button key={s.key} type="button" className={`chip-btn ${on ? 'is-on' : ''}`} aria-pressed={on}
                        onClick={() => setDraft({ ...draft, services: on ? draft.services.filter((k) => k !== s.key) : [...draft.services, s.key] })}>
                        {s.name}
                      </button>
                    );
                  })}
                </div></div>
            )}
            <div className="field"><label>{draft.state === 'scheduled' ? 'Starts (your time)' : 'Started (your time)'}</label>
              <input className="input" type="datetime-local" required value={draft.startedAt}
                onChange={(e) => setDraft({ ...draft, startedAt: e.target.value })} /></div>
            {draft.state === 'resolved' && (
              <div className="field"><label>Resolved (empty — now)</label>
                <input className="input" type="datetime-local" value={draft.resolvedAt}
                  onChange={(e) => setDraft({ ...draft, resolvedAt: e.target.value })} /></div>
            )}
            <div className="full adm-modal__foot">
              <button type="button" className="link-under" onClick={() => setDraft(null)}>Cancel</button>
              <button className="btn btn--primary" disabled={saving}>{saving ? 'Saving…' : draft.id ? 'Save' : 'Post'}</button>
            </div>
          </form>
        </AdminModal>
      )}

      <div className="crm-tabs adm-tabs" role="tablist">
        {([['', 'All'], ['open', 'Open'], ['scheduled', 'Planned'], ['resolved', 'Resolved']] as [Filter, string][]).map(([f, label]) => (
          <button key={f || 'all'} type="button" role="tab" aria-selected={filter === f}
            className={`crm-tab ${filter === f ? 'is-on' : ''}`} onClick={() => setFilter(f)}>
            {label} <span className="crm-tab__n">{count(f)}</span>
          </button>
        ))}
      </div>

      {err && <p className="err-text">{err}</p>}
      {list === null ? <SkRows n={4} title={false} /> : shown.length === 0 ? (
        <EmptyState icon={<Icon name="check" size={28} />} title="Nothing here"
          text={filter ? 'No incidents in this tab.' : 'No incidents yet. The status page shows “All systems operational” while checks pass.'} />
      ) : (
        <>
          <table className="table adm-table">
            <thead><tr><th>Incident</th><th>State</th><th className="adm-col">Systems</th><th>Started</th><th /></tr></thead>
            <tbody>
              {pg.rows.map((i) => (
                <tr key={i.id}>
                  <td data-label="Incident">
                    <button type="button" className="linkbtn adm-obj__name tbl-title" title={i.title} onClick={() => edit(i)}>{i.title}</button>
                    <div className="tiny muted">{IMPACT_LABEL[i.impact]}</div>
                  </td>
                  <td data-label="State" className="adm-pills"><span className={`pill ${PILL[i.state]}`}>{STATE_LABEL[i.state]}</span></td>
                  <td data-label="Systems" className="adm-col small">{i.services.map((k) => names.get(k) ?? k).join(', ') || '—'}</td>
                  <td data-label="Started" className="small adm-num">
                    {fmt(i.startedAt)}
                    {i.resolvedAt && <div className="tiny muted">until {fmt(i.resolvedAt)}</div>}
                  </td>
                  <td className="td--act">
                    <RowActions actions={[
                      { label: 'Edit', icon: 'pencil', onClick: () => edit(i) },
                      ...(i.state !== 'resolved' ? [{ label: 'Mark as resolved', icon: 'check', onClick: () => resolve(i) }] : []),
                      { label: 'Delete…', icon: 'trash', danger: true, onClick: () => remove(i) },
                    ]} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {pg.pager}
        </>
      )}
    </div>
  );
}
