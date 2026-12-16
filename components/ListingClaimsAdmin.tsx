'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import EmptyState from './EmptyState';
import Icon from './Icon';
import RowActions, { type RowAction } from './RowActions';
import Select from './Select';
import { SkInline, SkRows } from './Skeleton';
import { toast } from './Toaster';
import { ask } from './Confirm';
import { usePaged } from './usePaged';
import { fmtDate } from '@/lib/format';
import { CLAIM_STATUS_NAMES, CLAIM_STATUS_PILL, type AdminClaimRow, type ClaimStatus } from '@/lib/listingClaimsShared';

type Data = { ready: boolean; error?: string; items: AdminClaimRow[] };
type Filter = 'all' | 'new' | 'waiting' | 'claimed';
const FILTERS: { v: Filter; label: string; is: (s: ClaimStatus) => boolean }[] = [
  { v: 'all', label: 'All', is: () => true },
  { v: 'new', label: 'Not sent', is: (s) => s === 'new' || s === 'expired' },
  { v: 'waiting', label: 'Waiting', is: (s) => s === 'sent' || s === 'opened' },
  { v: 'claimed', label: 'Claimed', is: (s) => s === 'claimed' },
];
const key = (r: AdminClaimRow) => `${r.agencyId}|${r.email}`;
const initials = (s: string) => s.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
const linkOf = (token: string) => `${window.location.origin}/claim-listings/${token}`;

/**
 * Admin → Claims (миграция 0116): все email с импортированных объявлений, сколько объявлений за каждым
 * и что с ним уже сделали. Письмо «ваши объявления уже на Hogarli» — по одному или выбранным сразу.
 */
export default function ListingClaimsAdmin() {
  const [data, setData] = useState<Data | null>(null);
  const [filter, setFilter] = useState<Filter>('new');
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [lang, setLang] = useState<'es' | 'en'>('es');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const d = await fetch('/api/admin/listing-claims').then((r) => r.json()).catch(() => null);
    setData(d ?? { ready: false, items: [] });
  }, []);
  useEffect(() => { load(); }, [load]);

  const items = useMemo(() => data?.items ?? [], [data]);
  const shown = useMemo(() => {
    const f = FILTERS.find((x) => x.v === filter)!;
    const n = q.trim().toLowerCase();
    return items.filter((r) => f.is(r.status) && (!n || [r.agency, r.email, r.name].some((h) => h.toLowerCase().includes(n))));
  }, [items, filter, q]);
  const pg = usePaged(shown, `${filter}|${q}`);
  const sendable = (r: AdminClaimRow) => r.status !== 'claimed';
  const pickedRows = items.filter((r) => picked.has(key(r)));
  const pageKeys = pg.rows.filter(sendable).map(key);
  const allPage = pageKeys.length > 0 && pageKeys.every((k) => picked.has(k));

  function toggle(keys: string[], on: boolean) {
    setPicked((s) => { const n = new Set(s); keys.forEach((k) => (on ? n.add(k) : n.delete(k))); return n; });
  }

  async function send(rows: AdminClaimRow[]) {
    const again = rows.filter((r) => r.status === 'sent' || r.status === 'opened').length;
    const n = rows.length;
    if (!await ask(`Email ${n} ${n === 1 ? 'contact' : 'contacts'} in ${lang === 'es' ? 'Spanish' : 'English'}?`
      + (again ? ` ${again} already got an email: their old link stops working.` : ''), { ok: 'Send' })) return;
    setBusy(true);
    const res = await fetch('/api/admin/listing-claims', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'send', lang, items: rows.map((r) => ({ agencyId: r.agencyId, email: r.email, agency: r.agency })) }),
    });
    setBusy(false);
    const d = await res.json().catch(() => ({}));
    if (!res.ok) return toast(d.error ?? 'Not allowed');
    const failed = (d.failed ?? []) as { email: string; error: string }[];
    toast(failed.length ? `Sent ${d.sent} of ${n}. ${failed[0].email}: ${failed[0].error}` : `Sent ${d.sent} ${d.sent === 1 ? 'email' : 'emails'}`);
    setPicked(new Set());
    load();
  }

  async function copy(token: string) {
    try { await navigator.clipboard.writeText(linkOf(token)); toast('Link copied: send it in WhatsApp or anywhere'); }
    catch { toast(linkOf(token)); }
  }

  function actions(r: AdminClaimRow): RowAction[] {
    const list: RowAction[] = [];
    if (sendable(r)) {
      list.push({ label: r.status === 'new' ? 'Send the email' : 'Send again', icon: 'inbox', onClick: () => send([r]) });
    }
    if (r.token) list.push({ label: 'Copy the link', icon: 'copy', onClick: () => copy(r.token!) });
    list.push({ label: 'Open the agency page', icon: 'eye', href: `/agency/${r.agencyId}`, newTab: true, menu: list.length >= 2 });
    if (r.claimedBy) list.push({ label: 'Open the realtor page', icon: 'user', href: `/agents/${r.claimedBy}`, newTab: true, menu: true });
    return list;
  }

  const count = (f: (typeof FILTERS)[number]) => items.filter((r) => f.is(r.status)).length;
  const waiting = items.filter((r) => r.status !== 'claimed').reduce((s, r) => s + r.listings, 0);

  return (
    <div className="panel">
      <p className="muted small" style={{ marginBottom: 12 }}>
        Every email found on imported listings, with how many listings it can claim.
        {data ? ` ${waiting.toLocaleString('en-US')} listings are still waiting for their owner.` : ''}
        {' '}The email links to a page where they sign in with any account and the listings move to it. Agencies
        with one email (or their own email on the agency) are handed over whole; network agents, like RE/MAX,
        get only their own listings. Realtors can also claim from the agency or listing page with a code.
      </p>
      {data && !data.ready && <p className="adm-warn small">{data.error ?? 'Claims are not set up on this database yet (migration 0116).'}</p>}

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
          <input className="input" type="search" value={q} placeholder="Find by agency, name or email" onChange={(e) => setQ(e.target.value)} />
        </div>
      </div>

      {pickedRows.length > 0 && (
        <div className="bulk-bar" role="region" aria-label="Bulk actions">
          <div className="bulk-bar__row">
            <b>{pickedRows.length} selected</b>
            <Select className="input input--sm" value={lang} onChange={(e) => setLang(e.target.value as 'es' | 'en')} aria-label="Email language">
              <option value="es">Spanish email</option>
              <option value="en">English email</option>
            </Select>
            <button type="button" className="btn btn--sm btn--primary" disabled={busy} onClick={() => send(pickedRows)}>
              {busy ? 'Sending…' : `Email ${pickedRows.length}`}
            </button>
            <button type="button" className="link-under small bulk-bar__clear" onClick={() => setPicked(new Set())}>Clear selection</button>
          </div>
        </div>
      )}

      {!data ? <SkRows n={4} title={false} /> : shown.length === 0 ? (
        <EmptyState icon={<Icon name="key" size={32} />}
          title={items.length ? 'Nothing here' : 'No imported listings to claim'}
          text={items.length ? 'Try another tab or search.' : 'Listings imported with an agent email show up here.'}>
          {items.length ? <button type="button" className="btn" onClick={() => { setFilter('all'); setQ(''); }}>Clear filters</button> : null}
        </EmptyState>
      ) : (
        <table className="table adm-table">
          <thead>
            <tr>
              <th className="td--pick">
                <input type="checkbox" checked={allPage} aria-label="Select this page" title="Select this page"
                  disabled={pageKeys.length === 0} onChange={(e) => toggle(pageKeys, e.target.checked)} />
              </th>
              <th>Contact</th><th className="adm-col">Listings</th><th>Status</th><th />
            </tr>
          </thead>
          <tbody>
            {pg.rows.map((r) => (
              <tr key={key(r)} className={picked.has(key(r)) ? 'is-picked' : undefined}>
                <td className="td--pick">
                  <input type="checkbox" checked={picked.has(key(r))} disabled={!sendable(r)} aria-label={`Select ${r.email}`}
                    onChange={(e) => toggle([key(r)], e.target.checked)} />
                </td>
                <td data-label="Contact">
                  <div className="adm-obj">
                    <span className="adm-logo" style={{ background: r.brand || 'var(--dark)' }} aria-hidden>{initials(r.agency)}</span>
                    <div style={{ minWidth: 0 }}>
                      <div className="adm-obj__name tbl-title" title={r.email}>{r.email}</div>
                      <div className="tiny muted">
                        {[r.name && r.name !== r.agency ? r.name : '', r.agency, r.whole ? 'whole agency' : ''].filter(Boolean).join(' · ')}
                      </div>
                    </div>
                  </div>
                </td>
                <td data-label="Listings" className="adm-col adm-num">{r.listings.toLocaleString('en-US')}</td>
                <td data-label="Status">
                  <span className={`pill ${CLAIM_STATUS_PILL[r.status]}`}>{CLAIM_STATUS_NAMES[r.status]}</span>
                  <div className="tiny muted">
                    {r.status === 'claimed' ? `${r.claimedName || 'Account'} · ${fmtDate(r.claimedAt!)}`
                      : r.status === 'opened' ? `Opened ${fmtDate(r.openedAt!)}`
                        : r.sentAt ? `Sent ${fmtDate(r.sentAt)}` : 'No email yet'}
                  </div>
                </td>
                <td className="td--act"><RowActions actions={actions(r)} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {pg.pager}
    </div>
  );
}
