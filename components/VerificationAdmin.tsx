'use client';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import ConfirmAction, { type Ask } from './ConfirmAction';
import Icon from './Icon';
import RowActions from './RowActions';
import { toast } from './Toaster';
import { fmtDate } from '@/lib/format';
import { DOC_LABELS, KIND_LABELS, type VerificationRequest, type VerifyKind } from '@/lib/verificationShared';
import { SkInline, SkRows } from './Skeleton';

type Dev = { id: string; slug: string; name: string; verified: boolean; hasOwner: boolean };

const PAGE: Record<VerifyKind, (id: string, slug?: string) => string> = {
  agent: (id) => `/agents/${id}`,
  agency: (id) => `/agency/${id}`,
  developer: (id, slug) => `/developers/${slug ?? id}`,
};

const sizeLabel = (n: number) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

/**
 * Очередь перевірки за документами: заявки ріелторів, агенцій і забудовників.
 * Схвалення ставить значок «перевірено», відмова повертає заявку з поясненням листом.
 * Нижче — значки забудовників вручну: у People та Agencies такі кнопки вже є, тут — для компаній.
 */
export default function VerificationAdmin() {
  const [queue, setQueue] = useState<VerificationRequest[]>([]);
  const [recent, setRecent] = useState<VerificationRequest[]>([]);
  const [devs, setDevs] = useState<Dev[]>([]);
  const [ready, setReady] = useState(true);
  const [busy, setBusy] = useState(true);
  const [ask, setAsk] = useState<Ask | null>(null);
  const [devQ, setDevQ] = useState('');
  const [devState, setDevState] = useState<'all' | 'verified' | 'unverified'>('all');
  const [devPage, setDevPage] = useState(1);

  const load = useCallback(async () => {
    setBusy(true);
    const d = await fetch('/api/admin/verification').then((r) => r.json()).catch(() => ({}));
    setQueue(d.queue ?? []);
    setRecent(d.recent ?? []);
    setDevs(d.developers ?? []);
    setReady(d.ready !== false);
    setBusy(false);
  }, []);
  useEffect(() => { load(); }, [load]);

  async function act(body: Record<string, unknown>, message: string) {
    const res = await fetch('/api/admin/verification', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    const d = await res.json().catch(() => ({}));
    toast(res.ok ? message : d.error ?? 'Not allowed');
    load();
  }

  const slugOf = useMemo(() => new Map(devs.map((d) => [d.id, d.slug])), [devs]);
  const shownDevs = useMemo(() => {
    const n = devQ.trim().toLowerCase();
    return devs.filter((d) => (!n || d.name.toLowerCase().includes(n))
      && (devState === 'all' || d.verified === (devState === 'verified')))
      .sort((a, b) => Number(b.verified) - Number(a.verified) || a.name.localeCompare(b.name));
  }, [devs, devQ, devState]);
  const DEV_PAGE = 25;
  const devPages = Math.ceil(shownDevs.length / DEV_PAGE);
  const page = Math.min(devPage, Math.max(1, devPages));

  return (
    <>
      <div className="panel">
        <div className="fgroup__head">
          <h3>Requests with documents</h3>
          <span className="muted small">{busy ? <SkInline /> : `${queue.length} waiting`}</span>
        </div>
        <p className="muted small" style={{ marginBottom: 12 }}>
          Realtors, agency owners and developers send their documents from the dashboard. Check that the name matches
          the profile and the documents are current. Approving puts the verified badge on their page, cards and listings,
          and lets a realtor’s new listings skip the moderation queue.
        </p>
        {!ready && <p className="adm-warn small">Verification requests are not set up on this database yet (migration 0075).</p>}
        {queue.length === 0 ? (
          busy ? <SkRows n={3} title={false} /> : <div className="empty"><div className="empty__ico"><Icon name="verified" size={40} /></div>
            No requests waiting</div>
        ) : (
          <table className="table adm-table">
            <thead><tr><th>Request</th><th>Documents</th><th className="adm-col">Sent</th><th /></tr></thead>
            <tbody>
              {queue.map((r) => (
                <tr key={r.id}>
                  <td data-label="Request">
                    <Link href={PAGE[r.subjectKind](r.subjectId, slugOf.get(r.subjectId))} target="_blank" className="adm-obj__name">
                      {r.subjectName || 'Profile'}
                    </Link>
                    <div className="tiny muted">
                      {KIND_LABELS[r.subjectKind]} · by {r.requesterName || 'account'}{r.requesterEmail && ` · ${r.requesterEmail}`}
                    </div>
                    {r.note && <div className="small muted adm-msg"><span>“{r.note}”</span></div>}
                  </td>
                  <td data-label="Documents">
                    <div className="verify-docs">
                      {r.documents.map((d) => (
                        d.url ? (
                          <a key={d.path} href={d.url} target="_blank" rel="noopener noreferrer" title={d.name}>
                            <Icon name="deed" size={15} /> <span>{DOC_LABELS[d.kind] ?? 'Document'} · {sizeLabel(d.size)}</span>
                          </a>
                        ) : (
                          <span key={d.path} className="pill pill--warn">{d.name}: file missing</span>
                        )
                      ))}
                    </div>
                  </td>
                  <td data-label="Sent" className="adm-col small adm-num">{fmtDate(r.createdAt)}</td>
                  <td className="td--act">
                    <RowActions actions={[
                      {
                        label: 'Verify…', icon: 'check',
                        onClick: () => setAsk({
                          title: `Verify ${r.subjectName}?`,
                          text: 'The verified badge appears on their profile right away. Your note, if any, goes into the log.',
                          confirmLabel: 'Verify',
                          onConfirm: (note) => act({ kind: 'request', id: r.id, decision: 'approved', note }, `${r.subjectName} verified`),
                        }),
                      },
                      {
                        label: 'Send back…', icon: 'close',
                        onClick: () => setAsk({
                          title: 'Send back to the applicant?',
                          text: 'They get your note by email and see it in their dashboard, then can send documents again.',
                          confirmLabel: 'Send back',
                          reasonRequired: true,
                          onConfirm: (note) => act({ kind: 'request', id: r.id, decision: 'rejected', note }, 'Sent back with your note'),
                        }),
                      },
                    ]} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {recent.length > 0 && (
        <div className="panel">
          <div className="fgroup__head"><h3>Recent decisions</h3></div>
          <table className="table adm-table">
            <thead><tr><th>Profile</th><th>Decision</th><th className="adm-col">Note</th><th>Date</th></tr></thead>
            <tbody>
              {recent.map((r) => (
                <tr key={r.id}>
                  <td data-label="Profile">
                    <Link href={PAGE[r.subjectKind](r.subjectId, slugOf.get(r.subjectId))} target="_blank" className="adm-obj__name">{r.subjectName}</Link>
                    <div className="tiny muted">{KIND_LABELS[r.subjectKind]}</div>
                  </td>
                  <td data-label="Decision" className="adm-pills">
                    <span className={`pill ${r.status === 'approved' ? 'pill--on' : 'pill--warn'}`}>{r.status === 'approved' ? 'Verified' : 'Sent back'}</span>
                  </td>
                  <td data-label="Note" className="adm-col adm-msg small muted"><span>{r.adminNote ? `“${r.adminNote}”` : '—'}</span></td>
                  <td data-label="Date" className="small adm-num">{r.reviewedAt ? fmtDate(r.reviewedAt) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="panel">
        <div className="fgroup__head">
          <h3>Developer badges</h3>
          <span className="muted small">{devs.filter((d) => d.verified).length} of {devs.length} verified</span>
        </div>
        <p className="muted small" style={{ marginBottom: 12 }}>
          Remove a badge when a company’s documents lapse, or set it by hand for a company you checked offline.
          Realtors and agencies have the same buttons in People and Agencies.
        </p>
        <div className="crm-tabs adm-tabs" role="tablist">
          {([['all', 'All', devs.length], ['unverified', 'Unverified', devs.filter((d) => !d.verified).length],
            ['verified', 'Verified', devs.filter((d) => d.verified).length]] as const).map(([v, label, n]) => (
            <button key={v} type="button" role="tab" aria-selected={devState === v}
              className={`crm-tab ${devState === v ? 'is-on' : ''} ${n === 0 ? 'is-zero' : ''}`}
              onClick={() => { setDevState(v); setDevPage(1); }}>
              {label} <span className="crm-tab__n">{n}</span>
            </button>
          ))}
        </div>
        <div className="adm-bar">
          <div className="dash-filters__search adm-search">
            <Icon name="search" size={16} />
            <input className="input" type="search" value={devQ} placeholder="Find a developer"
              onChange={(e) => { setDevQ(e.target.value); setDevPage(1); }} />
          </div>
        </div>
        {shownDevs.length === 0 ? <p className="muted small">Nothing matches this search.</p> : (
          <table className="table adm-table">
            <thead><tr><th>Developer</th><th>Owner account</th><th>Status</th><th /></tr></thead>
            <tbody>
              {shownDevs.slice((page - 1) * DEV_PAGE, page * DEV_PAGE).map((d) => (
                <tr key={d.id}>
                  <td data-label="Developer">
                    <Link href={`/developers/${d.slug}`} target="_blank" className="adm-obj__name">
                      {d.name}{d.verified && <Icon name="verified" size={16} className="ico adm-verified" aria-hidden={false} role="img" aria-label="Verified" />}
                    </Link>
                  </td>
                  <td data-label="Owner account" className="small muted">{d.hasOwner ? 'Claimed' : 'No owner account'}</td>
                  <td data-label="Status">
                    <span className={`pill ${d.verified ? 'pill--on' : 'pill--off'}`}>{d.verified ? 'Verified' : 'Unverified'}</span>
                  </td>
                  <td className="td--act">
                    <RowActions actions={[
                      { label: 'Open developer page', icon: 'eye', href: `/developers/${d.slug}`, onClick: () => {} },
                      {
                        label: d.verified ? 'Remove the badge…' : 'Verify…', icon: 'verified', on: d.verified,
                        onClick: () => setAsk({
                          title: d.verified ? `Remove the badge from ${d.name}?` : `Verify ${d.name}?`,
                          text: d.verified ? undefined : 'Confirm the company registration and representative ID have been checked.',
                          confirmLabel: d.verified ? 'Unverify' : 'Verify',
                          danger: d.verified,
                          onConfirm: (reason) => act({ kind: 'developer', id: d.id, verified: !d.verified, reason },
                            d.verified ? 'Badge removed' : `${d.name} verified`),
                        }),
                      },
                    ]} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {devPages > 1 && (
          <nav className="pager" aria-label="Pages">
            <button type="button" className="pager__btn" disabled={page === 1} aria-label="Previous page" onClick={() => setDevPage(page - 1)}>‹</button>
            <span className="small muted">Page {page} of {devPages}</span>
            <button type="button" className="pager__btn" disabled={page === devPages} aria-label="Next page" onClick={() => setDevPage(page + 1)}>›</button>
          </nav>
        )}
      </div>

      <ConfirmAction ask={ask} onClose={() => setAsk(null)} />
    </>
  );
}
