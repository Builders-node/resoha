'use client';
import { useState } from 'react';
import Icon from './Icon';
import { GoogleButton } from './AuthForms';
import { useT } from './LangProvider';
import { openAuth } from '@/lib/auth-modal';

export interface ConnectRequestView {
  app: string;
  appName: string;
  redirect_uri: string;
  state: string;
  code_challenge: string;
  code_challenge_method: 'S256';
  webhook: string;
  company: string;
  /** сайт, куди повернемо людину */
  host: string;
}

/**
 * «Connect Hogarli» (міграція 0119): одна картка `.auth__card`, як активація акаунта. Не ввійшов — Google
 * і «Sign in»; ввійшов — що отримає застосунок (рядки `.onb__row`), команда чи лише мої оголошення
 * (вкладки-сегмент), одна оранжева «Allow and connect», під нею «Cancel» підкресленим посиланням.
 */
export default function ConnectApproval({ here, request, signedInAs, team, plan }: {
  here: string;
  request: ConnectRequestView;
  signedInAs: { email: string; name: string; agent: boolean } | null;
  team: { id: string; name: string } | null;
  plan: { ok: boolean; name: string };
}) {
  const t = useT();
  const [forTeam, setForTeam] = useState(Boolean(team));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const app = request.appName;

  const cancelUrl = (() => {
    const u = new URL(request.redirect_uri);
    u.searchParams.set('error', 'access_denied');
    u.searchParams.set('state', request.state);
    return u.toString();
  })();

  async function allow() {
    setBusy(true); setError('');
    const body = {
      app: request.app, redirect_uri: request.redirect_uri, state: request.state, code_challenge: request.code_challenge,
      code_challenge_method: request.code_challenge_method, webhook: request.webhook, company: request.company,
    };
    const res = await fetch('/api/connect/authorize', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...body, team: forTeam }),
    }).catch(() => null);
    const d = await res?.json().catch(() => ({}));
    if (!res?.ok || !d?.redirect) { setBusy(false); setError(t(d?.error ?? 'Something went wrong')); return; }
    window.location.assign(d.redirect);
  }

  return (
    <div className="auth">
      <div className="auth__card claim connect">
        <div className="claim__head">
          <span className="onb__ico" aria-hidden><Icon name="plug" size={20} /></span>
          <div><b>{app}</b><div className="tiny muted">{request.host}</div></div>
        </div>

        <h1>{t('Connect {app} to Hogarli', { app })}</h1>
        <p className="muted claim__lead">
          {request.company
            ? t('{company} in {app} will be able to:', { company: request.company, app })
            : t('{app} will be able to:', { app })}
        </p>

        <div className="onb__rows connect__rows">
          <div className="onb__row">
            <span className="onb__ico"><Icon name="list" size={20} /></span>
            <span className="onb__txt"><b>{t('Publish and update your listings')}</b><span>{t('Prices and status reach Hogarli within seconds.')}</span></span>
          </div>
          {request.webhook && (
            <div className="onb__row">
              <span className="onb__ico"><Icon name="chat" size={20} /></span>
              <span className="onb__txt"><b>{t('Receive your enquiries')}</b><span>{t('Enquiries, WhatsApp taps and viewing requests also go to {app}.', { app })}</span></span>
            </div>
          )}
          <div className="onb__row">
            <span className="onb__ico"><Icon name="key" size={20} /></span>
            <span className="onb__txt"><b>{t('Nothing else')}</b><span>{t('It can’t see your password or payments. Disconnect any time in Import & export → API.')}</span></span>
          </div>
        </div>

        {!signedInAs ? (
          <>
            <GoogleButton next={here} as="agent" />
            <button type="button" className="btn btn--orange btn--lg btn--block claim__gap" onClick={() => openAuth('login', 'agent')}>
              {t('Sign in to Hogarli')}
            </button>
            <p className="small muted claim__switch">
              {t('No account yet?')}{' '}
              <button type="button" className="linkbtn link-under" onClick={() => openAuth('signup', 'agent')}>{t('Create one')}</button>
            </p>
          </>
        ) : !signedInAs.agent ? (
          <>
            <div className="auth__error">{t('Sign in with a realtor or agency account to connect {app}.', { app })}</div>
            <p className="small muted claim__switch">
              <button type="button" className="linkbtn link-under" onClick={() => openAuth('login', 'agent')}>{t('Sign in with another account')}</button>
            </p>
          </>
        ) : !plan.ok ? (
          <div className="plan-over api-plan">
            <span className="plan-over__ico"><Icon name="code" size={20} /></span>
            <span className="plan-over__txt">
              <b>{t('The API comes with the Business plan')}</b>
              <span>{t('Business and developer plans include the API, team keys and enquiries sent to your system. You are on {plan}.', { plan: plan.name || 'Free' })}</span>
            </span>
            <a className="btn btn--sm btn--primary plan-over__cta" href="/agent?tab=plan">{t('See plans')}</a>
          </div>
        ) : (
          <>
            {team && (
              <div className="crm-tabs connect__tabs" role="tablist">
                <button type="button" role="tab" aria-selected={forTeam} className={`crm-tab ${forTeam ? 'is-on' : ''}`} onClick={() => setForTeam(true)}>
                  {t('Whole agency')}
                </button>
                <button type="button" role="tab" aria-selected={!forTeam} className={`crm-tab ${!forTeam ? 'is-on' : ''}`} onClick={() => setForTeam(false)}>
                  {t('Only my listings')}
                </button>
              </div>
            )}
            <div className="claim__note">
              <Icon name="user" size={20} />
              <span>
                {forTeam && team
                  ? t('Listings of {agency}, as {email}.', { agency: team.name, email: signedInAs.email })
                  : t('Your own listings, as {email}.', { email: signedInAs.email })}{' '}
                <button type="button" className="linkbtn link-under" onClick={() => openAuth('login', 'agent')}>{t('Not you?')}</button>
              </span>
            </div>
            {error && <div className="auth__error claim__gap">{error}</div>}
            <button type="button" className="btn btn--orange btn--lg btn--block claim__gap" disabled={busy} onClick={allow}>
              {busy ? t('Connecting…') : t('Allow and connect')}
            </button>
          </>
        )}

        <p className="small muted claim__switch">
          <a className="link-under" href={cancelUrl}>{t('Cancel and go back to {app}', { app })}</a>
        </p>
      </div>
    </div>
  );
}
