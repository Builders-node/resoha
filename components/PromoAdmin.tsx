'use client';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import Icon from './Icon';
import AdminModal from './AdminModal';
import { StatusPill, ctr, targetHref } from './PromotePanel';
import { toast } from './Toaster';
import { fmtDate, fmtNumber } from '@/lib/format';
import {
  KIND_LABEL, PROMO_KINDS, PROMO_PRODUCTS, PROMO_PRODUCT_KEYS, fmtMoney, isLive,
  type PromoCampaign, type PromoEffect, type PromoKind, type PromoPackage, type PromoProduct,
} from '@/lib/promoShared';
import { EffectCell } from './PromoExtras';
import { SkRows } from './Skeleton';
import { usePaged } from './usePaged';
import { ask } from './Confirm';

type Filter = 'all' | 'pending' | 'live' | 'ended' | 'cancelled';
const FILTERS: { v: Filter; label: string }[] = [
  { v: 'all', label: 'All' }, { v: 'pending', label: 'Awaiting payment' }, { v: 'live', label: 'Live' },
  { v: 'ended', label: 'Ended' }, { v: 'cancelled', label: 'Cancelled' },
];
const PAYMENTS: Record<string, string> = {
  paypal: 'Payments by PayPal (live).',
  'paypal-test': 'Payments by PayPal sandbox — no real money is charged.',
  stripe: 'Card payments by Stripe (live).',
  'stripe-test': 'Card payments by Stripe in test mode — no real money is charged.',
  manual: 'Online payments are not connected: requests wait here until you mark them paid.',
};

/** Вкладка адмінки Promotions: виручка, усі кампанії з діями і ціни пакетів. */
export default function PromoAdmin() {
  const [campaigns, setCampaigns] = useState<PromoCampaign[]>([]);
  const [packages, setPackages] = useState<PromoPackage[]>([]);
  const [effects, setEffects] = useState<Record<string, PromoEffect>>({});
  const [payments, setPayments] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(true);
  const [filter, setFilter] = useState<Filter>('all');
  const [q, setQ] = useState('');
  const [now] = useState(() => Date.now());

  const load = useCallback(async () => {
    const res = await fetch('/api/admin/promo');
    const d = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) { setError(d.unavailable ? 'Run migration 0046 to turn on promotions.' : d.error ?? 'Could not load'); return; }
    setCampaigns(d.campaigns ?? []); setPackages(d.packages ?? []); setPayments(d.payments ?? ''); setEffects(d.effects ?? {});
  }, []);
  useEffect(() => { load(); }, [load]);

  async function post(body: object, ok: string) {
    const res = await fetch('/api/admin/promo', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    const d = await res.json().catch(() => ({}));
    toast(res.ok ? ok : d.error ?? 'Not allowed');
    load();
    return res.ok;
  }

  /** Зберегти кілька пакетів однієї групи: один тост і одне перезавантаження на все. */
  async function savePackages(list: PkgInput[]) {
    let error = '';
    for (const body of list) {
      const res = await fetch('/api/admin/promo', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'package', ...body }),
      });
      if (!res.ok) { error = (await res.json().catch(() => ({}))).error ?? 'Not allowed'; break; }
    }
    toast(error || (list.length > 1 ? 'Prices saved' : 'Price saved'));
    await load();
    return !error;
  }

  const stats = useMemo(() => {
    const month = now - 30 * 86400000;
    // виручка — за вирахуванням повернень
    const paid = campaigns.filter((c) => c.paidAt);
    const net = (c: PromoCampaign) => c.priceCents - (c.refundedAt ? c.refundCents || c.priceCents : 0);
    return {
      revenue: paid.reduce((s, c) => s + net(c), 0),
      month: paid.filter((c) => c.paidAt && new Date(c.paidAt).getTime() >= month).reduce((s, c) => s + net(c), 0),
      live: campaigns.filter((c) => isLive(c)).length,
      pending: campaigns.filter((c) => c.status === 'pending').length,
    };
  }, [campaigns, now]);

  const shown = campaigns.filter((c) => {
    if (filter === 'live' && !isLive(c)) return false;
    if (filter !== 'all' && filter !== 'live' && c.status !== filter) return false;
    const needle = q.trim().toLowerCase();
    return !needle || [c.targetName, c.ownerName].some((h) => (h ?? '').toLowerCase().includes(needle));
  });

  const pg = usePaged(shown, `${filter}|${q}`);

  if (error) return <div className="panel"><p className="muted">{error}</p></div>;

  return (
    <>
      <div className="stats">
        <div className="stat"><span className="muted small">Revenue, all time</span><b>{fmtMoney(stats.revenue)}</b></div>
        <div className="stat"><span className="muted small">Last 30 days</span><b>{fmtMoney(stats.month)}</b></div>
        <div className="stat"><span className="muted small">Live now</span><b>{stats.live}</b></div>
        <div className="stat"><span className="muted small">Awaiting payment</span><b>{stats.pending}</b></div>
      </div>

      <div className="panel">
        <div className="fgroup__head">
          <h3>Campaigns</h3>
          <input className="input" style={{ maxWidth: 260 }} placeholder="Search item or owner" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        {payments && <p className="tiny muted" style={{ margin: '4px 0 12px' }}>{PAYMENTS[payments]}</p>}
        <div className="crm-tabs adm-tabs" role="tablist">
          {FILTERS.map((f) => (
            <button key={f.v} type="button" role="tab" aria-selected={filter === f.v} className={`crm-tab ${filter === f.v ? 'is-on' : ''}`} onClick={() => setFilter(f.v)}>{f.label}</button>
          ))}
        </div>

        {shown.length === 0 ? (
          busy ? <SkRows n={3} title={false} /> : <p className="muted small">No campaigns here yet.</p>
        ) : (
          <div className="promo__table">
            <table className="table">
              <thead><tr><th>Item</th><th>Owner</th><th>Period</th><th>Status</th><th>Impr.</th><th>Visits</th><th>CTR</th><th>Before → during</th><th>Price</th><th></th></tr></thead>
              <tbody>
                {pg.rows.map((c) => {
                  const href = targetHref(c.kind, c.targetId);
                  return (
                    <tr key={c.id}>
                      <td>
                        <div className="tiny muted">
                          {PROMO_PRODUCTS[c.product].label} · {KIND_LABEL[c.kind]}{PROMO_PRODUCTS[c.product].once ? '' : ` · ${c.days} days`}
                        </div>
                        {href ? <Link href={href}>{c.targetName || '—'}</Link> : c.targetName || '—'}
                      </td>
                      <td className="small" data-label="Owner">{c.ownerName ?? '—'}</td>
                      <td className="small" data-label="Period">
                        {c.startsAt && c.endsAt ? `${fmtDate(c.startsAt)} – ${fmtDate(c.endsAt)}` : `requested ${fmtDate(c.createdAt)}`}
                      </td>
                      <td data-label="Status"><StatusPill c={c} />{c.payMethod && <div className="tiny muted">{c.payMethod === 'stripe' ? 'Stripe' : c.payMethod === 'paypal' ? 'PayPal' : c.payMethod === 'plan' ? 'Plan' : 'Manual'}</div>}</td>
                      <td data-label="Impressions">{fmtNumber(c.impressions)}</td>
                      <td data-label="Visits">{fmtNumber(c.clicks)}</td>
                      <td data-label="CTR">{ctr(c)}</td>
                      <td data-label="Before → during"><EffectCell e={effects[c.id]} /></td>
                      <td data-label="Price">
                        {fmtMoney(c.priceCents, c.currency)}
                        {c.refundedAt && <div className="tiny promo-refunded">−{fmtMoney(c.refundCents || c.priceCents, c.currency)}</div>}
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        {c.status === 'pending' && (
                          <button type="button" className="btn btn--sm btn--ghost btn--icon" title="Mark paid and start"
                            aria-label={`Mark paid: ${c.targetName}`}
                            onClick={async () => await ask(`Mark “${c.targetName}” as paid (${fmtMoney(c.priceCents, c.currency)}) and start it now?`)
                              && post({ action: 'activate', id: c.id }, 'Campaign started')}>
                            <Icon name="check" size={16} />
                          </button>
                        )}
                        {c.paidAt && !c.refundedAt && c.payMethod !== 'plan' && (c.status === 'active' || c.status === 'ended') && (
                          <button type="button" className="btn btn--sm btn--ghost btn--icon" title="Refund and stop"
                            aria-label={`Refund: ${c.targetName}`}
                            onClick={async () => await ask(c.payMethod === 'stripe'
                              ? `Refund ${fmtMoney(c.priceCents, c.currency)} to the card through Stripe and stop “${c.targetName}”?`
                              : c.payMethod === 'paypal'
                              ? `Refund ${fmtMoney(c.priceCents, c.currency)} through PayPal and stop “${c.targetName}”?`
                              : `Mark ${fmtMoney(c.priceCents, c.currency)} as refunded and stop “${c.targetName}”? Return the money the way it was paid.`)
                              && post({ action: 'refund', id: c.id }, 'Refunded — the campaign is stopped')}>
                            <Icon name="wallet" size={16} />
                          </button>
                        )}
                        {(c.status === 'pending' || c.status === 'active') && (
                          <button type="button" className="btn btn--sm btn--ghost btn--icon" title="Cancel campaign"
                            aria-label={`Cancel: ${c.targetName}`}
                            onClick={async () => await ask(c.status === 'active'
                              ? `Stop “${c.targetName}” now without a refund?`
                              : `Cancel the request for “${c.targetName}”?`)
                              && post({ action: 'cancel', id: c.id }, 'Campaign cancelled')}>
                            <Icon name="trash" size={16} />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {pg.pager}
          </div>
        )}
      </div>

      <div className="panel">
        <h3 style={{ marginBottom: 4 }}>Prices</h3>
        <p className="muted small" style={{ marginBottom: 14 }}>
          What agents see on the Promote tab. Changes apply to new purchases only.
        </p>
        <div className="promo__prices">
          {PROMO_KINDS.flatMap((k) => PROMO_PRODUCT_KEYS.filter((pr) => PROMO_PRODUCTS[pr].kinds.includes(k)).map((pr) => (
            <PriceGroup key={`${k}:${pr}`} kind={k} product={pr} packages={packages.filter((p) => p.kind === k && p.product === pr)}
              onSave={savePackages} />
          )))}
        </div>
      </div>
    </>
  );
}

type PkgInput = { id?: string; kind: PromoKind; product: PromoProduct; days: number; priceCents: number; active: boolean };

const toCents = (v: string) => Math.round(Number(v) * 100);

/**
 * Група цін одного продукту. За замовчуванням — лише перегляд; кнопка Edit вмикає поля,
 * Save зберігає всі зміни групи разом, Cancel скидає їх.
 */
function PriceGroup({ kind, product, packages, onSave }: {
  kind: PromoKind; product: PromoProduct; packages: PromoPackage[]; onSave: (list: PkgInput[]) => Promise<boolean>;
}) {
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [draft, setDraft] = useState<Record<string, { price: string; active: boolean }>>({});
  const [days, setDays] = useState('');
  const [price, setPrice] = useState('');
  const title = `${KIND_LABEL[kind]} · ${PROMO_PRODUCTS[product].label}`;

  function start() {
    setDraft(Object.fromEntries(packages.map((p) => [p.id, { price: String(p.priceCents / 100), active: p.active }])));
    setDays(''); setPrice(''); setEditing(true);
  }
  const changes: PkgInput[] = packages.flatMap((p) => {
    const d = draft[p.id];
    if (!d || (toCents(d.price) === p.priceCents && d.active === p.active)) return [];
    return [{ id: p.id, kind, product, days: p.days, priceCents: toCents(d.price), active: d.active }];
  });
  const adding = days !== '' || price !== '';
  const addOk = !adding || (Number(days) >= 1 && Number(days) <= 365 && price !== '' && Number(price) >= 0);
  const pricesOk = packages.every((p) => !draft[p.id] || (draft[p.id].price !== '' && Number(draft[p.id].price) >= 0));
  const dirty = changes.length > 0 || adding;

  async function save() {
    const list = adding ? [...changes, { kind, product, days: Number(days), priceCents: toCents(price), active: true }] : changes;
    if (!list.length) { setEditing(false); return; }
    setSaving(true);
    const ok = await onSave(list);
    setSaving(false);
    if (ok) setEditing(false);
  }

  return (
    <div className="promo__group">
      <div className="promo__grouphead">
        <b>{title}</b>
        <button type="button" className="btn btn--sm btn--ghost btn--icon" onClick={start} title="Edit prices" aria-label={`Edit ${title} prices`}>
          <Icon name="pencil" size={16} />
        </button>
      </div>

      {(packages.length ? packages.map((p) => (
        <div key={p.id} className={`promo__view ${p.active ? '' : 'is-off'}`}>
          <span className="promo__rowdays">{p.days} {p.days === 1 ? 'day' : 'days'}</span>
          {!p.active && <span className="pill pill--off">Hidden</span>}
          <b>{fmtMoney(p.priceCents)}</b>
        </div>
      )) : <p className="muted small">No packages yet.</p>)}

      {editing && (
        <AdminModal title={`${title} prices`} onClose={() => !saving && setEditing(false)}>
        <form className="promo__edit" onSubmit={(e) => { e.preventDefault(); if (dirty && addOk && pricesOk) save(); }}>
          {packages.map((p) => {
            const d = draft[p.id] ?? { price: String(p.priceCents / 100), active: p.active };
            const set = (v: Partial<typeof d>) => setDraft((x) => ({ ...x, [p.id]: { ...d, ...v } }));
            return (
              <div key={p.id} className={`promo__row ${d.active ? '' : 'is-off'}`}>
                <span className="promo__rowdays">{p.days} {p.days === 1 ? 'day' : 'days'}</span>
                <input className="input" type="number" min={0} step="0.01" value={d.price} onChange={(e) => set({ price: e.target.value })}
                  aria-label={`${p.days} days price`} />
                <button type="button" className="btn btn--sm btn--ghost btn--icon" onClick={() => set({ active: !d.active })}
                  title={d.active ? 'Hide package' : 'Show package'} aria-label={d.active ? 'Hide package' : 'Show package'}>
                  <Icon name={d.active ? 'close' : 'eye'} size={16} />
                </button>
              </div>
            );
          })}
          <div className="promo__row promo__row--new">
            <input className="input" type="number" min={1} max={365} placeholder="Days" value={days} onChange={(e) => setDays(e.target.value)} aria-label={`New ${kind} package days`} />
            <input className="input" type="number" min={0} step="0.01" placeholder="Price $" value={price} onChange={(e) => setPrice(e.target.value)} aria-label={`New ${kind} package price`} />
            <span className="btn btn--sm btn--icon promo__spacer" aria-hidden />
          </div>
          <div className="adm-modal__foot">
            <button type="button" className="btn btn--ghost" onClick={() => setEditing(false)} disabled={saving}>Cancel</button>
            <button type="submit" className="btn btn--primary" disabled={!dirty || !addOk || !pricesOk || saving}>
              {saving ? 'Saving…' : 'Save'}
            </button>
          </div>
        </form>
        </AdminModal>
      )}
    </div>
  );
}
