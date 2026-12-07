'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import AccountSwitcher from './AccountSwitcher';
import Turnstile, { captchaToken } from './Turnstile';
import EmptyState from './EmptyState';
import Icon from './Icon';
import { toast } from './Toaster';
import type { AuthMode as Mode, AuthView } from '@/lib/auth-modal';
import { useT } from './LangProvider';
import { gaEvent } from '@/lib/gtag';
import { queueWelcome } from '@/lib/onboarding';
import { isInvitePath } from '@/lib/site';

/** Форми входу живуть у модалці (AuthModal): перемикання між ними — без переходу на іншу сторінку. */
type InModal = {
  onSwitch: (view: AuthView) => void;
  onClose: () => void;
  notice?: string | null;
};

const Switch = ({ to, onSwitch, children }: { to: AuthView; onSwitch: InModal['onSwitch']; children: React.ReactNode }) => (
  <button type="button" className="link-under" onClick={() => onSwitch(to)}>{children}</button>
);

/**
 * Каркас вікна входу за DESIGN.md §10: шапка з заголовком по центру й круглим сірим хрестиком,
 * тіло прокручується, низ із головною кнопкою липне (на телефоні — над home-індикатором).
 */
function Frame({ title, onClose, onSubmit, notice, foot, children }: {
  title: string; onClose: () => void; onSubmit?: (e: React.FormEvent<HTMLFormElement>) => void;
  notice?: string | null; foot: React.ReactNode; children: React.ReactNode;
}) {
  const t = useT();
  return (
    <>
      <div className="modal__head">
        <h3 id="auth-title">{title}</h3>
        <button type="button" className="modal__close" aria-label={t('Close')} onClick={onClose}><Icon name="close" size={18} /></button>
      </div>
      <form className="auth__wrap" onSubmit={onSubmit ?? ((e) => e.preventDefault())}>
        <div className="auth__body">
          {notice && <div className="auth__error">{t(notice)}</div>}
          {children}
        </div>
        <div className="auth__foot">{foot}</div>
      </form>
    </>
  );
}

/**
 * Вхід через Google — звичайне посилання: сервер (/api/auth/google) сам веде на Google
 * і назад у /auth/callback. `as` каже, що новий акаунт має стати ріелторським.
 */
export function GoogleButton({ next, as }: { next: string; as?: Mode }) {
  const t = useT();
  const q = new URLSearchParams({ next });
  if (as && as !== 'buyer') q.set('as', as);
  return (
    <>
      <a className="btn btn--ghost btn--lg btn--block btn--google" href={`/api/auth/google?${q}`}>
        <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
          <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z" />
          <path fill="#4285F4" d="M46.6 24.6c0-1.6-.1-3.1-.4-4.6H24v9.1h12.7c-.5 2.9-2.2 5.4-4.7 7.1l7.6 5.9c4.5-4.1 7-10.2 7-17.5z" />
          <path fill="#FBBC05" d="M10.5 28.7A14.5 14.5 0 0 1 9.7 24c0-1.6.3-3.2.8-4.7l-7.9-6.1A24 24 0 0 0 0 24c0 3.9.9 7.5 2.6 10.8l7.9-6.1z" />
          <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.6-5.9c-2.1 1.4-4.9 2.3-8.3 2.3-6.3 0-11.6-4.2-13.5-9.9l-7.9 6.1C6.5 42.6 14.6 48 24 48z" />
        </svg>
        {t('Continue with Google')}
      </a>
      <div className="auth__or"><span>{t('or')}</span></div>
    </>
  );
}

const MODES: { v: Mode; label: string; hint: string }[] = [
  { v: 'buyer', label: 'Buyer', hint: 'Save listings and searches while you shop the island.' },
  { v: 'agent', label: 'Realtor', hint: 'Publish your own listings. Join an agency later, or right now with an invite code.' },
  { v: 'agency', label: 'Agency', hint: 'Create an agency account, invite your realtors, and list under one brand.' },
];

export function LoginForm({ next, onSwitch, onClose, notice, onDone }: InModal & { next: string; onDone: (dest?: string) => void }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setBusy(true); setError(null);
    const res = await fetch('/api/auth/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: fd.get('email'), password: fd.get('password') }),
    });
    const data = await res.json();
    setBusy(false);
    if (!res.ok) { setError(t(data.error ?? 'Could not sign in')); return; }
    toast(t('Signed in as {name}', { name: data.session.name }));
    onDone();
  }

  return (
    <Frame title={t('Sign in')} onClose={onClose} onSubmit={submit} notice={notice} foot={<>
      <button className="btn btn--orange btn--lg btn--block" disabled={busy}>{busy ? t('Signing in…') : t('Sign in')}</button>
      <p className="auth__switch">{t('No account yet?')} <Switch to="signup" onSwitch={onSwitch}>{t('Create one')}</Switch></p>
    </>}>
      {/* акаунти, відкладені в цьому браузері, — вхід одним дотиком */}
      <AccountSwitcher showAdd={false} onDone={onDone} />

      {/* зі сторінки запрошення новий Google-акаунт одразу ріелторський — інакше прийняти його не вийде */}
      <GoogleButton next={next} as={isInvitePath(next) ? 'agent' : undefined} />

      <div className="field"><label htmlFor="auth-email">{t('Email')}</label>
        <input className="input" id="auth-email" name="email" type="email" required autoComplete="email" placeholder="you@example.com" /></div>
      <div className="field">
        <div className="auth__label-row">
          <label htmlFor="auth-pass">{t('Password')}</label>
          <Switch to="forgot" onSwitch={onSwitch}>{t('Forgot password?')}</Switch>
        </div>
        <input className="input" id="auth-pass" name="password" type="password" required autoComplete="current-password" placeholder="••••••••" />
      </div>
      {error && <div className="auth__error">{error}</div>}
    </Frame>
  );
}

export function SignupForm({ initialMode = 'buyer', next, onSwitch, onClose, notice, onDone }: InModal & {
  initialMode?: Mode; next: string; onDone: (dest?: string) => void;
}) {
  const t = useT();
  const [mode, setMode] = useState<Mode>(initialMode);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  // приманка й час появи форми — сервер відсіює ботів (lib/guard.ts)
  const shownAt = useRef(0);
  useEffect(() => { shownAt.current = Date.now(); }, []);
  const invite = isInvitePath(next);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setBusy(true); setError(null);
    const res = await fetch('/api/auth/signup', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode,
        email: fd.get('email'), password: fd.get('password'), agencyName: fd.get('agencyName'), inviteCode: fd.get('inviteCode'),
        website: fd.get('website'), ts: shownAt.current, captcha: captchaToken(fd),
        // куди поверне лист «Confirm your email»
        next: mode === 'buyer' || invite ? next : '/agent',
      }),
    });
    const data = await res.json();
    setBusy(false);
    if (!res.ok) { setError(t(data.error ?? 'Could not create the account')); return; }
    // акаунт створено, навіть якщо пошту ще треба підтвердити
    gaEvent('sign_up', { method: 'email' });
    if (mode !== 'buyer') gaEvent('agent_sign_up', { method: 'email', account: mode });
    if (data.pendingConfirmation) { setPending(data.email); return; }
    if (data.warning) toast(data.warning);
    else toast(t(mode === 'agency' ? 'Agency created' : 'Account created'));
    // перші кроки — модалка онбордингу поверх сторінки, куди людина потрапить
    queueWelcome(mode);
    // покупець лишається там, де був; ріелтору одразу потрібен кабінет
    // зі сторінки запрошення — назад до неї, щоб прийняти запрошення
    onDone(mode === 'buyer' || invite ? undefined : '/agent');
  }

  const active = MODES.find((m) => m.v === mode)!;

  if (pending) {
    return (
      <Frame title={t('Confirm your email')} onClose={onClose} foot={
        <button type="button" className="btn btn--orange btn--lg btn--block" onClick={() => onSwitch('login')}>{t('Go to sign in')}</button>
      }>
        <EmptyState icon={<Icon name="inbox" size={28} />} title={t('Check your inbox')} text={<>
          {t('Your account is created. Open the confirmation link sent to')} <b>{pending}</b> {t('and then sign in.')}
          <span className="auth__hint">{t('Nothing arrived? Check the spam folder, or continue with Google instead.')}</span>
        </>} />
      </Frame>
    );
  }

  return (
    <Frame title={t('Create an account')} onClose={onClose} onSubmit={submit} notice={notice} foot={<>
      <button className="btn btn--orange btn--lg btn--block" disabled={busy}>
        {busy ? t('Creating…') : mode === 'agency' ? t('Create agency account') : t('Create account')}
      </button>
      <p className="auth__switch">{t('Already registered?')} <Switch to="login" onSwitch={onSwitch}>{t('Sign in')}</Switch></p>
    </>}>
      <div>
        <div className="crm-tabs auth__tabs" role="tablist" aria-label={t('Account type')}>
          {MODES.map((m) => (
            <button key={m.v} type="button" role="tab" aria-selected={mode === m.v}
              className={`crm-tab ${mode === m.v ? 'is-on' : ''}`} onClick={() => setMode(m.v)}>{t(m.label)}</button>
          ))}
        </div>
        <p className="auth__hint">{t(active.hint)}</p>
      </div>

      <GoogleButton next={mode === 'buyer' || invite ? next : '/agent'} as={mode} />
      {mode === 'agency' && (
        <p className="auth__hint auth__hint--up">
          {t('With Google you get a realtor account first — open the agency from the')} <b>{t('Agency')}</b> {t('tab of your dashboard.')}
        </p>
      )}

      <input className="hp" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" />
      <Turnstile />
      {mode === 'agency' && (
        <div className="field"><label htmlFor="auth-agency">{t('Agency name')}</label>
          <input className="input" id="auth-agency" name="agencyName" required placeholder="Blue Harbour Estates" /></div>
      )}

      <div className="field"><label htmlFor="auth-email">{t('Email')}</label>
        <input className="input" id="auth-email" name="email" type="email" required autoComplete="email" placeholder="you@example.com" /></div>

      <div className="field"><label htmlFor="auth-pass">{t('Password')}</label>
        <input className="input" id="auth-pass" name="password" type="password" required minLength={8}
          autoComplete="new-password" placeholder={t('at least 8 characters')} /></div>

      {mode === 'agent' && (
        <div className="field">
          <label htmlFor="auth-code">{t('Agency invite code — optional')}</label>
          <input className="input" id="auth-code" name="inviteCode" placeholder="ABCD-2345" />
          <span className="auth__hint">
            {t('Have one from an agency? Enter it and your listings go out under their brand. You can also join later from your dashboard, or stay independent.')}
          </span>
        </div>
      )}

      {error && <div className="auth__error">{error}</div>}

      <p className="auth__terms">
        {t('By creating an account — with email or Google — you agree to the')}{' '}
        <a className="link-under" href="/terms" target="_blank" rel="noreferrer">{t('Terms of use')}</a> {t('and')}{' '}
        <a className="link-under" href="/privacy" target="_blank" rel="noreferrer">{t('Privacy policy')}</a>.
      </p>
    </Frame>
  );
}


export function ForgotForm({ onSwitch, onClose, notice }: InModal) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const email = new FormData(e.currentTarget).get('email');
    setBusy(true); setError(null);
    const res = await fetch('/api/auth/forgot', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    });
    setBusy(false);
    if (!res.ok) { setError(t((await res.json()).error ?? 'Could not send the link')); return; }
    setSent(true);
  }

  if (sent) {
    return (
      <Frame title={t('Reset your password')} onClose={onClose} foot={
        <button type="button" className="btn btn--orange btn--lg btn--block" onClick={() => onSwitch('login')}>{t('Go to sign in')}</button>
      }>
        <EmptyState icon={<Icon name="inbox" size={28} />} title={t('Check your email')} text={<>
          {t('If that address has an account, a reset link is on its way. The link signs you in once and takes you straight to a new-password form.')}
          <span className="auth__hint">{t('Nothing arrived within a few minutes? This site has no mail service connected yet — ask the Hogarli admin to reset it for you.')}</span>
        </>} />
      </Frame>
    );
  }

  return (
    <Frame title={t('Reset your password')} onClose={onClose} onSubmit={submit} notice={notice} foot={<>
      <button className="btn btn--orange btn--lg btn--block" disabled={busy}>{busy ? t('Sending…') : t('Send reset link')}</button>
      <p className="auth__switch">{t('Remembered it?')} <Switch to="login" onSwitch={onSwitch}>{t('Sign in')}</Switch></p>
    </>}>
      <p className="auth__lead">{t("We'll email you a link to set a new one.")}</p>
      <div className="field"><label htmlFor="auth-email">{t('Email')}</label>
        <input className="input" id="auth-email" name="email" type="email" required autoComplete="email" placeholder="you@example.com" /></div>
      {error && <div className="auth__error">{error}</div>}
    </Frame>
  );
}

export function ResetForm() {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    if (fd.get('password') !== fd.get('confirm')) { setError(t('The two passwords do not match')); return; }
    setBusy(true); setError(null);
    const res = await fetch('/api/auth/reset', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: fd.get('password') }),
    });
    setBusy(false);
    if (!res.ok) { setError(t((await res.json()).error ?? 'Could not update the password')); return; }
    toast(t('Password updated'));
    router.push('/account');
    router.refresh();
  }

  return (
    <div className="auth">
      <div className="auth__card">
        <h1>{t('Set a new password')}</h1>
        <p className="auth__lead">{t('You are signed in from the email link — pick a new password.')}</p>
        <form onSubmit={submit} className="auth__form">
          <div className="field"><label htmlFor="reset-pass">{t('New password')}</label>
            <input className="input" id="reset-pass" name="password" type="password" required minLength={8}
              autoComplete="new-password" placeholder={t('at least 8 characters')} /></div>
          <div className="field"><label htmlFor="reset-confirm">{t('Repeat it')}</label>
            <input className="input" id="reset-confirm" name="confirm" type="password" required minLength={8} autoComplete="new-password" /></div>
          {error && <div className="auth__error">{error}</div>}
          <button className="btn btn--orange btn--lg btn--block" disabled={busy}>
            {busy ? t('Saving…') : t('Save password')}
          </button>
        </form>
      </div>
    </div>
  );
}
