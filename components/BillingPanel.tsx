'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import Icon from './Icon';
import { toast } from './Toaster';
import { useT } from './LangProvider';
import { fmtDate } from '@/lib/format';
import { fmtMoney, KIND_LABEL, PROMO_PRODUCTS, type PromoTarget } from '@/lib/promoShared';
import {
  NO_OVERRIDE, PERIOD_LABEL, PROJECT_DISCOUNT_FROM, PROJECT_DISCOUNT_PCT, STATUS_LABEL, limitLabel, limitOf, unlimitedListings, perMonth, periodCents, planTotalCents, yearSavingPct,
  type BillingInterval, type BillingOverview, type Invoice, type Plan, type PlanAudience, type PlanCredit, planHasApi,
} from '@/lib/billingShared';
import { SkInline, SkPanel } from './Skeleton';
import { usePaged } from './usePaged';
import { ask } from './Confirm';
import { PlanOverBanner } from './PlanLimit';
import Select from './Select';

type Data = BillingOverview & {
  plans: Plan[]; invoices: Invoice[]; payments: 'stripe' | 'stripe-test' | 'paypal' | 'manual';
  /** PayPal — другий спосіб оплати (міграція 0096) */
  paypal: 'live' | 'sandbox' | null;
};

const PAYPAL_AUTOPAY = 'https://www.paypal.com/myaccount/autopay/';

/** Шкала «зайнято з ліміту». Понад ліміт червоне лише число — смуга лишається спокійною. */
function Meter({ label, icon, used, max }: { label: string; icon: string; used: number; max: number | null }) {
  const t = useT();
  const pct = max == null ? 0 : Math.min(100, Math.round((used / Math.max(1, max)) * 100));
  const over = max != null && used > max;
  return (
    <div className="plan-meter">
      <div className="plan-meter__top">
        <span className="plan-meter__l">{t(label)}</span>
        <Icon name={icon} size={20} />
      </div>
      <b className="plan-meter__n">
        <span className={over ? 'plan-meter__over' : ''}>{used.toLocaleString('en-US')}</span>
        {max != null && <span className="unit"> / {max.toLocaleString('en-US')}</span>}
      </b>
      {max != null
        ? <div className="plan-meter__bar"><span style={{ width: `${pct}%` }} /></div>
        : <span className="plan-meter__sub">{t('No limit on this plan')}</span>}
    </div>
  );
}

/** «Featured» — назва; рядок нижче: для чого і на скільки днів */
function creditTitle(c: PlanCredit, t: ReturnType<typeof useT>) {
  return t(PROMO_PRODUCTS[c.product].label);
}
function creditSub(c: PlanCredit, t: ReturnType<typeof useT>) {
  const kind = t(KIND_LABEL[c.kind]);
  return PROMO_PRODUCTS[c.product].once
    ? t('{kind} · one at a time', { kind })
    : t('{kind} · {n} days each', { kind, n: c.days });
}

function creditText(c: PlanCredit, t: ReturnType<typeof useT>) {
  const p = PROMO_PRODUCTS[c.product];
  const what = `${t(p.label)} · ${t(KIND_LABEL[c.kind]).toLowerCase()}`;
  return p.once ? `${c.count} × ${what}` : `${c.count} × ${what}, ${t('{n} days', { n: c.days })}`;
}

/** Що дає тариф — для картки. */
function PlanFeatures({ p }: { p: Plan }) {
  const t = useT();
  return (
    <ul className="plan-card__list">
      <li><Icon name="home" size={16} /><span>{t('Published listings')}: <b>{t(limitLabel(p.maxListings))}</b></span></li>
      {p.perDevelopment
        ? <li><Icon name="building" size={16} /><span>{t('Priced per project, −{pct}% from project {n}', { pct: PROJECT_DISCOUNT_PCT, n: PROJECT_DISCOUNT_FROM })}</span></li>
        : <li><Icon name="building" size={16} /><span>{t('Projects')}: <b>{t(limitLabel(p.maxDevelopments))}</b></span></li>}
      <li><Icon name="users" size={16} /><span>{t('Team members')}: <b>{t(limitLabel(p.maxSeats))}</b></span></li>
      {p.credits.map((c, i) => (
        <li key={i}><Icon name="sparkle" size={16} /><span>{creditText(c, t)} {t('every month')}</span></li>
      ))}
      {planHasApi(p) && <li><Icon name="code" size={16} /><span>{t('API for your PMS or CRM')}</span></li>}
    </ul>
  );
}

/** Промокод від Hogarli: ручний тариф на N днів без картки (міграція 0095). Код приходить і в посиланні ?promo=. */
function PromoRedeem({ onRedeem, busy }: { onRedeem: (code: string) => Promise<boolean>; busy: boolean }) {
  const t = useT();
  const [code, setCode] = useState('');
  useEffect(() => {
    const fromUrl = new URLSearchParams(window.location.search).get('promo');
    let saved = '';
    try { saved = localStorage.getItem('hg_promo') ?? ''; } catch { /* приватний режим */ }
    const c = (fromUrl || saved).trim().toUpperCase();
    if (c) setCode(c);
  }, []);
  return (
    <form className="plan-promo" onSubmit={async (e) => {
      e.preventDefault();
      if (await onRedeem(code)) { setCode(''); try { localStorage.removeItem('hg_promo'); } catch { /* */ } }
    }}>
      <label className="small" htmlFor="plan-promo">{t('Have a promo code?')}</label>
      <div className="plan-promo__row">
        <input id="plan-promo" className="input input--sm" value={code} maxLength={32} autoCapitalize="characters"
          placeholder={t('Promo code')} onChange={(e) => setCode(e.target.value.toUpperCase())} />
        <button className="btn btn--sm btn--primary" disabled={busy || code.trim().length < 3}>{t('Apply')}</button>
      </div>
    </form>
  );
}

/**
 * Вкладка Plan у кабінеті: тариф акаунта (агенції чи незалежного ріелтора), що з нього
 * зайнято, бонусні просування, вибір тарифу через Stripe і рахунки (міграція 0072).
 */
export default function BillingPanel({ developer }: { developer?: boolean }) {
  const t = useT();
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState('');
  const [interval, setPeriod] = useState<BillingInterval>('quarter');
  const [audience, setAudience] = useState<Exclude<PlanAudience, 'free'>>(developer ? 'developer' : 'agency');
  const [busy, setBusy] = useState('');
  const [targets, setTargets] = useState<PromoTarget[] | null>(null);
  const [creditOpen, setCreditOpen] = useState<number | null>(null);
  const [creditTarget, setCreditTarget] = useState('');
  /** вибір способу оплати, коли є і картка, і PayPal */

  const load = useCallback(async () => {
    const res = await fetch('/api/billing');
    const d = await res.json().catch(() => ({}));
    if (!res.ok) { setError(d.unavailable ? t('Plans are being set up — check back soon.') : d.error ?? t('Could not load')); return; }
    // до міграції 0080 винятків і лічильника «чекає» немає
    setData({ ...d, paypal: d.paypal ?? null, override: d.override ?? NO_OVERRIDE, waiting: d.waiting ?? { listings: 0, developments: 0 } });
    if (d.subscription?.interval === 'year') setPeriod('year');
    const cur = (d.plans as Plan[]).find((p) => p.id === d.plan?.id);
    if (cur && cur.audience !== 'free') setAudience(cur.audience);
  }, [t]);
  useEffect(() => { load(); }, [load]);

  // повернення зі Stripe чи PayPal
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const s = sp.get('subscribed');
    if (!s && !sp.get('canceled')) return;
    if (s === '1') toast(t('Your plan is active. Thank you!'));
    else if (s === 'pending') toast(t('Payment is processing — your plan will switch in a minute.'));
    sp.delete('subscribed'); sp.delete('canceled');
    window.history.replaceState(null, '', `${window.location.pathname}?${sp.toString()}`);
  }, [t]);

  const post = async (key: string, body: Record<string, unknown>) => {
    setBusy(key);
    try {
      const res = await fetch('/api/billing', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) { toast(d.error ? t(d.error) : t('Something went wrong')); return null; }
      const url = d.checkoutUrl ?? d.url;
      if (url) { window.location.href = url; return d; }
      await load();
      return d;
    } finally {
      setBusy('');
    }
  };

  const openCredit = async (i: number) => {
    setCreditOpen(creditOpen === i ? null : i);
    setCreditTarget('');
    if (targets) return;
    const d = await fetch('/api/promo').then((r) => r.json()).catch(() => ({}));
    setTargets(d.targets ?? []);
  };

  const plans = useMemo(() => (data?.plans ?? []).filter((p) => p.audience === audience), [data, audience]);
  const saving = useMemo(() => Math.max(0, ...plans.map(yearSavingPct)), [plans]);

  const pgInvoices = usePaged(data?.invoices ?? []);

  if (error) return <div className="panel"><p className="muted">{error}</p></div>;
  if (!data) return <SkPanel />;

  const { plan, subscription: sub, usage, credits, canManage } = data;
  const paidSub = sub && !sub.manual ? sub : null;
  // тарифи забудовника рахуються за кожен ЖК — щонайменше за один
  const projects = Math.max(1, usage.developments);
  const isFree = plan.audience === 'free';
  const unlimited = data.override.unlimited;
  const publishing = !unlimited && unlimitedListings(data.override);
  const extra = !unlimited && ((publishing ? 0 : data.override.listings) + data.override.developments + data.override.seats) > 0;
  const waiting = data.waiting.listings + data.waiting.developments;
  const card = data.payments === 'stripe' || data.payments === 'stripe-test';
  const paypalSub = paidSub?.provider === 'paypal';

  /** Новий тариф. Увімкнений PayPal — лише через нього (рішення Edward 10.12.2026), інакше картка Stripe. */
  const choose = (p: Plan) => post(`plan:${p.id}`, { action: 'checkout', planId: p.id, interval, method: card ? 'stripe' : 'paypal' });

  /** Кнопка банера: показати тариф, де все вміститься. */
  const upgradeTo = (p: Plan) => {
    if (p.audience !== 'free') setAudience(p.audience);
    requestAnimationFrame(() => document.getElementById(`plan-${p.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }));
  };

  return (
    <>
      <div className="panel plan-now">
        <div className="plan-now__head">
          <div>
            <span className="tiny muted">{t(data.subject.kind === 'agency' ? 'Plan for {name}' : 'Your plan', { name: data.subject.name })}</span>
            <h3 className="with-ico" style={{ marginTop: 2 }}>
              <Icon name="wallet" size={20} /> {plan.name}
              {sub && <span className={`pill ${sub.status === 'past_due' ? 'pill--off' : 'pill--on'}`}>{t(STATUS_LABEL[sub.status])}</span>}
            </h3>
            <p className="small muted" style={{ marginTop: 4 }}>
              {sub?.manual && sub.periodEnd && t('Granted by Hogarli until {date}', { date: fmtDate(sub.periodEnd) })}
              {paidSub && `${fmtMoney(paidSub.priceCents, paidSub.currency)} / ${t(PERIOD_LABEL[paidSub.interval === 'manual' ? 'month' : paidSub.interval])}`}
              {paidSub?.status === 'trialing' && paidSub.trialEnd && ` · ${t('free until {date}', { date: fmtDate(paidSub.trialEnd) })}`}
              {paidSub && paidSub.periodEnd && paidSub.status !== 'trialing' && ` · ${t(paidSub.cancelAtPeriodEnd ? 'ends {date}' : 'renews {date}', { date: fmtDate(paidSub.periodEnd) })}`}
              {isFree && t('Free forever. Upgrade for more listings, a bigger team and promotion every month.')}
            </p>
            {paidSub?.status === 'past_due' && (
              <p className="small plan-warn" style={{ marginTop: 8 }}>
                {t(paypalSub ? 'The last payment did not go through. Check the payment method in PayPal to keep the plan.' : 'The last payment did not go through. Update your card to keep the plan.')}
              </p>
            )}
          </div>
          {canManage && paidSub && (
            <div className="plan-now__btns">
              {paypalSub && (
                <a className="btn btn--ghost" href={PAYPAL_AUTOPAY} target="_blank" rel="noopener">
                  <Icon name="paypal" size={16} /> {t('Manage in PayPal')}
                </a>
              )}
              {!paypalSub && data.hasCustomer && (
                <button type="button" className="btn btn--ghost" disabled={!!busy} onClick={() => post('portal', { action: 'portal' })}>
                  <Icon name="wallet" size={16} /> {t('Card and invoices')}
                </button>
              )}
              {paidSub.cancelAtPeriodEnd && paypalSub ? null : paidSub.cancelAtPeriodEnd ? (
                <button type="button" className="btn btn--ghost" disabled={!!busy} onClick={() => post('resume', { action: 'resume' })}>
                  {t('Keep my plan')}
                </button>
              ) : (
                <button type="button" className="btn btn--ghost" disabled={!!busy}
                  onClick={async () => await ask(t('Cancel at the end of the paid period? Your listings stay online; the limits switch to Free.')) && post('cancel', { action: 'cancel' })}>
                  {t('Cancel plan')}
                </button>
              )}
            </div>
          )}
        </div>

        {canManage && !sub && !unlimited && (
          <PromoRedeem busy={!!busy} onRedeem={async (code) => {
            const d = await post('redeem', { action: 'redeem', code });
            if (d) toast(t('Promo code applied: {plan} until {date}', { plan: data.plans.find((p) => p.id === d.planId)?.name ?? '', date: d.until ? fmtDate(d.until) : '' }));
            return !!d;
          }} />
        )}

        {unlimited ? (
          <p className="small plan-nolimit"><span className="pill pill--ink">{t('No limits')}</span> {t('Set by Hogarli for this account: add projects, listings and people without a plan limit.')}</p>
        ) : (
          <>
            {publishing && <p className="small plan-nolimit"><span className="pill pill--ink">{t('Unlimited publishing')}</span> {t('Set by Hogarli for this account: publish any number of listings, no paid plan needed.')}</p>}
            <PlanOverBanner info={{ ...data, plans: data.plans }} audience={audience} onUpgrade={upgradeTo} />
          </>
        )}

        <div className="plan-meters">
          <Meter label="Published listings" icon="home" used={usage.listings} max={limitOf(data, 'listings')} />
          <Meter label="Projects" icon="building" used={usage.developments} max={limitOf(data, 'developments')} />
          {data.subject.kind === 'agency' && <Meter label="Team members" icon="users" used={usage.seats} max={limitOf(data, 'seats')} />}
        </div>
        <p className="plan-note">
          {t('Units inside a project do not count as listings. Over the limit, what is already published stays online; new items wait until you upgrade or unpublish something.')}
          {extra && ` ${t('Limits include extra slots added by Hogarli.')}`}
          {!unlimited && waiting > 0 && ` ${t(waiting === 1 ? '{n} item is waiting for a plan.' : '{n} items are waiting for a plan.', { n: waiting })}`}
        </p>

        {credits.length > 0 && (
          <div className="plan-credits">
            <div className="plan-credits__head">
              <h4>{t('Included promotions this month')}</h4>
              <span className="small muted">{t('Unused ones do not carry over.')}</span>
            </div>
            <div className="plan-credits__card">
            {credits.map((c, i) => {
              const left = Math.max(0, c.count - c.used);
              const options = (targets ?? []).filter((x) => x.kind === c.kind && x.active);
              return (
                <div key={i} className="plan-credit">
                  <div className="plan-credit__row">
                    <span className="plan-credit__ico" aria-hidden><Icon name={PROMO_PRODUCTS[c.product].icon} size={20} /></span>
                    <span className="plan-credit__txt">
                      <b>{creditTitle(c, t)}</b>
                      <span className="small muted">{creditSub(c, t)}</span>
                    </span>
                    <span className={`pill ${left > 0 ? 'pill--on' : 'pill--off'}`}>{t('{n} of {m} left', { n: left, m: c.count })}</span>
                    {canManage && left > 0 && (
                      <button type="button" className="btn btn--sm btn--ghost" onClick={() => openCredit(i)}>
                        {t(creditOpen === i ? 'Close' : 'Use')}
                      </button>
                    )}
                  </div>
                  {creditOpen === i && (
                    <div className="plan-credit__pick">
                      {targets == null ? <SkInline width={160} /> : options.length === 0 ? (
                        <span className="small muted">{t('Nothing published to promote yet.')}</span>
                      ) : (
                        <>
                          <Select value={creditTarget} onChange={(e) => setCreditTarget(e.target.value)} aria-label={t('What to promote')}>
                            <option value="">{t('Pick what to promote')}</option>
                            {options.map((o) => <option key={o.id} value={o.id}>{o.name}{o.sub ? ` · ${o.sub}` : ''}</option>)}
                          </Select>
                          <button type="button" className="btn btn--sm btn--primary" disabled={!creditTarget || !!busy}
                            onClick={async () => {
                              const ok = await post('credit', { action: 'credit', kind: c.kind, targetId: creditTarget, product: c.product, days: c.days });
                              if (ok) { toast(t('Promotion started')); setCreditOpen(null); }
                            }}>
                            {t('Start promotion')}
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
            </div>
          </div>
        )}
      </div>

      <div className="panel" style={{ marginTop: 20 }}>
        <div className="plan-head">
          <h3>{t('Plans')}</h3>
          {/* тарифи забудовника — лише тому, хто веде проекти забудовника; ріелтору чужі тарифи тільки заважають */}
          {(developer || audience === 'developer') && <div className="crm-tabs" role="tablist">
            <button type="button" role="tab" aria-selected={audience === 'agency'} className={`crm-tab ${audience === 'agency' ? 'is-on' : ''}`} onClick={() => setAudience('agency')}>{t('Agencies and agents')}</button>
            <button type="button" role="tab" aria-selected={audience === 'developer'} className={`crm-tab ${audience === 'developer' ? 'is-on' : ''}`} onClick={() => setAudience('developer')}>{t('Developers')}</button>
          </div>}
          <div className="crm-tabs" role="tablist" aria-label={t('Billing period')}>
            <button type="button" role="tab" aria-selected={interval === 'quarter'} className={`crm-tab ${interval === 'quarter' ? 'is-on' : ''}`} onClick={() => setPeriod('quarter')}>{t('3 months')}</button>
            <button type="button" role="tab" aria-selected={interval === 'year'} className={`crm-tab ${interval === 'year' ? 'is-on' : ''}`} onClick={() => setPeriod('year')}>
              {t('Yearly')}{saving > 0 && <span className="crm-tab__n">−{saving}%</span>}
            </button>
          </div>
        </div>

        <div className="plan-cards">
          {[...data.plans.filter((p) => p.audience === 'free'), ...plans].map((p) => {
            const current = p.id === plan.id;
            const free = p.audience === 'free';
            const price = perMonth(p, interval);
            const trial = !data.hadTrial && p.trialDays > 0;
            return (
              <div key={p.id} id={`plan-${p.id}`} className={`plan-card ${current ? 'is-current' : ''}`}>
                <div className="plan-card__top">
                  <b className="plan-card__name">{p.name}</b>
                  {current && <span className="pill pill--on">{t('Current plan')}</span>}
                </div>
                <div className="plan-card__price">
                  {free ? '$0' : fmtMoney(price, p.currency)}
                  <span className="small muted"> / {t('month')}{!free && p.perDevelopment ? ` · ${t('per project')}` : ''}</span>
                </div>
                <span className="tiny muted">
                  {free ? ' '
                    : p.perDevelopment && projects > 1
                      ? t('{sum} for your {n} projects', { sum: fmtMoney(planTotalCents(p, interval, projects), p.currency), n: projects })
                      : t(interval === 'year' ? '{sum} a year' : interval === 'quarter' ? '{sum} for 3 months' : '{sum} a month', { sum: fmtMoney(periodCents(p, interval), p.currency) })}
                </span>
                {p.blurb && <p className="small muted">{t(p.blurb)}</p>}
                <PlanFeatures p={p} />
                {current && paidSub && canManage && p.perDevelopment && data.payments !== 'manual' && !paypalSub
                  && paidSub.priceCents !== planTotalCents(p, paidSub.interval === 'year' ? 'year' : 'quarter', projects) ? (
                  <button type="button" className="btn btn--ghost" disabled={!!busy}
                    onClick={() => post(`plan:${p.id}`, { action: 'switch', planId: p.id, interval: paidSub.interval === 'year' ? 'year' : 'quarter' })}>
                    {busy === `plan:${p.id}` ? t('One moment…') : t('Update for {n} projects', { n: projects })}
                  </button>
                ) : current ? null : free ? (
                  <span className="tiny muted">{paidSub ? t("Cancel the paid plan to go back to Free") : null}</span>
                ) : !canManage ? (
                  <span className="tiny muted">{t('Ask the agency owner to change the plan')}</span>
                ) : data.payments === 'manual' ? (
                  <span className="tiny muted">{t('Card payments are coming soon. Write to us to switch now.')}</span>
                ) : (
                  <button type="button" className="btn btn--primary" disabled={!!busy}
                    onClick={async () => {
                      if (!paidSub) { choose(p); return; }
                      if (!await ask(paypalSub
                        ? t('Switch to {name}? The new plan is paid in PayPal now, and PayPal stops charging for the old one.', { name: p.name })
                        : t('Switch to {name}? The difference is charged or credited pro rata.', { name: p.name }))) return;
                      post(`plan:${p.id}`, { action: 'switch', planId: p.id, interval });
                    }}>
                    {busy === `plan:${p.id}` ? t('One moment…') : paidSub ? t('Switch to {name}', { name: p.name })
                      : trial ? t('Start {n}-day free trial', { n: p.trialDays }) : t('Choose {name}', { name: p.name })}
                  </button>
                )}
                {trial && data.payments !== 'manual' && !paidSub && <span className="tiny muted">{t('No card needed for the trial.')}</span>}
              </div>
            );
          })}
        </div>
        {data.payments === 'stripe-test' && (
          <p className="tiny muted" style={{ marginTop: 12 }}>{t('Test mode: pay with card 4242 4242 4242 4242, any future date and any CVC.')}</p>
        )}
        {data.paypal === 'sandbox' && (
          <p className="tiny muted" style={{ marginTop: 12 }}>{t('PayPal test mode: pay with a sandbox buyer account.')}</p>
        )}
        <p className="tiny muted" style={{ marginTop: 12 }}>
          {t(data.paypal ? 'Secure payment by PayPal. Cancel any time; the plan works until the end of the paid period. Prices in US dollars.'
              : 'Secure card payment by Stripe. Cancel any time; the plan works until the end of the paid period. Prices in US dollars.')}
        </p>
      </div>


      {data.invoices.length > 0 && (
        <div className="panel" style={{ marginTop: 20 }}>
          <h3 style={{ marginBottom: 12 }}>{t('Invoices')}</h3>
          <div className="promo__table">
            <table className="table">
              <thead><tr><th>{t('Date')}</th><th>{t('Invoice')}</th><th>{t('Amount')}</th><th>{t('Status')}</th><th /></tr></thead>
              <tbody>
                {pgInvoices.rows.map((i) => (
                  <tr key={i.id}>
                    <td className="small" data-label={t('Date')}>{fmtDate(i.date)}</td>
                    <td className="small" data-label={t('Invoice')}>{i.number || '—'}</td>
                    <td data-label={t('Amount')}>{fmtMoney(i.amountCents, i.currency)}</td>
                    <td className="small" data-label={t('Status')}>{t(i.status === 'paid' ? 'Paid' : i.status === 'open' ? 'Due' : i.status)}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      {i.pdf && <a className="btn btn--sm btn--ghost" href={i.pdf} target="_blank" rel="noopener"><Icon name="download" size={14} /> PDF</a>}
                      {i.url && <a className="btn btn--sm btn--ghost" href={i.url} target="_blank" rel="noopener">{t('Open')}</a>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {pgInvoices.pager}
          </div>
        </div>
      )}
    </>
  );
}
