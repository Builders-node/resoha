'use client';
import { useEffect, useState } from 'react';
import AdminModal from './AdminModal';
import Icon from './Icon';
import { SkRows } from './Skeleton';
import { toast } from './Toaster';
import { useLang, useT } from './LangProvider';
import { openAuth } from '@/lib/auth-modal';
import { nListings } from '@/lib/format';
import type { ClaimContact, ClaimDone, ClaimInfo, ClaimSuggestion } from '@/lib/listingClaimsShared';

/**
 * «Это ваше?» у импортированных объявлений (миграция 0116). Человек выбирает свой email из тех,
 * что стоят на объявлениях (видны маскированными), получает код и забирает объявления в свой аккаунт.
 * Плашка на странице агенции; в кабинете риелтора — `ClaimSuggest` (по почте и телефону аккаунта).
 */
export default function ClaimListings({ agencyId, info: initial = null }: {
  agencyId: string;
  info?: ClaimInfo | null;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);

  return (
    <>
      <div className="claim-bar">
        <span className="claim-bar__ico"><Icon name="key" size={20} /></span>
        <div className="claim-bar__txt">
          <b>{t('Is this your agency?')}</b>
          <span>{t('These listings were imported from the agency’s website. Confirm your work email and manage them yourself, free.')}</span>
        </div>
        <button type="button" className="btn btn--primary btn--sm" onClick={() => setOpen(true)}>{t('Claim listings')}</button>
      </div>
      {open && <ClaimModal agencyId={agencyId} initial={initial} onClose={() => setOpen(false)} />}
    </>
  );
}

/**
 * Кабинет риелтора (миграция 0117): импортированные объявления, где стоит почта или телефон аккаунта.
 * Ничего не нашлось — ничего не рисуем. Совпала почта аккаунта — объявления переходят сразу, без кода.
 */
export function ClaimSuggest() {
  const t = useT();
  const lang = useLang();
  const [list, setList] = useState<ClaimSuggestion[]>([]);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    fetch('/api/listing-claims?suggest=1').then((r) => r.json())
      .then((d) => setList(d.suggestions ?? [])).catch(() => setList([]));
  }, []);

  if (!list.length) return null;
  const total = list.reduce((n, c) => n + c.listings, 0);
  const byEmail = list.some((c) => c.match === 'email');

  return (
    <>
      <div className="claim-bar claim-bar--dash">
        <span className="claim-bar__ico"><Icon name="key" size={20} /></span>
        <div className="claim-bar__txt">
          <b>{t('We found {things} that may be yours', { things: nListings(total, lang) })}</b>
          <span>{byEmail
            ? t('They were imported with your email. Claim them and manage them from this dashboard.')
            : t('They were imported with your phone number. Confirm the email on them and manage them from this dashboard.')}</span>
        </div>
        <button type="button" className="btn btn--primary btn--sm" onClick={() => setOpen(true)}>{t('Review')}</button>
      </div>
      {open && <ClaimModal suggestions={list} onClose={() => setOpen(false)} />}
    </>
  );
}

function ClaimModal({ agencyId = '', initial = null, suggestions, onClose }: {
  agencyId?: string; initial?: ClaimInfo | null; suggestions?: ClaimSuggestion[]; onClose: () => void;
}) {
  const t = useT();
  const lang = useLang();
  const [info, setInfo] = useState<ClaimInfo | null | undefined>(
    suggestions ? { agency: { id: '', name: '', brand: '' }, contacts: suggestions } : initial ?? undefined);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [signIn, setSignIn] = useState(false);
  const [pending, setPending] = useState<{ id: string; masked: string; ref: string } | null>(null);
  const [code, setCode] = useState('');
  const [done, setDone] = useState<ClaimDone | null>(null);

  useEffect(() => {
    if (initial || suggestions) return;
    fetch(`/api/listing-claims?agency=${agencyId}`).then((r) => r.json())
      .then((d) => setInfo(d.info ?? null)).catch(() => setInfo(null));
  }, [agencyId, initial, suggestions]);

  async function post(body: Record<string, unknown>) {
    const res = await fetch('/api/listing-claims', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    return { ok: res.ok, d: await res.json().catch(() => ({})) };
  }

  async function start(c: ClaimContact) {
    setBusy(c.ref); setError('');
    const { ok, d } = await post({ action: 'start', agencyId: (c as Partial<ClaimSuggestion>).agencyId ?? agencyId, ref: c.ref });
    setBusy('');
    if (d.signIn) { setSignIn(true); return; }
    if (!ok) { setError(t(d.error ?? 'Something went wrong')); return; }
    if (d.done) { setDone(d.done); return; }
    setPending({ id: d.id, masked: d.masked, ref: c.ref }); setCode('');
  }

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    if (!pending) return;
    setBusy('verify'); setError('');
    const { ok, d } = await post({ action: 'verify', id: pending.id, code });
    setBusy('');
    if (ok && d.done) { setDone(d.done); return; }
    setError(d.error === 'Wrong code'
      ? (d.left > 0 ? t('Wrong code. {n} tries left.', { n: d.left }) : t('Too many wrong codes. Ask for a new one.'))
      : t(d.error ?? 'Something went wrong'));
  }

  const picked = suggestions?.find((c) => c.ref === pending?.ref);
  const name = info?.agency.name || picked?.agency || done?.agency || '';
  const title = done ? t('Listings claimed') : t('Claim listings');

  return (
    <AdminModal title={title} sub={name} onClose={onClose}>
      {done ? (
        <div className="lclaim">
          <div className="lclaim__done">
            <span className="lclaim__ok"><Icon name="check" size={28} /></span>
            <b>{t('{things} are now in your account', { things: nListings(done.listings, lang) })}</b>
            <span>{done.whole
              ? t('You own {name} on Hogarli now: edit the listings, the agency profile and invite your team.', { name: done.agency ?? name })
              : t('They stay under {name}. Edit them, answer enquiries and add new ones from your dashboard.', { name: done.agency ?? name })}</span>
          </div>
          <div className="adm-modal__foot">
            <a className="btn btn--primary" href="/agent?tab=listings">{t('Open my dashboard')}</a>
          </div>
        </div>
      ) : info === undefined ? (
        <SkRows n={2} title={false} />
      ) : info === null ? (
        <p className="muted">{t('These listings have already been claimed. If they’re yours, write to Hogarli.')}</p>
      ) : signIn ? (
        <div className="lclaim">
          <p className="lclaim__lead">{t('Sign in or create a free realtor account first. Then come back here and confirm your email.')}</p>
          <div className="adm-modal__foot">
            <button type="button" className="linkbtn link-under" onClick={() => openAuth('login', 'agent')}>{t('Sign in')}</button>
            <button type="button" className="btn btn--primary" onClick={() => openAuth('signup', 'agent')}>{t('Create an account')}</button>
          </div>
        </div>
      ) : pending ? (
        <form className="lclaim" onSubmit={verify}>
          <p className="lclaim__lead">{t('We sent a 6-digit code to {email}. It works for 15 minutes.', { email: pending.masked })}</p>
          <div className="field">
            <label htmlFor="lclaim-code">{t('Code from the email')}</label>
            <input id="lclaim-code" className="input lclaim__code" inputMode="numeric" autoComplete="one-time-code"
              maxLength={6} value={code} autoFocus onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />
          </div>
          {error && <div className="err-text small">{error}</div>}
          <div className="adm-modal__foot">
            <button type="button" className="linkbtn link-under" disabled={!!busy}
              onClick={() => { const c = info.contacts.find((x) => x.ref === pending.ref); if (c) { start(c); toast(t('New code sent')); } }}>
              {t('Send a new code')}
            </button>
            <button className="btn btn--primary" disabled={code.length !== 6 || !!busy}>
              {busy === 'verify' ? t('Checking…') : t('Confirm')}
            </button>
          </div>
        </form>
      ) : (
        <div className="lclaim">
          <p className="lclaim__lead">
            {suggestions
              ? t('These imported listings carry your email or phone. If the email is the one you signed in with, they move right away; otherwise we send a code to that email.')
              : t('Pick the email you use for these listings. We send a code there, and once you enter it the listings move to your account.')}
          </p>
          <div className="onb__rows">
            {info.contacts.map((c) => {
              const s = c as Partial<ClaimSuggestion>;
              return (
              <button key={(s.agencyId ?? '') + c.ref} type="button" className="onb__row lclaim__row" disabled={!!busy} onClick={() => start(c)}>
                <span className="onb__ico"><Icon name={s.agency ? 'building' : 'inbox'} size={20} /></span>
                <span className="onb__txt">
                  <b>{s.agency ?? c.masked}</b>
                  <span>
                    {[s.agency && c.masked, c.name !== s.agency && c.name, nListings(c.listings, lang), c.whole && t('the whole agency')]
                      .filter(Boolean).join(' · ')}
                  </span>
                </span>
                <Icon name="chevron" size={16} />
              </button>
              );
            })}
          </div>
          {error && <div className="err-text small">{error}</div>}
          <p className="tiny muted lclaim__fine">
            {t('Not your email here? Write to Hogarli from your work email and we’ll move the listings by hand.')}
          </p>
        </div>
      )}
    </AdminModal>
  );
}
