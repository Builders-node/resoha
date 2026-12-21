'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import AdminModal from './AdminModal';
import Avatar from './Avatar';
import Icon from './Icon';
import { Sk, SkInline } from './Skeleton';
import { toast } from './Toaster';
import { fmtDate, fmtNumber, fmtUsd } from '@/lib/format';
import { agencyRoleOf, roleLabel } from '@/lib/teamRoles';
import type { PersonStats } from '@/lib/adminPerson';
import { UNLIMITED_LISTINGS, unlimitedListings } from '@/lib/billingShared';
import { ask } from './Confirm';
import { sourceLabel, type FirstTouch } from '@/lib/firstTouch';
import type { Agent } from '@/lib/types';

/**
 * «Account details» у People: клік по рядку відкриває все про акаунт —
 * коли зареєструвався і заходив, оголошення, заявки, угоди, відгуки, тариф, просування.
 * Лише читання; правка — кнопкою «Edit profile» (та сама модалка, що й олівець у рядку).
 */
export default function PersonDetails({ user: u, onClose, onEdit }: {
  user: Agent; onClose: () => void; onEdit: () => void;
}) {
  const [s, setS] = useState<PersonStats | null>(null);
  const [failed, setFailed] = useState(false);

  const [rev, setRev] = useState(0);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    fetch(`/api/admin?section=person&id=${u.id}`).then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => { if (live) setS(d.stats); }).catch(() => live && setFailed(true));
    return () => { live = false; };
  }, [u.id, rev]);

  /** «Unlimited publishing»: оголошення без ліміту, без платного тарифу. Для людини в агенції — на всю агенцію. */
  async function togglePublishing() {
    const p = s?.plan;
    if (!p) return;
    const o = p.override;
    const on = !unlimitedListings(o);
    const who = p.subject === 'agency' ? `${u.agency || 'their agency'} (the whole agency)` : u.name;
    if (!await ask(on ? `Give ${who} unlimited publishing? Projects and team members stay on the plan.`
      : `Put ${who} back on the plan’s listing limit? Published listings stay; new ones over the limit wait.`,
    { ok: on ? 'Unlimited publishing' : 'Back to the limit' })) return;
    setBusy(true);
    const body = on || o.developments || o.seats
      ? { action: 'override', kind: p.subject, id: p.subjectId, unlimited: false, listings: on ? UNLIMITED_LISTINGS : 0,
        developments: o.developments, seats: o.seats, note: `From People · ${u.name}` }
      : { action: 'clearOverride', kind: p.subject, id: p.subjectId };
    const r = await fetch('/api/admin/billing', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    setBusy(false);
    toast(r.ok ? (on ? 'Unlimited publishing on' : 'Listing limit is back') : j.error ?? 'Something went wrong');
    if (r.ok) setRev((n) => n + 1);
  }

  const realtor = u.role === 'agent';
  const copy = (v: string) => navigator.clipboard?.writeText(v).then(() => toast('Copied'), () => {});
  const status = !u.active ? <span className="pill pill--bad">Suspended</span>
    : realtor && !u.verified ? <span className="pill pill--warn">Unverified</span>
      : <span className="pill pill--on">Active</span>;

  // плитки: ріелтору — робота з оголошеннями й заявками, покупцю — що він зберіг і кому писав
  const kpis: { label: string; ico: string; value: React.ReactNode; hint?: React.ReactNode }[] = !s ? [] : realtor ? [
    { label: 'Listings', ico: 'home', value: fmtNumber(s.listings.total),
      hint: `${fmtNumber(s.listings.live)} live · ${fmtNumber(s.listings.hidden)} hidden${s.listings.pending ? ` · ${s.listings.pending} on review` : ''}` },
    { label: 'Views', ico: 'eye', value: fmtNumber(s.listings.views),
      hint: s.last30 ? `${fmtNumber(s.last30.views)} in the last 30 days` : 'All time' },
    { label: 'Enquiries', ico: 'inbox', value: fmtNumber(s.leads.total),
      hint: `${fmtNumber(s.leads.new)} new · ${fmtNumber(s.leads.last30)} in 30 days` },
    { label: 'Deals', ico: 'handshake', value: fmtNumber(s.leads.deals),
      hint: s.leads.total ? `${Math.round((s.leads.deals / s.leads.total) * 100)}% of enquiries · ${fmtNumber(s.leads.lost)} lost` : 'No enquiries yet' },
    { label: 'Reviews', ico: 'star', value: <>{fmtNumber(s.reviews.count)}{s.reviews.avg != null && <span className="unit"> · {s.reviews.avg.toFixed(1)}</span>}</>,
      hint: s.reviews.count ? 'Average rating out of 5' : 'No reviews yet' },
    { label: 'Answered in 24h', ico: 'clock', value: s.leads.answered24 == null ? '—' : <>{Math.round(s.leads.answered24 * 100)}<span className="unit">%</span></>,
      hint: s.leads.medianHours == null ? 'No answered enquiries yet' : `Median reply ${fmtHours(s.leads.medianHours)}` },
    { label: 'Contacts, 30 days', ico: 'phone', value: s.last30 ? fmtNumber(s.last30.contacts) : '—',
      hint: 'Call, WhatsApp and form taps' },
    { label: 'Viewings booked', ico: 'calendar', value: fmtNumber(s.leads.visits), hint: 'Enquiries through the visit calendar' },
  ] : [
    { label: 'Saved listings', ico: 'heart', value: s.private ? fmtNumber(s.private.favorites) : '—', hint: 'Hearts on listings' },
    { label: 'Saved searches', ico: 'bell', value: s.private ? fmtNumber(s.private.savedSearches) : '—', hint: 'Alerts about new listings' },
    { label: 'Enquiries sent', ico: 'inbox', value: fmtNumber(s.sent), hint: 'Messages and viewings with realtors' },
    { label: 'Reviews written', ico: 'star', value: fmtNumber(s.reviews.written), hint: 'About realtors' },
  ];

  const providers = s?.private?.providers.map((p) => (p === 'email' ? 'Email and password' : p[0].toUpperCase() + p.slice(1))).join(', ');

  return (
    <AdminModal wide title="Account details" sub={<>Changes go through <b>Edit profile</b> or the row menu; publishing limits switch right here.</>} onClose={onClose}>
      <div className="acc">
        <div className="acc__head">
          <Avatar src={u.avatar} name={u.name} className="ava--72" />
          <div className="acc__who">
            <b className="acc__name">{u.name}{u.verified && <Icon name="verified" size={20} className="ico adm-verified" aria-hidden={false} role="img" aria-label="Verified" />}</b>
            <span className="small muted">{u.email}</span>
            <div className="adm-pills">
              <span className="pill pill--off">{realtor ? 'Realtor' : 'Buyer'}</span>
              {u.isOwner && <span className="pill pill--off">Owner</span>}
              {u.isAdmin && <span className="pill pill--ink">Admin</span>}
              {u.isAuthor && <span className="pill pill--off">Author</span>}
              {status}
            </div>
          </div>
        </div>

        {failed ? (
          <p className="small muted">Couldn’t load the numbers. Close the window and try again.</p>
        ) : (
          <div className="acc__kpis">
            {(s ? kpis : Array.from({ length: realtor ? 8 : 4 }, () => null)).map((k, i) => k ? (
              <div key={k.label} className="acc__kpi">
                <span className="acc__kpi-l">{k.label}<Icon name={k.ico} size={20} /></span>
                <b>{k.value}</b>
                {k.hint && <span className="small muted">{k.hint}</span>}
              </div>
            ) : <Sk key={i} className="acc__kpi acc__kpi--sk" />)}
          </div>
        )}

        <h4 className="acc__title">Account</h4>
        <dl className="log-dl acc__dl">
          <div><dt>Joined</dt><dd>{fmtDate(u.createdAt)}<span className="small muted">{ago(u.createdAt)}</span></dd></div>
          <div>
            <dt>Came from</dt>
            <dd>{!s ? <SkInline width={160} /> : !s.private
              ? <span className="muted">Not available yet</span>
              : <CameFrom ft={s.private.signupSource} />}</dd>
          </div>
          <div>
            <dt>Last sign-in</dt>
            <dd>{!s ? <SkInline width={140} /> : s.private?.lastSignInAt
              ? <>{fmtDate(s.private.lastSignInAt)}<span className="small muted">{ago(s.private.lastSignInAt)}</span></>
              : <span className="muted">{s.private ? 'Never signed in' : 'Not available yet'}</span>}</dd>
          </div>
          <div>
            <dt>Sign-in</dt>
            <dd>{!s ? <SkInline width={140} /> : s.private
              ? <>{providers || '—'}<span className="small muted">{s.private.emailConfirmedAt ? 'email confirmed' : 'email not confirmed'}</span></>
              : <span className="muted">Not available yet</span>}</dd>
          </div>
          <div><dt>Phone</dt><dd>{u.phone || <span className="muted">Not provided</span>}</dd></div>
          <div><dt>WhatsApp</dt><dd>{u.whatsapp || <span className="muted">Not provided</span>}</dd></div>
          {realtor && (
            <>
              <div>
                <dt>Agency</dt>
                <dd>{u.agencyId
                  ? <>{u.agency}<span className="small muted">{roleLabel(agencyRoleOf(u))}</span><Link href={`/agency/${u.agencyId}`} className="link-under small" target="_blank">Open page</Link></>
                  : <span className="muted">Independent</span>}</dd>
              </div>
              <div>
                <dt>Plan</dt>
                <dd>{!s ? <SkInline width={140} /> : s.plan
                  ? <>{s.plan.name}
                    <span className={`pill ${s.plan.status === 'active' || s.plan.status === 'trialing' ? 'pill--on' : s.plan.status === 'past_due' || s.plan.status === 'unpaid' ? 'pill--bad' : 'pill--off'}`}>{planStatus(s.plan.status, s.plan.manual)}</span>
                    {s.plan.until && <span className="small muted">until {fmtDate(s.plan.until)}</span>}
                    {s.plan.subject === 'agency' && <span className="small muted">through the agency</span>}</>
                  : <span className="muted">Not available</span>}</dd>
              </div>
              <div>
                <dt>Publishing</dt>
                <dd>{!s ? <SkInline width={140} /> : !s.plan ? <span className="muted">Not available</span> : <>
                  {s.plan.override.unlimited ? 'No limits'
                    : unlimitedListings(s.plan.override) ? 'Unlimited' : 'Plan limit'}
                  <span className="small muted">{s.plan.override.unlimited ? 'set in Billing'
                    : s.plan.subject === 'agency' ? 'for the whole agency' : 'no paid plan needed'}</span>
                  {!s.plan.override.unlimited && (
                    <button type="button" role="switch" aria-checked={unlimitedListings(s.plan.override)} aria-label="Unlimited publishing"
                      title="Unlimited publishing" disabled={busy}
                      className={`switch${unlimitedListings(s.plan.override) ? ' is-on' : ''}`} onClick={togglePublishing} />
                  )}
                </>}</dd>
              </div>
              <div>
                <dt>Verification</dt>
                <dd>{u.verified ? 'Verified' : 'Not verified'}
                  {s?.verification && <span className="small muted">last request {s.verification.status} · {fmtDate(s.verification.at)}</span>}
                  {s && !s.verification && !u.verified && <span className="small muted">no documents sent</span>}</dd>
              </div>
              <div>
                <dt>Promotions</dt>
                <dd>{!s ? <SkInline width={140} /> : s.promotions.total
                  ? <>{fmtNumber(s.promotions.active)} running<span className="small muted">{fmtNumber(s.promotions.total)} paid · {fmtUsd(s.promotions.spentCents / 100)} spent</span></>
                  : <span className="muted">None yet</span>}</dd>
              </div>
              {s && s.developers.length > 0 && (
                <div>
                  <dt>Developers</dt>
                  <dd>{s.developers.map((d) => <Link key={d.id} href={`/developers/${d.slug}`} className="link-under" target="_blank">{d.name}</Link>)}</dd>
                </div>
              )}
              <div><dt>Experience</dt><dd>{u.experience ? `${u.experience} years` : <span className="muted">Not provided</span>}{u.languages.length > 0 && <span className="small muted">{u.languages.join(', ')}</span>}</dd></div>
              {s && s.leads.lastAt && <div><dt>Last enquiry</dt><dd>{fmtDate(s.leads.lastAt)}<span className="small muted">{ago(s.leads.lastAt)}</span></dd></div>}
            </>
          )}
          <div>
            <dt>Account ID</dt>
            <dd className="log-dl__id">
              <code>{u.id}</code>
              <button type="button" className="btn btn--sm btn--ghost btn--icon" onClick={() => copy(u.id)} title="Copy ID" aria-label="Copy ID">
                <Icon name="copy" size={16} />
              </button>
            </dd>
          </div>
        </dl>

        {s && s.history.length > 0 && (
          <>
            <h4 className="acc__title">Admin history</h4>
            <ul className="acc__log">
              {s.history.map((e) => (
                <li key={e.id}>
                  <span className="pill pill--off">{e.action}</span>
                  <span className="small muted acc__log-who">{e.actorName || 'admin'}{e.reason ? ` · “${e.reason}”` : ''}</span>
                  <span className="small muted">{fmtDate(e.createdAt)}</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>

      <div className="adm-modal__foot">
        {realtor
          ? <Link href={`/agents/${u.id}`} className="link-under" target="_blank">Open public profile</Link>
          : <button type="button" className="link-under" onClick={onClose}>Close</button>}
        <button type="button" className="btn btn--primary" onClick={onEdit}>
          <Icon name="pencil" size={18} /> Edit profile
        </button>
      </div>
    </AdminModal>
  );
}

/** «3 days ago», «2 months ago» — рядом із датою, щоб не рахувати в голові */
function ago(iso: string) {
  const d = Math.floor((Date.now() - Date.parse(iso)) / 86400e3);
  if (d < 1) return 'today';
  if (d < 2) return 'yesterday';
  if (d < 31) return `${d} days ago`;
  const m = Math.floor(d / 30.4);
  if (m < 12) return `${m} ${m === 1 ? 'month' : 'months'} ago`;
  const y = Math.floor(d / 365);
  return `${y} ${y === 1 ? 'year' : 'years'} ago`;
}

const fmtHours = (h: number) => (h < 1 ? `${Math.max(1, Math.round(h * 60))} min` : h < 48 ? `${Math.round(h)} h` : `${Math.round(h / 24)} days`);

const planStatus = (s: string, manual: boolean) =>
  manual ? 'Granted' : s === 'free' ? 'Free' : s === 'trialing' ? 'Trial' : s === 'past_due' ? 'Payment due' : s[0].toUpperCase() + s.slice(1).replace(/_/g, ' ');

const SOURCE_TONE = { ad: 'pill--warn', search: 'pill--info', social: 'pill--violet', campaign: 'pill--info', link: 'pill--off', direct: 'pill--off', invite: 'pill--ink' } as const;
const VIA = { email: 'signed up with email', google: 'signed up with Google', invite: 'activated an invitation' } as Record<string, string>;

/** «Came from»: джерело пілюлею, поруч — кампанія, сайт-джерело і перша сторінка */
function CameFrom({ ft }: { ft: FirstTouch | null }) {
  if (!ft) return <><span className="pill pill--off">Unknown</span><span className="small muted">signed up before sources were recorded</span></>;
  const src = sourceLabel(ft);
  const bits = [
    ft.c && `campaign “${ft.c}”`,
    ft.r && (ft.s ? `from ${ft.r}` : ft.r.includes('/') ? ft.r : ''),
    ft.l && `landed on ${ft.l}`,
    ft.via && VIA[ft.via],
  ].filter(Boolean);
  return (
    <>
      <span className={`pill ${SOURCE_TONE[src.kind]}`}>{src.label}</span>
      {bits.length > 0 && <span className="small muted acc__src">{bits.join(' · ')}</span>}
    </>
  );
}
