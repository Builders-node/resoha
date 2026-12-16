'use client';
import { useState } from 'react';
import Icon from './Icon';
import { GoogleButton } from './AuthForms';
import { useLang, useT } from './LangProvider';
import { openAuth } from '@/lib/auth-modal';
import { nListings } from '@/lib/format';
import type { ClaimInviteOpen } from '@/lib/listingClaimsShared';

const initials = (s: string) => s.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
const DASHBOARD = '/agent?tab=listings';

/**
 * Страница по ссылке из письма Hogarli (миграция 0116): войти или создать аккаунт с любым email
 * и забрать импортированные объявления одной кнопкой.
 */
export default function ClaimInvite({ token, info, signedInAs }: {
  token: string;
  info: ClaimInviteOpen;
  /** email аккаунта, с которым человек уже вошёл (null — не вошёл) */
  signedInAs: string | null;
}) {
  const t = useT();
  const lang = useLang();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const company = info.agency?.name ?? '';
  const first = info.whole ? '' : info.name.trim().split(/\s+/)[0];
  const things = nListings(info.listings, lang);

  async function accept() {
    setBusy(true); setError('');
    const res = await fetch('/api/listing-claims', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'accept', token }),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok || !d.done) { setBusy(false); setError(t(d.error ?? 'Something went wrong')); return; }
    // полная перезагрузка: шапка и меню кабинета подхватывают новую агенцию
    window.location.assign(DASHBOARD);
  }

  return (
    <div className="auth">
      <div className="auth__card claim">
        {company && (
          <div className="claim__head">
            <span className="adm-logo claim__logo" style={{ background: info.agency?.brand || 'var(--dark)' }} aria-hidden>{initials(company)}</span>
            <div><div className="tiny muted">{t('Agency')}</div><b>{company}</b></div>
          </div>
        )}

        <h1>{first ? t('{name}, your listings are on Hogarli', { name: first }) : t('Your listings are on Hogarli')}</h1>
        <p className="muted claim__lead">
          {t('We already show {things} of {agency} to buyers.', { things, agency: company })}{' '}
          {info.whole
            ? t('Claim the agency and its listings to edit them and get enquiries directly. It’s free.')
            : t('Claim them to edit them and get enquiries directly. It’s free.')}
        </p>

        {info.status === 'claimed' ? (
          info.mine ? (
            <a className="btn btn--primary btn--lg btn--block" href={DASHBOARD}>{t('Open my dashboard')}</a>
          ) : (
            <div className="auth__error">{t('This link has already been used.')}</div>
          )
        ) : info.status !== 'open' ? (
          <div className="auth__error">
            {info.status === 'expired' ? t('This link has expired. Ask Hogarli for a new one.')
              : info.status === 'gone' ? t('These listings have already been claimed. If they’re yours, write to Hogarli.')
                : t('This link was replaced by a newer one. Check your inbox for the latest email.')}
          </div>
        ) : signedInAs ? (
          <>
            <div className="claim__note">
              <Icon name="user" size={20} />
              <span>{t('The listings move to your account {email}.', { email: signedInAs })}</span>
            </div>
            {error && <div className="auth__error claim__gap">{error}</div>}
            <button type="button" className="btn btn--orange btn--lg btn--block claim__gap" disabled={busy} onClick={accept}>
              {busy ? t('Moving the listings…') : t('Claim my listings')}
            </button>
          </>
        ) : (
          <>
            <GoogleButton next={`/claim-listings/${token}`} as="agent" />
            <button type="button" className="btn btn--orange btn--lg btn--block claim__gap" onClick={() => openAuth('signup', 'agent')}>
              {t('Create a free account')}
            </button>
            <p className="small muted claim__switch">
              {t('Already on Hogarli?')}{' '}
              <button type="button" className="linkbtn link-under" onClick={() => openAuth('login', 'agent')}>{t('Sign in')}</button>
            </p>
          </>
        )}

        <p className="tiny muted claim__fine">
          {t('This link was sent to {email} and works once. You can sign in with any email.', { email: info.masked })}
        </p>
      </div>
    </div>
  );
}
