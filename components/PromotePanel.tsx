'use client';
import Link from 'next/link';
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Icon from './Icon';
import Photo from './Photo';
import { toast } from './Toaster';
import { fmtDate, fmtNumber } from '@/lib/format';
import {
  KIND_LABEL, PROMO_KINDS, PROMO_PRODUCTS, PROMO_PRODUCT_KEYS, dayRange, fmtMoney, isLive, roatanToday,
  type PromoCampaign, type PromoDay, type PromoEffect, type PromoKind, type PromoPackage, type PromoProduct, type PromoTarget,
} from '@/lib/promoShared';
import { DailyBars, EffectCell, PaymentHistory } from './PromoExtras';
import PromoPreview from './PromoPreview';
import { useT } from './LangProvider';
import { SkPanel } from './Skeleton';
import { usePaged } from './usePaged';
import { ask } from './Confirm';
import EmptyState from './EmptyState';
import AdminModal from './AdminModal';

type Payments = 'paypal' | 'paypal-test' | 'stripe' | 'stripe-test' | 'manual';
type Data = {
  packages: PromoPackage[]; campaigns: PromoCampaign[]; targets: PromoTarget[]; payments: Payments;
  effects?: Record<string, PromoEffect>;
  /** покази й переходи по днях (міграція 0062) */
  daily?: Record<string, PromoDay[]>;
};

/** Вартість одного переходу: для порівняння кампаній між собою */
const perVisit = (c: PromoCampaign) => (c.clicks ? fmtMoney(Math.round(c.priceCents / c.clicks), c.currency) : '—');

const KIND_ICON: Record<PromoKind, string> = { listing: 'home', development: 'building', building: 'layers', agency: 'briefcase' };

export function targetHref(kind: PromoKind, id: string) {
  if (kind === 'listing') return `/listings/${id}`;
  if (kind === 'agency') return `/agency/${id}`;
  if (kind === 'development') return `/developments/${id}`;
  return null;
}

export function StatusPill({ c }: { c: PromoCampaign }) {
  const t = useT();
  if (c.refundedAt) return <span className="pill pill--off">{t('Refunded')}</span>;
  if (c.status === 'pending') return <span className="badge badge--warn">{t('Awaiting payment')}</span>;
  if (c.status === 'cancelled') return <span className="pill pill--off">{t('Cancelled')}</span>;
  if (c.status === 'ended') return <span className="pill pill--off">{t('Ended')}</span>;
  return isLive(c)
    ? <span className="pill pill--on">{t('Live')}</span>
    : <span className="badge badge--ok">Starts {fmtDate(c.startsAt!)}</span>;
}

export const ctr = (c: { impressions: number; clicks: number }) =>
  c.impressions ? `${((c.clicks / c.impressions) * 100).toFixed(1)}%` : '—';

/** Що просувати одразу: кнопка «Promote» біля оголошення чи ЖК в інших вкладках кабінету */
export type PromoPick = { kind: PromoKind; id: string };

/**
 * Вкладка Promote у кабінеті: вибрати своє оголошення, ЖК, дім чи агенцію,
 * строк — і оплатити. Нижче — свої кампанії з показами й переходами.
 */
export default function PromotePanel({ pick }: { pick?: PromoPick | null }) {
  const t = useT();
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState('');
  const [kind, setKind] = useState<PromoKind>(pick?.kind ?? 'listing');
  const [pickedProduct, setProduct] = useState<PromoProduct>('featured');
  const [targetId, setTargetId] = useState(pick?.id ?? '');
  const [packageId, setPackageId] = useState('');
  const [busy, setBusy] = useState(false);
  // покупка — у модалці по кроках; з іншої вкладки («Promote» у рядку) відкривається одразу
  const [open, setOpen] = useState(Boolean(pick));
  const [step, setStep] = useState(0);
  // кампанія, чий графік по днях розгорнуто в таблиці
  const [openStats, setOpenStats] = useState('');
  const buyRef = useRef<HTMLDivElement>(null);
  // «Продовжити» з листа-нагадування: ?renew=<кампанія>, спрацьовує, коли дані прийшли
  const renewId = useRef('');

  const load = useCallback(async () => {
    const res = await fetch('/api/promo');
    const d = await res.json().catch(() => ({}));
    if (!res.ok) { setError(d.unavailable ? t('Promotions are being set up — check back soon.') : d.error ?? t('Could not load')); return; }
    setData(d);
    const r = (d as Data).campaigns.find((c) => c.id === renewId.current);
    renewId.current = '';
    if (r) renew(r, d);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- renew лише ставить стан
  }, []);

  useEffect(() => { load(); }, [load]);

  // повернення зі Stripe і посилання «просунути це» з інших місць кабінету
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const paid = sp.get('paid');
    if (paid === '1') toast(t('Payment received — your promotion is live'));
    else if (paid === 'pending') toast(t('Payment is being confirmed — the promotion turns on in a minute'));
    else if (paid === '0' || sp.get('canceled')) toast(t('Payment was not completed'));
    const k = sp.get('kind') as PromoKind | null;
    if (k && PROMO_KINDS.includes(k)) { setKind(k); setTargetId(sp.get('id') ?? ''); }
    const r = sp.get('renew');
    if (r) renewId.current = r;
    if (paid || sp.get('canceled') || k || r) {
      ['paid', 'canceled', 'kind', 'id', 'renew'].forEach((p) => sp.delete(p));
      window.history.replaceState(null, '', `${window.location.pathname}?${sp.toString()}`);
    }
  }, [t]);

  const kinds = useMemo(() => PROMO_KINDS.filter((k) => data?.targets.some((x) => x.kind === k)), [data]);
  // вкладка відкрилась на типі, якого в людини немає, — перемикаємо на перший наявний
  useEffect(() => {
    if (data && kinds.length && !kinds.includes(kind)) setKind(kinds[0]);
  }, [data, kinds, kind]);

  // активні кампанії по обʼєктах: «просувається до …» у списку вибору
  const liveUntil = useMemo(() => {
    const m = new Map<string, string>();
    for (const c of data?.campaigns ?? []) {
      if (c.status !== 'active' || !c.endsAt || PROMO_PRODUCTS[c.product].once) continue;
      const key = `${c.kind}:${c.targetId}`;
      if (!m.has(key) || c.endsAt > m.get(key)!) m.set(key, c.endsAt);
    }
    return m;
  }, [data]);

  const targets = useMemo(() => (data?.targets ?? []).filter((x) => x.kind === kind), [data, kind]);
  // види, для яких є пакети цього типу обʼєкта (до міграції 0060 — лише Featured)
  const products = useMemo(() => PROMO_PRODUCT_KEYS.filter((p) => PROMO_PRODUCTS[p].kinds.includes(kind)
    && (data?.packages ?? []).some((pk) => pk.kind === kind && pk.product === p)), [data, kind]);
  // обраний вид недоступний для цього типу — беремо перший наявний
  const product = products.includes(pickedProduct) ? pickedProduct : products[0] ?? 'featured';
  const packages = useMemo(() => (data?.packages ?? []).filter((p) => p.kind === kind && p.product === product), [data, kind, product]);
  const target = targets.find((x) => x.id === targetId) ?? null;
  const pkg = packages.find((p) => p.id === packageId) ?? null;

  // поки дані не прийшли, список порожній — не затираємо обʼєкт, переданий з іншої вкладки
  useEffect(() => {
    if (data && !targets.some((t) => t.id === targetId)) setTargetId(targets.find((t) => t.active)?.id ?? targets[0]?.id ?? '');
  }, [data, targets, targetId]);
  useEffect(() => {
    if (!packages.some((p) => p.id === packageId)) setPackageId(packages[Math.min(1, packages.length - 1)]?.id ?? '');
  }, [packages, packageId]);

  async function buy() {
    if (!target || !pkg) return;
    setBusy(true);
    const res = await fetch('/api/promo', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind, targetId: target.id, packageId: pkg.id }),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) { setBusy(false); toast(d.error ?? t('Could not start the promotion')); return; }
    if (d.checkoutUrl) { window.location.assign(d.checkoutUrl); return; }
    setBusy(false);
    toast(t('Request sent — we will contact you with payment details'));
    load();
  }

  /** Продовжити: та сама річ, той самий вид і строк — лишається натиснути «Pay» */
  function renew(c: PromoCampaign, d: Data | null = data) {
    if (!d) return;
    const same = d.packages.filter((p) => p.kind === c.kind && p.product === c.product);
    const p = same.find((x) => x.days === c.days) ?? same[0];
    setKind(c.kind); setProduct(c.product); setTargetId(c.targetId);
    if (p) setPackageId(p.id);
    setStep(2); setOpen(true);
  }

  async function cancel(c: PromoCampaign) {
    if (!await ask(t('Cancel the request for “{name}”?', { name: c.targetName }))) return;
    const res = await fetch(`/api/promo/${c.id}`, { method: 'DELETE' });
    toast(t(res.ok ? 'Request cancelled' : 'Not allowed'));
    load();
  }

  const pgCampaigns = usePaged(data?.campaigns ?? []);

  if (error) return <div className="panel"><p className="muted">{error}</p></div>;
  if (!data) return <SkPanel />;

  const { campaigns, payments } = data;
  const live = campaigns.filter((c) => isLive(c));
  const paid = campaigns.filter((c) => c.status === 'active' || c.status === 'ended');
  const totals = paid.reduce((s, c) => ({
    impressions: s.impressions + c.impressions, clicks: s.clicks + c.clicks,
    spent: s.spent + c.priceCents - (c.refundedAt ? c.refundCents : 0),
  }), { impressions: 0, clicks: 0, spent: 0 });
  const liveForTarget = target && !PROMO_PRODUCTS[product].once
    ? campaigns.filter((c) => c.kind === kind && c.product === product && c.targetId === target.id && c.status === 'active') : [];
  const effects = data.effects ?? {};
  const canRenew = (c: PromoCampaign) => (c.status === 'active' || c.status === 'ended') && !c.refundedAt
    && !PROMO_PRODUCTS[c.product].once && data.targets.some((t) => t.kind === c.kind && t.id === c.targetId)
    && data.packages.some((p) => p.kind === c.kind && p.product === c.product);
  const daily = data.daily ?? {};
  // останні 30 днів по всіх кампаніях — сумою
  const today = roatanToday();
  const last30 = dayRange(new Date(Date.parse(`${today}T00:00:00Z`) - 29 * 86400_000).toISOString().slice(0, 10), today);
  const sum30 = new Map<string, PromoDay>();
  for (const rows of Object.values(daily)) {
    for (const r of rows) {
      const s = sum30.get(r.day) ?? { day: r.day, impressions: 0, clicks: 0 };
      sum30.set(r.day, { day: r.day, impressions: s.impressions + r.impressions, clicks: s.clicks + r.clicks });
    }
  }
  const hasDaily = Object.keys(daily).length > 0;
  const until = liveForTarget.reduce<string | null>((m, c) => (!m || (c.endsAt && c.endsAt > m) ? c.endsAt : m), null);

  const stepTitles = [t('What to promote'), t('How to promote'), t(PROMO_PRODUCTS[product].once ? 'Price' : 'How long'), t(payments === 'manual' ? 'Send the request' : 'Pay')];

  return (
    <>
      {open && kinds.length > 0 && (
        <AdminModal wide title={stepTitles[step]} sub={t('Step {n} of {total}', { n: step + 1, total: 4 })} onClose={() => setOpen(false)}>
          <div className="promo-wiz">
            <div className="promo-wiz__bar" aria-hidden>{[0, 1, 2, 3].map((i) => <i key={i} className={i <= step ? 'is-on' : ''} />)}</div>
            {step === 0 && (
              <div className="promo__body">
                <div className="crm-tabs promo__kinds" role="tablist">
                  {kinds.map((k) => (
                    <button key={k} type="button" role="tab" aria-selected={kind === k}
                      className={`crm-tab with-ico ${kind === k ? 'is-on' : ''}`} onClick={() => setKind(k)}>
                      <Icon name={KIND_ICON[k]} size={16} /> {t(KIND_LABEL[k])}
                    </button>
                  ))}
                </div>
                <TargetPicker targets={targets} value={targetId} onChange={setTargetId}
                  until={(t) => liveUntil.get(`${t.kind}:${t.id}`) ?? null} />
                {until && (
                  <p className="tiny muted" style={{ marginTop: 8 }}>
                    Already promoted until {fmtDate(until)} — a new package adds its days after that.
                  </p>
                )}
              </div>
            )}
            {step === 1 && (
              <div className="promo__body">
                <div className="promo__products">
                  {products.map((p) => (
                    <button key={p} type="button" className={`promo__product ${p === product ? 'is-on' : ''}`}
                      aria-pressed={p === product} onClick={() => setProduct(p)}>
                      <span className="with-ico"><Icon name={PROMO_PRODUCTS[p].icon} size={16} /> <b>{t(PROMO_PRODUCTS[p].label)}</b></span>
                      <span className="tiny muted">{t(PROMO_PRODUCTS[p].blurb)}</span>
                    </button>
                  ))}
                </div>
                {target && <PromoPreview kind={kind} targetId={target.id} product={product} />}
              </div>
            )}
            {step === 2 && (
              <div className="promo__body">
                {packages.length === 0 ? (
                  <p className="muted small" style={{ marginTop: 8 }}>{t('No packages for this type yet.')}</p>
                ) : (
                  <div className="promo__pkgs">
                    {packages.map((p) => (
                      <button key={p.id} type="button" className={`promo__pkg ${p.id === packageId ? 'is-on' : ''}`}
                        aria-pressed={p.id === packageId} onClick={() => setPackageId(p.id)}>
                        <span className="promo__days">{PROMO_PRODUCTS[p.product].once ? t('One time') : t('{n} days', { n: p.days })}</span>
                        <span className="promo__price">{fmtMoney(p.priceCents, p.currency)}</span>
                        {!PROMO_PRODUCTS[p.product].once && (
                          <span className="tiny muted">{fmtMoney(Math.round(p.priceCents / p.days), p.currency)} / {t('day')}</span>
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
            {step === 3 && (
              <div className="promo__body">
                <div className="promo__pay">
                  <button type="button" className="btn btn--primary" disabled={!target || !pkg || busy || !target.active} onClick={buy}>
                    {busy ? t('One moment…') : payments === 'manual'
                      ? `${t('Request')} · ${pkg ? fmtMoney(pkg.priceCents, pkg.currency) : ''}`
                      : `${t('Pay')} ${pkg ? fmtMoney(pkg.priceCents, pkg.currency) : ''}`}
                  </button>
                  <span className="tiny muted">
                    {t(payments === 'manual'
                      ? 'We will contact you with payment details; the promotion starts once payment arrives.'
                      : payments.startsWith('paypal')
                        ? 'Secure payment by PayPal — with your PayPal account or a card. The promotion starts right after payment.'
                        : 'Secure card payment by Stripe. The promotion starts right after payment.')}
                  </span>
                </div>
                {payments === 'paypal-test' && (
                  <p className="tiny muted" style={{ marginTop: 8 }}>
                    {t('Test mode: pay with a PayPal sandbox account — no real money is charged.')}
                  </p>
                )}
                {payments === 'stripe-test' && (
                  <p className="tiny muted" style={{ marginTop: 8 }}>
                    {t('Test mode: pay with card 4242 4242 4242 4242, any future date and any CVC.')}
                  </p>
                )}
              </div>
            )}
          </div>
          <div className="adm-modal__foot">
            {step > 0
              ? <button type="button" className="btn btn--ghost" onClick={() => setStep(step - 1)}>{t('Back')}</button>
              : <button type="button" className="btn btn--ghost" onClick={() => setOpen(false)}>{t('Cancel')}</button>}
            {step < 3 && (
              <button type="button" className="btn btn--primary" disabled={(step === 0 && !target) || (step === 2 && !pkg)}
                onClick={() => setStep(step + 1)}>{t('Next')}</button>
            )}
          </div>
        </AdminModal>
      )}
      <div className="panel promo-buy" ref={buyRef}>
        <div className="promo__head">
          <div>
            <h3 className="with-ico"><Icon name="sparkle" size={20} /> {t('Promote on Hogarli')}</h3>
            <p className="muted small" style={{ marginTop: 4 }}>
              {t('Pick what to promote and how: a Featured badge, a Sponsored place above search results, a coloured card, a home page spot, a one-time bump or Premium agent on the listing page.')}
            </p>
          </div>
        </div>

        {kinds.length === 0 ? (
          <EmptyState icon={<Icon name="sparkle" size={32} />} title={t('Nothing to promote yet')} text={t('Add a listing or a development first — then you can promote it here.')} />
        ) : (
          <div className="promo-cta">
            <button type="button" className="btn btn--primary" onClick={() => { setStep(0); setOpen(true); }}>
              <Icon name="sparkle" size={18} /> {t('Promote')}
            </button>
          </div>
        )}
      </div>

      <div className="panel" style={{ marginTop: 20 }}>
        <h3 style={{ marginBottom: 12 }}>{t('My campaigns')}</h3>
        {campaigns.length === 0 ? (
          <p className="muted small">{t('No campaigns yet. Your promotions and their results will show up here.')}</p>
        ) : (
          <>
            <div className="stats">
              <div className="stat"><span className="muted small">{t('Live now')}</span><b>{live.length}</b></div>
              <div className="stat"><span className="muted small">{t('Impressions')}</span><b>{fmtNumber(totals.impressions)}</b></div>
              <div className="stat"><span className="muted small">{t('Page visits')}</span><b>{fmtNumber(totals.clicks)}</b></div>
              <div className="stat"><span className="muted small">{t('Spent')}</span><b>{fmtMoney(totals.spent)}</b></div>
            </div>
            {hasDaily && (
              <div className="pchart-row">
                <DailyBars title={t('Impressions · last 30 days')} unit="impressions" days={last30}
                  values={last30.map((d) => sum30.get(d)?.impressions ?? 0)} />
                <DailyBars title={t('Page visits · last 30 days')} unit="visits" days={last30}
                  values={last30.map((d) => sum30.get(d)?.clicks ?? 0)} />
              </div>
            )}
            <div className="promo__table">
              <table className="table">
                <thead><tr><th>{t('Item')}</th><th>{t('Period')}</th><th>{t('Status')}</th><th>{t('Impressions')}</th><th>{t('Visits')}</th><th>CTR</th><th>{t('Before → during')}</th><th>{t('Price')}</th><th>{t('Per visit')}</th><th></th></tr></thead>
                <tbody>
                  {pgCampaigns.rows.map((c) => {
                    const href = targetHref(c.kind, c.targetId);
                    const rows = daily[c.id];
                    const isOpen = openStats === c.id && !!rows && !!c.startsAt;
                    const span = isOpen
                      ? dayRange(roatanToday(Date.parse(c.startsAt!)), roatanToday(Math.min(Date.now(), Date.parse(c.endsAt ?? c.startsAt!))))
                      : [];
                    const byDay = new Map((rows ?? []).map((r) => [r.day, r]));
                    return (
                      <Fragment key={c.id}>
                      <tr>
                        <td>
                          <div className="tiny muted">{t(PROMO_PRODUCTS[c.product].label)} · {t(KIND_LABEL[c.kind])}</div>
                          {href ? <Link href={href}>{c.targetName || '—'}</Link> : c.targetName || '—'}
                        </td>
                        <td className="small" data-label={t('Period')}>
                          {c.startsAt && c.endsAt ? `${fmtDate(c.startsAt)} – ${fmtDate(c.endsAt)}` : t('{n} days', { n: c.days })}
                        </td>
                        <td data-label={t('Status')}><StatusPill c={c} /></td>
                        <td data-label={t('Impressions')}>{fmtNumber(c.impressions)}</td>
                        <td data-label={t('Visits')}>{fmtNumber(c.clicks)}</td>
                        <td data-label={t('CTR')}>{ctr(c)}</td>
                        <td data-label={t('Before → during')}><EffectCell e={effects[c.id]} /></td>
                        <td data-label={t('Price')}>{fmtMoney(c.priceCents, c.currency)}</td>
                        <td data-label={t('Per visit')}>{c.status === 'pending' ? '—' : perVisit(c)}</td>
                        <td style={{ whiteSpace: 'nowrap' }}>
                          {rows && (
                            <button type="button" className={`btn btn--sm btn--ghost btn--icon ${isOpen ? 'is-on' : ''}`}
                              title={t('Stats by day')} aria-label={`${t('Stats by day')}: ${c.targetName}`} aria-expanded={isOpen}
                              onClick={() => setOpenStats(isOpen ? '' : c.id)}>
                              <Icon name="chart" size={16} />
                            </button>
                          )}
                          {canRenew(c) && (
                            <button type="button" className="btn btn--sm btn--ghost" title={t('Buy the same promotion again')}
                              onClick={() => renew(c)}>
                              <Icon name="calendar" size={14} /> {t(c.status === 'active' ? 'Extend' : 'Renew')}
                            </button>
                          )}
                          {c.status === 'pending' && (
                            <button type="button" className="btn btn--sm btn--ghost btn--icon" title={t('Cancel request')}
                              aria-label={`${t('Cancel request')}: ${c.targetName}`} onClick={() => cancel(c)}>
                              <Icon name="trash" size={16} />
                            </button>
                          )}
                        </td>
                      </tr>
                      {isOpen && (
                        <tr className="promo__statsrow">
                          <td colSpan={10}>
                            <div className="pchart-row">
                              <DailyBars title={t('Impressions by day')} unit="impressions" days={span}
                                values={span.map((d) => byDay.get(d)?.impressions ?? 0)} />
                              <DailyBars title={t('Page visits by day')} unit="visits" days={span}
                                values={span.map((d) => byDay.get(d)?.clicks ?? 0)} />
                            </div>
                          </td>
                        </tr>
                      )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
              {pgCampaigns.pager}
            </div>
            <p className="tiny muted" style={{ marginTop: 10 }}>
              {t('Impressions — how many times the item was shown in lists while promoted. Visits — opens of its page during the campaign. Before → during — page views and leads during the campaign against the same number of days right before it. Per visit — price divided by visits, to compare campaigns with each other.')}
            </p>
          </>
        )}
      </div>

      <PaymentHistory campaigns={campaigns} />
    </>
  );
}

/**
 * Вибір обʼєкта: пошук і список із фото замість довгого select.
 * Неопубліковане видно, але вибрати не можна; поруч — до коли вже просувається.
 */
function TargetPicker({ targets, value, onChange, until }: {
  targets: PromoTarget[]; value: string; onChange: (id: string) => void;
  until: (t: PromoTarget) => string | null;
}) {
  const t = useT();
  const [q, setQ] = useState('');
  const query = q.trim().toLowerCase();
  const shown = query
    ? targets.filter((t) => `${t.name} ${t.sub}`.toLowerCase().includes(query))
    : targets;
  // обраний завжди на початку, щоб не губився внизу довгого списку
  const list = [...shown.filter((t) => t.id === value), ...shown.filter((t) => t.id !== value)];

  return (
    <div className="promo-pick">
      {targets.length > 6 && (
        <div className="promo-pick__search">
          <Icon name="search" size={16} />
          <input className="input" type="search" value={q} onChange={(e) => setQ(e.target.value)}
            placeholder={t('Search by title, unit or area')} aria-label={t('Search items to promote')} />
        </div>
      )}
      <div className="promo-pick__list" role="radiogroup" aria-label={t('Item to promote')}>
        {list.length === 0 && <p className="muted small" style={{ padding: 12 }}>{t('Nothing matches “{q}”.', { q })}</p>}
        {list.map((x) => {
          const end = until(x);
          return (
            <button key={x.id} type="button" role="radio" aria-checked={x.id === value} disabled={!x.active}
              className={`promo-pick__item ${x.id === value ? 'is-on' : ''}`} onClick={() => onChange(x.id)}>
              <Photo className="thumb" src={x.photo} label="" />
              <span className="promo-pick__text">
                <b>{x.name}</b>
                {x.sub && <span className="tiny muted">{x.sub}</span>}
              </span>
              {!x.active
                ? <span className="pill pill--off">{t('Unpublished')}</span>
                : end ? <span className="badge badge--ok">{t('Promoted to {date}', { date: fmtDate(end) })}</span> : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}
