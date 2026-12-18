'use client';
import { useCallback, useEffect, useState } from 'react';
import AdminModal from './AdminModal';
import Icon from './Icon';
import RowActions from './RowActions';
import { toast } from './Toaster';
import { fmtDate } from '@/lib/format';
import { fmtMoney, isPromoProduct, PROMO_KINDS, type PromoKind } from '@/lib/promoShared';
import { ADDON_SLOT_CENTS, STATUS_LABEL, UNLIMITED_LISTINGS, unlimitedListings, type BillingOverride, type Plan, type PlanCredit, type PromoCode, type SubjectKind, type Subscription } from '@/lib/billingShared';
import { SkPanel } from './Skeleton';
import { usePaged } from './usePaged';
import { ask } from './Confirm';
import Select from './Select';

type OverrideRow = BillingOverride & { kind: SubjectKind; id: string; name: string; note: string; updatedAt: string };

type Data = {
  plans: Plan[]; subscriptions: Subscription[]; enforce: boolean; graceDays: number;
  targets: { kind: SubjectKind; id: string; name: string }[];
  payments: 'paypal' | 'paypal-test' | 'stripe' | 'stripe-test' | 'manual';
  /** Stripe остаётся для старых подписок: test / live, null — ключей нет */
  stripe?: 'test' | 'live' | null;
  overrides?: OverrideRow[];
  /** null — міграція 0095 ще не застосована */
  promoCodes?: PromoCode[] | null;
};

type PromoForm = { isNew: boolean; code: string; planId: string; days: string; audience: PromoCode['audience']; maxUses: string; expires: string; active: boolean; note: string };
const NEW_PROMO: PromoForm = { isNew: true, code: '', planId: 'agency_pro', days: '90', audience: 'agency', maxUses: '', expires: '', active: true, note: '' };

/** Стан коду для пілюлі. */
const PAYMENTS_LABEL: Record<string, string> = {
  paypal: 'PayPal live (Stripe only keeps the older subscriptions)',
  'paypal-test': 'PayPal sandbox, no real money',
  stripe: 'Stripe live',
  'stripe-test': 'Stripe test mode',
  manual: 'not connected (grant plans by hand)',
};

function promoState(p: PromoCode): { label: string; cls: string } {
  if (!p.active) return { label: 'Paused', cls: 'pill--off' };
  if (p.expiresAt && Date.parse(p.expiresAt) <= Date.now()) return { label: 'Expired', cls: 'pill--off' };
  if (p.maxUses != null && p.uses >= p.maxUses) return { label: 'Used up', cls: 'pill--warn' };
  return { label: 'Active', cls: 'pill--on' };
}

/** Посилання-запрошення: сторінка «для агентів» запамʼятовує код, вкладка Plan підставляє його сама. */
const promoLink = (code: string) => `${window.location.origin}/for-agents?promo=${encodeURIComponent(code)}`;

/** Що дає виняток: лише публікація без ліміту, усе без лімітів, або докуплені місця. */
type OverrideMode = 'publishing' | 'all' | 'extra';
const OVERRIDE_MODES: { v: OverrideMode; label: string; hint: string }[] = [
  { v: 'publishing', label: 'Unlimited publishing', hint: 'Any number of published listings. Projects and team members stay on the plan.' },
  { v: 'all', label: 'No limits', hint: 'Any number of listings, projects and team members.' },
  { v: 'extra', label: 'Extra slots', hint: 'A few more slots on top of the plan, e.g. a project paid by transfer.' },
];
const modeOf = (o: BillingOverride): OverrideMode => (o.unlimited ? 'all' : unlimitedListings(o) ? 'publishing' : 'extra');

const EMPTY_OVERRIDE = { target: '', mode: 'publishing' as OverrideMode, listings: '0', developments: '0', seats: '0', note: '' };

/** Що дає виняток — одним рядком. */
const overrideText = (o: BillingOverride) => o.unlimited ? 'No limits'
  : [unlimitedListings(o) && 'Unlimited publishing', o.developments && `+${o.developments} projects`,
    !unlimitedListings(o) && o.listings && `+${o.listings} listings`, o.seats && `+${o.seats} seats`]
    .filter(Boolean).join(', ') || '—';

/** Бонуси тарифу одним рядком: «featured:listing:7x1, bump:listing:1x4». */
const creditsToText = (c: PlanCredit[]) => c.map((x) => `${x.product}:${x.kind}:${x.days}x${x.count}`).join(', ');
function textToCredits(s: string): PlanCredit[] | null {
  const out: PlanCredit[] = [];
  for (const part of s.split(',').map((x) => x.trim()).filter(Boolean)) {
    const m = part.match(/^([a-z_]+):([a-z]+):(\d+)x(\d+)$/);
    if (!m || !isPromoProduct(m[1]) || !PROMO_KINDS.includes(m[2] as PromoKind)) return null;
    out.push({ product: m[1], kind: m[2] as PromoKind, days: Number(m[3]), count: Number(m[4]) });
  }
  return out;
}

const dollars = (cents: number) => String(cents / 100);
const toCents = (v: string) => Math.round(Number(v || 0) * 100);
const limText = (n: number | null) => (n == null ? '' : String(n));
const limVal = (v: string) => (v.trim() === '' ? null : Number(v));

/** Правка тарифу — у вікні поверх таблиці; зберігається кнопкою Save. */
function PlanForm({ p, onSaved, onClose }: { p: Plan; onSaved: () => void; onClose: () => void }) {
  const [f, setF] = useState({
    name: p.name, blurb: p.blurb, month: dollars(p.priceMonthCents), year: dollars(p.priceYearCents),
    listings: limText(p.maxListings), devs: limText(p.maxDevelopments), seats: limText(p.maxSeats),
    credits: creditsToText(p.credits), trial: String(p.trialDays), active: p.active,
  });
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  async function save() {
    const credits = textToCredits(f.credits);
    if (!credits) return toast('Promotions: product:kind:daysxcount, comma-separated (e.g. featured:listing:7x1)');
    setBusy(true);
    const plan: Plan = {
      ...p, name: f.name, blurb: f.blurb, priceMonthCents: toCents(f.month), priceYearCents: toCents(f.year),
      maxListings: limVal(f.listings), maxDevelopments: limVal(f.devs), maxSeats: limVal(f.seats),
      credits, trialDays: Number(f.trial) || 0, active: f.active,
    };
    const res = await fetch('/api/admin/billing', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'plan', plan }) });
    const d = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return toast(d.error ?? 'Could not save');
    toast(`${f.name} saved`);
    onSaved();
    onClose();
  }

  const free = p.audience === 'free';
  return (
    <AdminModal title={`Edit ${p.name}`} sub={`${p.id} · ${p.audience}. A new price applies to new subscriptions and plan switches; current subscribers keep theirs.`} onClose={onClose}>
      <form className="form-grid" onSubmit={(e) => { e.preventDefault(); save(); }}>
        <div className="field"><label>Name</label><input className="input" value={f.name} onChange={set('name')} required maxLength={60} /></div>
        <div className="field"><label>Short description</label><input className="input" value={f.blurb} onChange={set('blurb')} maxLength={300} /></div>
        {!free && <>
          <div className="field"><label>$ / month</label><input className="input" type="number" min={0} step="1" value={f.month} onChange={set('month')} /></div>
          <div className="field"><label>$ / year</label><input className="input" type="number" min={0} step="1" value={f.year} onChange={set('year')} /></div>
        </>}
        <div className="field"><label>Listings limit</label><input className="input" type="number" min={0} value={f.listings} onChange={set('listings')} placeholder="Unlimited" /></div>
        <div className="field"><label>Projects limit</label><input className="input" type="number" min={0} value={f.devs} onChange={set('devs')} placeholder="Unlimited" /></div>
        <div className="field"><label>Team limit</label><input className="input" type="number" min={1} value={f.seats} onChange={set('seats')} placeholder="Unlimited" /></div>
        {!free && <div className="field"><label>Trial days</label><input className="input" type="number" min={0} max={90} value={f.trial} onChange={set('trial')} /></div>}
        {!free && <>
          <div className="field full"><label>Included promotions / month</label>
            <input className="input" value={f.credits} onChange={set('credits')} placeholder="featured:listing:7x1, bump:listing:1x4" />
            <span className="tiny muted">product:kind:days x count, comma-separated</span></div>
          <label className="switch-row full"><input type="checkbox" checked={f.active} onChange={set('active')} /> On sale</label>
        </>}
        <div className="full adm-modal__foot">
          <button type="button" className="btn btn--ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn--primary" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
        </div>
      </form>
    </AdminModal>
  );
}

const lim = (n: number | null) => (n == null ? '∞' : String(n));

/** Тариф у таблиці лише для читання; правка — олівцем. */
function PlanRow({ p, onEdit }: { p: Plan; onEdit: () => void }) {
  const free = p.audience === 'free';
  return (
    <tr className={p.active ? '' : 'is-off'}>
      <td data-label="Plan"><b>{p.name}</b><div className="tiny muted">{p.id} · {p.audience}{!free && !p.active ? ' · not on sale' : ''}</div></td>
      <td data-label="$ / month">{free ? '—' : fmtMoney(p.priceMonthCents)}</td>
      <td data-label="$ / year">{free ? '—' : fmtMoney(p.priceYearCents)}</td>
      <td data-label="Listings">{lim(p.maxListings)}</td>
      <td data-label="Projects">{lim(p.maxDevelopments)}</td>
      <td data-label="Team">{lim(p.maxSeats)}</td>
      <td data-label="Included / month" className="small">{free || p.credits.length === 0 ? '—' : creditsToText(p.credits)}</td>
      <td className="td--act">
        <button type="button" className="btn btn--sm btn--ghost btn--icon" title="Edit plan" aria-label={`Edit ${p.name}`} onClick={onEdit}>
          <Icon name="pencil" size={16} />
        </button>
      </td>
    </tr>
  );
}

/**
 * Вкладка Billing в адмінці (міграція 0072): ціни й ліміти тарифів, увімкнення лімітів,
 * ручний тариф (подарунок чи оплата переказом), усі підписки.
 */
export default function BillingAdmin() {
  const [data, setData] = useState<Data | null>(null);
  const [editPlan, setEditPlan] = useState<Plan | null>(null);
  const [granting, setGranting] = useState(false);
  const [error, setError] = useState('');
  const [grant, setGrant] = useState({ target: '', planId: '', until: '', note: '' });
  const [rev, setRev] = useState(0);
  // виняток з лімітів: null — закрито, інакше форма (target порожній — новий)
  const [ovr, setOvr] = useState<typeof EMPTY_OVERRIDE | null>(null);
  const [promo, setPromo] = useState<PromoForm | null>(null);

  const load = useCallback(async () => {
    const res = await fetch('/api/admin/billing');
    const d = await res.json().catch(() => ({}));
    if (!res.ok) { setError(d.unavailable ? 'Run migration 0072 to turn on plans.' : d.error ?? 'Could not load'); return; }
    setData(d); setRev((r) => r + 1);
  }, []);
  useEffect(() => { load(); }, [load]);

  const post = async (body: Record<string, unknown>, ok: string) => {
    const res = await fetch('/api/admin/billing', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) { toast(d.error ?? 'Something went wrong'); return false; }
    toast(ok); load(); return true;
  };

  const pgSubs = usePaged(data?.subscriptions ?? []);
  const pgOvr = usePaged(data?.overrides ?? []);
  const pgPromo = usePaged(data?.promoCodes ?? []);

  if (error) return <div className="panel"><p className="muted">{error}</p></div>;
  if (!data) return <SkPanel />;

  const paidPlans = data.plans.filter((p) => p.audience !== 'free');
  const planName = new Map(data.plans.map((p) => [p.id, p.name]));
  const live = data.subscriptions.filter((s) => ['active', 'trialing', 'past_due'].includes(s.status));
  const mrr = live.filter((s) => !s.manual && s.status !== 'trialing')
    .reduce((m, s) => m + (s.interval === 'year' ? Math.round(s.priceCents / 12) : s.priceCents), 0);

  return (
    <>
      <div className="stats">
        <div className="stat"><span className="muted small">Paying</span><b>{live.filter((s) => !s.manual && s.status !== 'trialing').length}</b></div>
        <div className="stat"><span className="muted small">On trial</span><b>{live.filter((s) => s.status === 'trialing').length}</b></div>
        <div className="stat"><span className="muted small">Granted</span><b>{live.filter((s) => s.manual).length}</b></div>
        <div className="stat"><span className="muted small">Monthly revenue</span><b>{fmtMoney(mrr)}</b></div>
      </div>

      <div className="panel">
        <h3>Limits</h3>
        <p className="small muted" style={{ margin: '6px 0 12px' }}>
          {data.enforce
            ? 'On: new listings and projects over the plan limit are saved hidden, as “Waiting for plan”; team members over the limit are blocked. Published items always stay online. Admins and accounts with no limits are never limited.'
            : 'Off: plans are on sale and limits are shown in the cabinet, but nothing is blocked yet.'}
          {' '}Payments: {PAYMENTS_LABEL[data.payments] ?? 'not connected'}.
        </p>
        <button type="button" className={`btn ${data.enforce ? 'btn--ghost' : 'btn--primary'}`}
          onClick={async () => await ask(data.enforce ? 'Stop enforcing plan limits?' : 'Start enforcing plan limits for everyone?')
            && post({ action: 'enforce', on: !data.enforce }, data.enforce ? 'Limits off' : 'Limits on')}>
          {data.enforce ? 'Turn limits off' : 'Turn limits on'}
        </button>
      </div>

      <div className="panel">
        <div className="fgroup__head" style={{ marginBottom: 6 }}>
          <h3>Unlimited publishing and extra slots</h3>
          <button type="button" className="btn btn--sm btn--primary" onClick={() => setOvr({ ...EMPTY_OVERRIDE })}>
            <Icon name="plus" size={16} /> Add account
          </button>
        </div>
        <p className="tiny muted" style={{ marginBottom: 12 }}>
          Give an agency or an independent agent unlimited publishing without a paid plan, or lift every limit
          for our own and pilot accounts. Extra slots are add-ons on top of the plan
          (e.g. +1 project for {fmtMoney(ADDON_SLOT_CENTS)} / month), set here by hand until card payments cover them.
        </p>
        {ovr && (
          <AdminModal title={ovr.target ? 'Edit limits' : 'Unlimited publishing'} sub="Applies at once; published items are never touched." onClose={() => setOvr(null)}>
            <form className="form-grid" onSubmit={async (e) => {
              e.preventDefault();
              const [kind, id] = ovr.target.split(':');
              if (await post({ action: 'override', kind, id, unlimited: ovr.mode === 'all',
                listings: ovr.mode === 'publishing' ? UNLIMITED_LISTINGS : ovr.mode === 'all' ? 0 : ovr.listings,
                developments: ovr.mode === 'all' ? 0 : ovr.developments, seats: ovr.mode === 'all' ? 0 : ovr.seats,
                note: ovr.note }, 'Limits saved')) setOvr(null);
            }}>
              <div className="field full"><label>Account</label>
                <Select className="input" required value={ovr.target} onChange={(e) => setOvr({ ...ovr, target: e.target.value })}>
                  <option value="">Agency or independent agent…</option>
                  {data.targets.map((x) => <option key={`${x.kind}:${x.id}`} value={`${x.kind}:${x.id}`}>{x.name} · {x.kind === 'agency' ? 'agency' : 'agent'}</option>)}
                </Select></div>
              <div className="field full"><label>What to give</label>
                <div className="crm-tabs" role="tablist">
                  {OVERRIDE_MODES.map((m) => (
                    <button key={m.v} type="button" role="tab" aria-selected={ovr.mode === m.v}
                      className={`crm-tab${ovr.mode === m.v ? ' is-on' : ''}`} onClick={() => setOvr({ ...ovr, mode: m.v })}>{m.label}</button>
                  ))}
                </div>
                <span className="small muted">{OVERRIDE_MODES.find((m) => m.v === ovr.mode)!.hint}</span>
              </div>
              {ovr.mode === 'extra' && <>
                <div className="field"><label>Extra projects</label>
                  <input className="input" type="number" min={0} max={1000} value={ovr.developments} onChange={(e) => setOvr({ ...ovr, developments: e.target.value })} /></div>
                <div className="field"><label>Extra listings</label>
                  <input className="input" type="number" min={0} max={1000} value={ovr.listings} onChange={(e) => setOvr({ ...ovr, listings: e.target.value })} /></div>
                <div className="field"><label>Extra team members</label>
                  <input className="input" type="number" min={0} max={1000} value={ovr.seats} onChange={(e) => setOvr({ ...ovr, seats: e.target.value })} /></div>
              </>}
              <div className="field full"><label>Note (why)</label>
                <input className="input" maxLength={300} value={ovr.note} onChange={(e) => setOvr({ ...ovr, note: e.target.value })} placeholder="Pilot developer, paid +1 project by transfer…" /></div>
              <div className="full adm-modal__foot">
                <button type="button" className="btn btn--ghost" onClick={() => setOvr(null)}>Cancel</button>
                <button className="btn btn--primary" disabled={!ovr.target}>Save</button>
              </div>
            </form>
          </AdminModal>
        )}
        {!data.overrides?.length ? <p className="muted small">Every account follows its plan.</p> : (
          <div className="promo__table">
            <table className="table">
              <thead><tr><th>Account</th><th>Limits</th><th>Note</th><th>Updated</th><th /></tr></thead>
              <tbody>
                {pgOvr.rows.map((o) => (
                  <tr key={`${o.kind}:${o.id}`}>
                    <td data-label="Account">{o.name || '—'}<div className="tiny muted">{o.kind}</div></td>
                    <td data-label="Limits"><span className={`pill ${o.unlimited || unlimitedListings(o) ? 'pill--ink' : 'pill--off'}`}>{overrideText(o)}</span></td>
                    <td className="small" data-label="Note">{o.note || '—'}</td>
                    <td className="small" data-label="Updated">{fmtDate(o.updatedAt)}</td>
                    <td className="td--act">
                      <RowActions actions={[
                        { label: 'Edit', icon: 'pencil', onClick: () => setOvr({ target: `${o.kind}:${o.id}`, mode: modeOf(o),
                          listings: unlimitedListings(o) ? '0' : String(o.listings), developments: String(o.developments), seats: String(o.seats), note: o.note }) },
                        { label: 'Back to plan limits', icon: 'trash', danger: true,
                          onClick: async () => { if (await ask(`Put ${o.name} back on its plan limits? Published items stay online.`, { ok: 'Remove', danger: true })) post({ action: 'clearOverride', kind: o.kind, id: o.id }, 'Back to plan limits'); } },
                      ]} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {pgOvr.pager}
          </div>
        )}
      </div>

      <div className="panel">
        <div className="fgroup__head" style={{ marginBottom: 6 }}>
          <h3>Promo codes</h3>
          {data.promoCodes != null && (
            <button type="button" className="btn btn--sm btn--primary" onClick={() => setPromo({ ...NEW_PROMO })}>
              <Icon name="plus" size={16} /> New code
            </button>
          )}
        </div>
        <p className="tiny muted" style={{ marginBottom: 12 }}>
          A code gives the plan for a number of days, with no card. The agency owner enters it on the Plan tab,
          or opens the invite link and the code is filled in. One code per account.
        </p>
        {promo && (
          <AdminModal title={promo.isNew ? 'New promo code' : `Edit ${promo.code}`} sub="Changes apply to new redemptions; plans already given keep their dates." onClose={() => setPromo(null)}>
            <form className="form-grid" onSubmit={async (e) => {
              e.preventDefault();
              const ok = await post({ action: 'promo', isNew: promo.isNew, promo: {
                code: promo.code, planId: promo.planId, days: Number(promo.days), audience: promo.audience,
                maxUses: promo.maxUses === '' ? null : Number(promo.maxUses),
                expiresAt: promo.expires ? `${promo.expires}T23:59:59Z` : null, active: promo.active, note: promo.note,
              } }, promo.isNew ? 'Code created' : 'Code saved');
              if (ok) setPromo(null);
            }}>
              <div className="field"><label>Code</label>
                <input className="input" required pattern="[A-Za-z0-9-]{3,32}" maxLength={32} disabled={!promo.isNew} value={promo.code}
                  onChange={(e) => setPromo({ ...promo, code: e.target.value.toUpperCase().replace(/\s+/g, '') })} placeholder="FOUNDING90" /></div>
              <div className="field"><label>Plan</label>
                <Select className="input" required value={promo.planId} onChange={(e) => setPromo({ ...promo, planId: e.target.value })}>
                  {paidPlans.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.audience})</option>)}
                </Select></div>
              <div className="field"><label>Free for, days</label>
                <input className="input" type="number" inputMode="numeric" min={1} max={365} required value={promo.days} onChange={(e) => setPromo({ ...promo, days: e.target.value })} /></div>
              <div className="field"><label>Who can use it</label>
                <Select className="input" value={promo.audience} onChange={(e) => setPromo({ ...promo, audience: e.target.value as PromoForm['audience'] })}>
                  <option value="agency">Agencies</option>
                  <option value="agent">Independent agents</option>
                  <option value="any">Anyone</option>
                </Select></div>
              <div className="field"><label>Max uses (empty — no limit)</label>
                <input className="input" type="number" inputMode="numeric" min={1} value={promo.maxUses} onChange={(e) => setPromo({ ...promo, maxUses: e.target.value })} /></div>
              <div className="field"><label>Valid until (empty — no end)</label>
                <input className="input" type="date" value={promo.expires} onChange={(e) => setPromo({ ...promo, expires: e.target.value })} /></div>
              <div className="switch-row full">
                <span className="switch-row__label">Active<span className="small muted"> — paused codes can’t be used</span></span>
                <button type="button" role="switch" aria-checked={promo.active} aria-label="Active"
                  className={`switch${promo.active ? ' is-on' : ''}`} onClick={() => setPromo({ ...promo, active: !promo.active })} />
              </div>
              <div className="field full"><label>Note (for the team)</label>
                <input className="input" maxLength={300} value={promo.note} onChange={(e) => setPromo({ ...promo, note: e.target.value })} placeholder="Founding partners, LinkedIn post 9 Dec…" /></div>
              <div className="full adm-modal__foot">
                <button type="button" className="btn btn--ghost" onClick={() => setPromo(null)}>Cancel</button>
                <button className="btn btn--primary" disabled={promo.code.length < 3 || !promo.planId}>{promo.isNew ? 'Create' : 'Save'}</button>
              </div>
            </form>
          </AdminModal>
        )}
        {data.promoCodes == null ? <p className="muted small">Run migration 0095 to turn on promo codes.</p>
          : !data.promoCodes.length ? <p className="muted small">No promo codes yet.</p> : (
          <div className="promo__table">
            <table className="table">
              <thead><tr><th>Code</th><th>Plan</th><th>Free for</th><th>Used</th><th>Valid until</th><th>Status</th><th /></tr></thead>
              <tbody>
                {pgPromo.rows.map((p) => {
                  const st = promoState(p);
                  return (
                    <tr key={p.code}>
                      <td data-label="Code"><b>{p.code}</b>{p.note && <div className="tiny muted">{p.note}</div>}</td>
                      <td data-label="Plan">{planName.get(p.planId) ?? p.planId}<div className="tiny muted">{p.audience === 'any' ? 'anyone' : p.audience === 'agency' ? 'agencies' : 'independent agents'}</div></td>
                      <td className="small" data-label="Free for">{p.days} days</td>
                      <td className="small" data-label="Used">{p.uses}{p.maxUses != null && ` / ${p.maxUses}`}</td>
                      <td className="small" data-label="Valid until">{p.expiresAt ? fmtDate(p.expiresAt) : '—'}</td>
                      <td data-label="Status"><span className={`pill ${st.cls}`}>{st.label}</span></td>
                      <td className="td--act">
                        <RowActions actions={[
                          { label: 'Copy invite link', icon: 'link', onClick: async () => {
                            try { await navigator.clipboard.writeText(promoLink(p.code)); toast('Link copied'); } catch { toast(promoLink(p.code)); }
                          } },
                          { label: 'Edit', icon: 'pencil', onClick: () => setPromo({ isNew: false, code: p.code, planId: p.planId, days: String(p.days),
                            audience: p.audience, maxUses: p.maxUses == null ? '' : String(p.maxUses), expires: p.expiresAt ? p.expiresAt.slice(0, 10) : '', active: p.active, note: p.note }) },
                          { label: p.active ? 'Pause code' : 'Turn code on', icon: p.active ? 'eye' : 'play', menu: true,
                            onClick: () => post({ action: 'promo', isNew: false, promo: { ...p, active: !p.active } }, p.active ? 'Code paused' : 'Code is on') },
                          { label: 'Delete code', icon: 'trash', danger: true,
                            onClick: async () => { if (await ask(`Delete ${p.code}? Plans already given by it stay until their dates.`, { ok: 'Delete', danger: true })) post({ action: 'promoDelete', code: p.code }, 'Code deleted'); } },
                        ]} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {pgPromo.pager}
          </div>
        )}
      </div>

      <div className="panel plan-admin">
        <h3 style={{ marginBottom: 6 }}>Plans</h3>
        <p className="tiny muted" style={{ marginBottom: 12 }}>
          ∞ = unlimited. A new price applies to new subscriptions and plan switches; current subscribers keep theirs.
        </p>
        {editPlan && <PlanForm key={editPlan.id} p={editPlan} onSaved={load} onClose={() => setEditPlan(null)} />}
        <div className="promo__table">
          <table className="table">
            <thead><tr><th>Plan</th><th>$ / month</th><th>$ / year</th><th>Listings</th><th>Projects</th><th>Team</th><th>Included / month</th><th /></tr></thead>
            <tbody>{data.plans.map((p) => <PlanRow key={`${p.id}-${rev}`} p={p} onEdit={() => setEditPlan(p)} />)}</tbody>
          </table>
        </div>
      </div>

      <div className="panel">
        <div className="fgroup__head" style={{ marginBottom: 12 }}>
          <h3>Subscriptions</h3>
          <button type="button" className="btn btn--sm btn--primary" onClick={() => setGranting(true)}>
            <Icon name="plus" size={16} /> Grant a plan
          </button>
        </div>
        {granting && (
          <AdminModal title="Grant a plan" sub="For partners or bank transfers: the plan works until the date, no card needed." onClose={() => setGranting(false)}>
            <form className="form-grid" onSubmit={async (e) => {
              e.preventDefault();
              const [kind, id] = grant.target.split(':');
              if (await post({ action: 'grant', kind, id, planId: grant.planId, until: `${grant.until}T23:59:59Z`, note: grant.note }, 'Plan granted')) {
                setGrant({ target: '', planId: '', until: '', note: '' });
                setGranting(false);
              }
            }}>
              <div className="field full"><label>Account</label>
                <Select className="input" required value={grant.target} onChange={(e) => setGrant({ ...grant, target: e.target.value })}>
                  <option value="">Agency or independent agent…</option>
                  {data.targets.map((x) => <option key={`${x.kind}:${x.id}`} value={`${x.kind}:${x.id}`}>{x.name} · {x.kind === 'agency' ? 'agency' : 'agent'}</option>)}
                </Select></div>
              <div className="field"><label>Plan</label>
                <Select className="input" required value={grant.planId} onChange={(e) => setGrant({ ...grant, planId: e.target.value })}>
                  <option value="">Plan…</option>
                  {paidPlans.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.audience})</option>)}
                </Select></div>
              <div className="field"><label>Until</label>
                <input className="input" type="date" required value={grant.until} onChange={(e) => setGrant({ ...grant, until: e.target.value })} /></div>
              <div className="field full"><label>Note (why)</label>
                <input className="input" maxLength={300} value={grant.note} onChange={(e) => setGrant({ ...grant, note: e.target.value })} placeholder="Early partner, paid by transfer…" /></div>
              <div className="full adm-modal__foot">
                <button type="button" className="btn btn--ghost" onClick={() => setGranting(false)}>Cancel</button>
                <button className="btn btn--primary" disabled={!grant.target || !grant.planId || !grant.until}>Grant</button>
              </div>
            </form>
          </AdminModal>
        )}
        {data.subscriptions.length === 0 ? <p className="muted small">No subscriptions yet.</p> : (
          <div className="promo__table">
            <table className="table">
              <thead><tr><th>Account</th><th>Plan</th><th>Status</th><th>Price</th><th>Period ends</th><th>Since</th><th /></tr></thead>
              <tbody>
                {pgSubs.rows.map((s) => (
                  <tr key={s.id}>
                    <td data-label="Account">{s.subjectName || '—'}<div className="tiny muted">{s.subjectKind}</div></td>
                    <td data-label="Plan">{planName.get(s.planId) ?? s.planId}{s.note && <div className="tiny muted">{s.note}</div>}</td>
                    <td data-label="Status">
                      <span className={`pill ${['active', 'trialing'].includes(s.status) ? 'pill--on' : 'pill--off'}`}>{s.manual ? 'Granted' : STATUS_LABEL[s.status]}</span>
                      {s.cancelAtPeriodEnd && <div className="tiny muted">cancels at period end</div>}
                    </td>
                    <td data-label="Price">{s.manual ? '—' : `${fmtMoney(s.priceCents, s.currency)} / ${s.interval}`}</td>
                    <td className="small" data-label="Period ends">{s.periodEnd ? fmtDate(s.periodEnd) : '—'}</td>
                    <td className="small" data-label="Since">{fmtDate(s.createdAt)}</td>
                    <td className="td--act">
                      <RowActions actions={[
                        ...(!s.manual && s.stripeSubscription ? [s.provider === 'paypal'
                          ? { label: 'Open in PayPal', icon: 'paypal', newTab: true,
                            href: `https://www.${data.payments === 'paypal-test' ? 'sandbox.' : ''}paypal.com/billing/subscriptions/${s.stripeSubscription}` }
                          : { label: 'Open in Stripe', icon: 'link', newTab: true,
                            href: `https://dashboard.stripe.com/${(data.stripe ?? (data.payments === 'stripe-test' ? 'test' : 'live')) === 'test' ? 'test/' : ''}subscriptions/${s.stripeSubscription}` }] : []),
                        ...(s.manual && s.status === 'active' ? [{ label: 'Remove granted plan', icon: 'trash', danger: true,
                          onClick: async () => { if (await ask(`Remove the granted plan from ${s.subjectName}?`, { ok: 'Remove', danger: true })) post({ action: 'revoke', id: s.id }, 'Plan removed'); } }] : []),
                      ]} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {pgSubs.pager}
          </div>
        )}
      </div>
    </>
  );
}
