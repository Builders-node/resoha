'use client';
import { useState } from 'react';
import Link from 'next/link';
import Avatar from './Avatar';
import Icon from './Icon';
import { GoogleButton } from './AuthForms';
import { useT } from './LangProvider';
import { dashboardFor, type InviteOpen } from '@/lib/accountInvitesShared';

const initials = (s: string) => s.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();

/**
 * Активація акаунта, який завів адмін. Пошта зафіксована — та, куди пішов лист: задати пароль,
 * увійти в наявний акаунт або продовжити з Google. Після цього компанія й профіль переходять до людини.
 */
export default function ClaimAccount({ token, info, signedInAs }: {
  token: string;
  info: InviteOpen;
  /** пошта акаунта, з яким людина вже зайшла (null — не зайшла) */
  signedInAs: string | null;
}) {
  const t = useT();
  const [mode, setMode] = useState<'signup' | 'login'>('signup');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);

  const company = info.agency?.name || info.developer?.name || '';
  const first = info.name.trim().split(/\s+/)[0];
  const sameEmail = signedInAs?.toLowerCase() === info.email.toLowerCase();
  const open = info.status === 'draft' || info.status === 'sent' || info.status === 'opened';
  const dashboard = dashboardFor(info.kind);

  async function call(body: Record<string, unknown>) {
    setBusy(true); setError('');
    const res = await fetch('/api/claim', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token, ...body }),
    });
    const d = await res.json().catch(() => ({}));
    if (res.status === 202 && d.pendingConfirmation) { setBusy(false); setPending(true); return; }
    if (!res.ok) {
      setBusy(false);
      if (d.exists) setMode('login');
      setError(t(d.error ?? 'Could not activate the account'));
      return;
    }
    // повне перезавантаження: шапка, меню й мова кабінету мають підхопити новий акаунт
    window.location.assign(d.redirect ?? dashboard);
  }

  async function signOut() {
    setBusy(true);
    await fetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    window.location.reload();
  }

  const mark = info.developer?.logo ? (
    <img className="claim__logo" src={info.developer.logo} alt="" />
  ) : company ? (
    <span className="adm-logo claim__logo" style={{ background: info.agency?.brand || 'var(--dark)' }} aria-hidden>{initials(company)}</span>
  ) : (
    <Avatar name={info.name || info.email} className="ava--44" />
  );

  const what = info.kind === 'agency' ? t('the agency {name}', { name: company })
    : info.kind === 'developer' ? t('the {name} company page', { name: company })
      : t('your realtor profile');
  const moving = [
    info.listings > 0 && t(info.listings === 1 ? '{n} listing' : '{n} listings', { n: info.listings }),
    info.projects > 0 && t(info.projects === 1 ? '{n} project' : '{n} projects', { n: info.projects }),
  ].filter(Boolean).join(t(' and '));

  return (
    <div className="auth">
      <div className="auth__card claim">
        <div className="claim__head">
          {mark}
          {company && <div><div className="tiny muted">{t(info.kind === 'agency' ? 'Agency' : 'Developer')}</div><b>{company}</b></div>}
        </div>

        <h1>{first ? t('Welcome to Hogarli, {name}', { name: first }) : t('Welcome to Hogarli')}</h1>
        <p className="muted claim__lead">
          {t('The Hogarli team has set up {what} for you.', { what })}
          {moving && <> {t('{things} are already in it.', { things: moving })}</>}
          {' '}{t('Activate your account to manage it yourself.')}
        </p>

        {info.status === 'accepted' ? (
          info.mine ? (
            <Link className="btn btn--primary btn--lg btn--block" href={dashboard}>{t('Open my dashboard')}</Link>
          ) : (
            <div className="auth__error">{t('This link has already been used.')}</div>
          )
        ) : !open ? (
          <div className="auth__error">
            {info.status === 'expired' ? t('This link has expired. Ask Hogarli for a new one.')
              : t('This link was replaced by a newer one. Check your inbox for the latest email.')}
          </div>
        ) : pending ? (
          <div className="claim__note">
            <Icon name="inbox" size={20} />
            <span>{t('Almost done. We sent a confirmation link to {email}: open it and you come back here to finish.', { email: info.email })}</span>
          </div>
        ) : signedInAs && sameEmail ? (
          <>
            <div className="field"><label>{t('Email')}</label>
              <input className="input" value={info.email} readOnly /></div>
            {error && <div className="auth__error claim__gap">{error}</div>}
            <button type="button" className="btn btn--primary btn--lg btn--block claim__gap" disabled={busy}
              onClick={() => call({ action: 'accept' })}>
              {busy ? t('Activating…') : t('Activate my account')}
            </button>
          </>
        ) : signedInAs ? (
          <>
            <div className="auth__error">
              {t('You are signed in as {current}, but this invitation is for {email}.', { current: signedInAs, email: info.email })}
            </div>
            <button type="button" className="btn btn--primary btn--lg btn--block claim__gap" disabled={busy} onClick={signOut}>
              {t('Sign out and continue')}
            </button>
          </>
        ) : (
          <>
            <GoogleButton next={`/claim/${token}`} as="agent" />
            <form className="auth__form" onSubmit={(e) => {
              e.preventDefault();
              const password = String(new FormData(e.currentTarget).get('password') ?? '');
              call({ action: mode, password });
            }}>
              <div className="field"><label>{t('Email')}</label>
                <input className="input" value={info.email} readOnly autoComplete="username" /></div>
              <div className="field"><label>{mode === 'signup' ? t('Create a password') : t('Password')}</label>
                <input className="input" name="password" type="password" required minLength={8}
                  autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                  placeholder={mode === 'signup' ? t('at least 8 characters') : ''} /></div>
              {error && <div className="auth__error">{error}</div>}
              <button className="btn btn--primary btn--lg btn--block" disabled={busy}>
                {busy ? t('Activating…') : t('Activate my account')}
              </button>
            </form>
            <p className="small muted claim__switch">
              {mode === 'signup' ? (
                <>{t('Already have a Hogarli account with this email?')}{' '}
                  <button type="button" className="linkbtn link-under" onClick={() => { setMode('login'); setError(''); }}>{t('Sign in instead')}</button></>
              ) : (
                <>{t('New to Hogarli?')}{' '}
                  <button type="button" className="linkbtn link-under" onClick={() => { setMode('signup'); setError(''); }}>{t('Create a password')}</button>
                  {' · '}<Link className="link-under" href="/forgot">{t('Forgot password?')}</Link></>
              )}
            </p>
          </>
        )}

        <p className="tiny muted claim__fine">
          {t('The link is personal and works once. Your password is yours alone: the Hogarli team never sees it.')}
        </p>
      </div>
    </div>
  );
}
