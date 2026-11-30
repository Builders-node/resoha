'use client';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import ConfirmAction, { type Ask } from './ConfirmAction';
import Icon from './Icon';
import RowActions from './RowActions';
import Photo from './Photo';
import { toast } from './Toaster';
import { DEAL_LABELS, fmtDate, fmtPrice } from '@/lib/format';
import type { Listing, ListingReport, ReportReason } from '@/lib/types';
import { SkInline, SkRows } from './Skeleton';
import { usePaged } from './usePaged';

export const REASON_LABELS: Record<ReportReason, string> = {
  sold: 'Already sold or rented',
  wrong_price: 'Wrong price',
  wrong_info: 'Wrong details or location',
  photos: 'Photos don’t match',
  scam: 'Looks like a scam',
  duplicate: 'Duplicate listing',
  other: 'Something else',
};

/**
 * Модерація в адмінці: нові оголошення неперевірених ріелторів і можливі дублі —
 * схвалити чи повернути з поясненням; скарги покупців — закрити, відхилити або зняти обʼєкт.
 */
export default function ModerationAdmin() {
  const [queue, setQueue] = useState<Listing[]>([]);
  const [originals, setOriginals] = useState<Listing[]>([]);
  const [reports, setReports] = useState<ListingReport[]>([]);
  const [showAll, setShowAll] = useState(false);
  const [busy, setBusy] = useState(true);
  const [ask, setAsk] = useState<Ask | null>(null);

  const load = useCallback(async () => {
    setBusy(true);
    const d = await fetch('/api/admin/moderation').then((r) => r.json()).catch(() => ({}));
    setQueue(d.queue ?? []);
    setOriginals(d.originals ?? []);
    setReports(d.reports ?? []);
    setBusy(false);
  }, []);
  useEffect(() => { load(); }, [load]);

  async function act(body: Record<string, unknown>, message: string) {
    const res = await fetch('/api/admin/moderation', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    const d = await res.json().catch(() => ({}));
    toast(res.ok ? message : d.error ?? 'Not allowed');
    load();
  }

  const original = useMemo(() => new Map(originals.map((l) => [l.id, l])), [originals]);
  const openReports = reports.filter((r) => r.status === 'open');
  const shownReports = showAll ? reports : openReports;
  const pgQueue = usePaged(queue);
  const pgReports = usePaged(shownReports, String(showAll));

  return (
    <>
      <div className="panel">
        <div className="fgroup__head">
          <h3>Listings waiting for review</h3>
          <span className="muted small">{busy ? <SkInline /> : `${queue.length} waiting`}</span>
        </div>
        <p className="muted small" style={{ marginBottom: 12 }}>
          Verified realtors publish straight away. Listings from everyone else, and anything that looks like a copy
          of an existing listing, wait here. Buyers don’t see them until you approve.
        </p>
        {queue.length === 0 ? (
          busy ? <SkRows n={3} title={false} /> : <div className="empty"><div className="empty__ico"><Icon name="check" size={40} /></div>
            Nothing to review</div>
        ) : (
          <>
            <table className="table adm-table">
            <thead><tr><th>Listing</th><th>Price</th><th className="adm-col">Sent</th><th /></tr></thead>
            <tbody>
              {pgQueue.rows.map((l) => {
                const dup = l.duplicateOf ? original.get(l.duplicateOf) : null;
                return (
                  <tr key={l.id}>
                    <td data-label="Listing">
                      <div className="adm-obj">
                        <Photo className="thumb adm-thumb" src={l.photos[0]} label="" />
                        <div>
                          <Link href={`/listings/${l.id}`} target="_blank" className="adm-obj__name">{l.title}</Link>
                          <div className="tiny muted">{DEAL_LABELS[l.deal]} · {l.neighborhood} · {l.photos.length} photos</div>
                          {l.duplicateOf && (
                            <div className="small mod-dup">
                              <Icon name="flag" size={14} /> Looks like a duplicate of{' '}
                              <Link href={`/listings/${l.duplicateOf}`} target="_blank" className="link-accent">
                                {dup ? `${dup.title} · ${fmtPrice(dup.price, dup.deal)}` : 'another listing'}
                              </Link>
                              {dup && dup.agentId === l.agentId && ' (same realtor)'}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>
                    <td data-label="Price" className="adm-num">{fmtPrice(l.price, l.deal)}</td>
                    <td data-label="Sent" className="adm-col small adm-num">{fmtDate(l.updatedAt)}</td>
                    <td className="td--act">
                      <RowActions actions={[
                        { label: 'Approve', icon: 'check', onClick: () => act({ kind: 'review', id: l.id, decision: 'approved' }, 'Approved — the listing is live') },
                        {
                          label: 'Send back…', icon: 'close',
                          onClick: () => setAsk({
                            title: 'Send back to the realtor?',
                            text: 'The listing stays hidden. Your note goes to the realtor by email and appears next to the listing in their dashboard.',
                            confirmLabel: 'Send back',
                            reasonRequired: true,
                            onConfirm: (note) => act({ kind: 'review', id: l.id, decision: 'rejected', note }, 'Sent back to the realtor'),
                          }),
                        },
                      ]} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {pgQueue.pager}
          </>
        )}
      </div>

      <div className="panel">
        <div className="fgroup__head">
          <h3>Reports from buyers</h3>
          <span className="muted small">
            {busy ? <SkInline /> : `${openReports.length} open`}
            {reports.length > openReports.length && (
              <> · <button type="button" className="link-btn" onClick={() => setShowAll((v) => !v)}>
                {showAll ? 'Open only' : `Show all ${reports.length}`}</button></>
            )}
          </span>
        </div>
        {shownReports.length === 0 ? (
          busy ? <SkRows n={3} title={false} /> : <div className="empty"><div className="empty__ico"><Icon name="flag" size={40} /></div>
            No open reports</div>
        ) : (
          <>
            <table className="table adm-table">
            <thead><tr><th>Listing</th><th>Reason</th><th className="adm-col">Message</th><th>Date</th><th /></tr></thead>
            <tbody>
              {pgReports.rows.map((r) => (
                <tr key={r.id}>
                  <td data-label="Listing">
                    <Link href={`/listings/${r.listingId}`} target="_blank" className="adm-obj__name">{r.listingTitle || 'Listing'}</Link>
                    <div className="tiny muted">{r.email || 'No email'}{r.status !== 'open' && ` · ${r.status}`}</div>
                  </td>
                  <td data-label="Reason" className="adm-pills">
                    <span className={`pill ${r.reason === 'scam' ? 'pill--warn' : 'pill--off'}`}>{REASON_LABELS[r.reason] ?? r.reason}</span>
                    {!r.listingActive && <span className="pill pill--off">Hidden</span>}
                  </td>
                  <td data-label="Message" className="adm-col adm-msg small muted"><span>{r.message ? `“${r.message}”` : '—'}</span></td>
                  <td data-label="Date" className="small adm-num">{fmtDate(r.createdAt)}</td>
                  <td className="td--act">
            <RowActions label="More report actions" actions={r.status === 'open' ? [
              { label: 'Mark resolved', icon: 'check', onClick: () => act({ kind: 'report', id: r.id, status: 'resolved', targetName: r.listingTitle }, 'Report closed') },
              { label: 'Dismiss', icon: 'close', onClick: () => act({ kind: 'report', id: r.id, status: 'dismissed', targetName: r.listingTitle }, 'Report dismissed') },
              ...(r.listingActive ? [{
                label: 'Hide listing…', icon: 'lock', danger: true,
                onClick: () => setAsk({
                  title: 'Hide this listing?',
                  text: 'It drops out of search and its page stops opening for buyers. The realtor can see it in their dashboard.',
                  confirmLabel: 'Hide listing',
                  danger: true,
                  reasonRequired: true,
                  onConfirm: (reason) => act({ kind: 'report', id: r.id, status: 'resolved', hideListing: true, reason, targetName: r.listingTitle }, 'Listing hidden, report closed'),
                }),
              }] : []),
            ] : [
              { label: 'Reopen', icon: 'flag', onClick: () => act({ kind: 'report', id: r.id, status: 'open', targetName: r.listingTitle }, 'Report reopened') },
            ]} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {pgReports.pager}
          </>
        )}
      </div>

      <ConfirmAction ask={ask} onClose={() => setAsk(null)} />
    </>
  );
}
