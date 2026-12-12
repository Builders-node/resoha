'use client';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import Avatar from './Avatar';
import AvatarPicker from './AvatarPicker';
import Icon, { type IconName } from './Icon';
import { useT } from './LangProvider';
import { toast } from './Toaster';
import { gaEvent } from '@/lib/gtag';
import { isWelcomeKind, markWelcomeDone, takePending, welcomeDone, WELCOME_EVENT, type WelcomeKind } from '@/lib/onboarding';
import { WELCOME_CLOSED } from '@/lib/cabinetTour';
import type { Session } from '@/lib/types';

/**
 * Онбординг після реєстрації — модалка на два кроки, як «Connect your tools» у Krea:
 * зліва ілюстрація, справа «1 of 2», заголовок, короткий текст, вміст і футер
 * (стрілка «назад» зліва, «Skip for now» і головна кнопка справа).
 *
 * Покупець: що шукає → перші кроки. Ріелтор, агенція, забудовник: профіль → перші кроки.
 * Показуємо один раз на акаунт (lib/onboarding.ts).
 */

type Row = { icon: IconName; title: string; text: string; href: string };
type Goal = { v: string; icon: IconName; label: string; href: string };

const GOALS: Goal[] = [
  { v: 'buy', icon: 'home', label: 'Buy a home', href: '/listings?deal=sale' },
  { v: 'rent', icon: 'key', label: 'Rent', href: '/listings?deal=rent' },
  { v: 'new', icon: 'crane', label: 'New developments', href: '/developments' },
  { v: 'land', icon: 'land', label: 'Land', href: '/listings?deal=sale&type=land' },
];

const VERIFY: Row = { icon: 'verified', title: 'Get verified', text: 'A verified badge makes buyers trust your listings.', href: '/profile' };
const FIRST: Row = { icon: 'plus', title: 'Add your first listing', text: 'Photos, price and location — about five minutes.', href: '/agent?tab=new' };
const IMPORT: Row = { icon: 'layers', title: 'Import listings', text: 'Bring them over from a spreadsheet or your website.', href: '/agent?tab=import' };

const ROWS: Record<WelcomeKind, Row[]> = {
  buyer: [
    { icon: 'heart', title: 'Save homes you like', text: 'Tap the heart on any listing to keep a shortlist.', href: '/account' },
    { icon: 'bell', title: 'Get new matches by email', text: 'Save a search and we write when a new home fits.', href: '/account?tab=searches' },
    { icon: 'phone', title: 'Add your WhatsApp', text: 'Agents answer faster when they can message you.', href: '/profile' },
  ],
  agent: [
    FIRST, IMPORT, VERIFY,
    { icon: 'users', title: 'Join an agency', text: 'Have an invite code? List under their brand.', href: '/agent?tab=team' },
  ],
  agency: [
    { icon: 'users', title: 'Invite your realtors', text: 'Send a code, and their listings go out under your brand.', href: '/agent?tab=people' },
    FIRST, IMPORT, VERIFY,
  ],
  developer: [
    { icon: 'briefcase', title: 'Add your company', text: 'Logo, contacts and a page buyers can trust.', href: '/agent?tab=developer' },
    { icon: 'building', title: 'Add a project', text: 'Units, prices, floor plans and construction progress.', href: '/agent?tab=developments' },
    { icon: 'calendar', title: 'Set sales office hours', text: 'Buyers book a visit straight from the project page.', href: '/agent?tab=visits' },
    VERIFY,
  ],
};

/** Головна дія другого кроку — перший рядок списку. */
const MAIN: Record<WelcomeKind, string> = {
  buyer: 'Show listings', agent: 'Add your first listing', agency: 'Invite your realtors', developer: 'Add your company',
};

export default function Onboarding() {
  const t = useT();
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const [kind, setKind] = useState<WelcomeKind | null>(null);
  const [me, setMe] = useState<Session | null>(null);
  const [step, setStep] = useState(0);
  const [goal, setGoal] = useState<Goal>(GOALS[0]);
  const [name, setName] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [avatar, setAvatar] = useState('');
  const [busy, setBusy] = useState(false);

  /** Хто зайшов: роль вирішує, яку гілку показати (покупцю не пропонуємо «Add listing»). */
  const start = useCallback(async (asked: WelcomeKind) => {
    const r = await fetch('/api/auth/me', { cache: 'no-store' }).then((x) => x.json()).catch(() => null);
    const s: Session | null = r?.session ?? null;
    if (!s) return;
    const k: WelcomeKind = s.role !== 'agent' ? 'buyer'
      : asked === 'developer' ? 'developer'
      : asked === 'agency' || (s.isOwner && s.agencyId) ? 'agency' : 'agent';
    if (welcomeDone(s.id, k)) return;
    // імʼя з пошти («maria.lopez») — не імʼя: краще порожнє поле, ніж його повтор
    const fromEmail = !/\s/.test(s.name) && /[._\d]/.test(s.name);
    setMe(s); setName(fromEmail ? '' : s.name); setAvatar(s.avatar ?? ''); setStep(0); setKind(k);
    gaEvent('onboarding_start', { account: k });
  }, []);

  // 1. Реєстрація в цьому ж вікні (подія) або перехід після неї (sessionStorage)
  useEffect(() => {
    const pending = takePending();
    if (pending) start(pending);
    const on = (e: Event) => { takePending(); start((e as CustomEvent<WelcomeKind>).detail); };
    window.addEventListener(WELCOME_EVENT, on);
    return () => window.removeEventListener(WELCOME_EVENT, on);
  }, [start]);

  // 2. ?welcome=… — повернення з Google або з листа підтвердження
  const fromUrl = sp.get('welcome');
  useEffect(() => {
    if (!fromUrl) return;
    const rest = new URLSearchParams(sp.toString());
    rest.delete('welcome');
    router.replace(rest.size ? `${pathname}?${rest}` : pathname, { scroll: false });
    start(isWelcomeKind(fromUrl) ? fromUrl : 'buyer');
  }, [fromUrl, sp, pathname, router, start]);

  const finish = useCallback((how: string, href?: string) => {
    if (me && kind) markWelcomeDone(me.id, kind);
    if (kind) gaEvent('onboarding_done', { account: kind, how });
    setKind(null);
    window.dispatchEvent(new Event(WELCOME_CLOSED));
    // повне перезавантаження: кабінет читає ?tab= лише на старті
    if (href) window.location.assign(href);
  }, [me, kind]);

  useEffect(() => {
    if (!kind) return;
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') finish('close'); };
    window.addEventListener('keydown', esc);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', esc); document.body.style.overflow = prev; };
  }, [kind, finish]);

  if (!kind || !me) return null;

  const pro = kind !== 'buyer';
  const rows = ROWS[kind];

  /** Крок профілю: зберігаємо лише заповнене, щоб не стерти номер, який уже був. */
  async function saveProfile() {
    const patch: Record<string, string> = {};
    if (name.trim()) patch.name = name.trim();
    if (whatsapp.trim()) patch.whatsapp = whatsapp.trim();
    if (Object.keys(patch).length) {
      setBusy(true);
      const res = await fetch('/api/profile', {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(patch),
      });
      setBusy(false);
      if (!res.ok) { toast(t('Could not save. Please try again.')); return; }
      router.refresh();
    }
    setStep(1);
  }

  const main = step === 1 && (kind === 'buyer' ? goal.href : rows[0].href);

  return (
    <div className="modal is-open" onMouseDown={(e) => e.target === e.currentTarget && finish('close')}>
      <div className="modal__box onb" role="dialog" aria-modal="true" aria-labelledby="onb-title">
        <Art kind={kind} step={step} goal={goal} name={name || me.name} avatar={avatar} whatsapp={whatsapp} />

        <div className="onb__side">
          <div className="onb__top">
            <span className="onb__count">{t('{n} of {total}', { n: step + 1, total: 2 })}</span>
            <button className="onb__x" aria-label={t('Close')} title={t('Close')} onClick={() => finish('close')}>
              <Icon name="close" size={16} />
            </button>
          </div>

          {step === 0 && !pro && <>
            <h2 id="onb-title" className="onb__title">{t('What brings you to Honduras?')}</h2>
            <p className="onb__lead">{t('Pick one, and we open the right listings for you.')}</p>
            <div className="onb__goals" role="radiogroup">
              {GOALS.map((g) => (
                <button key={g.v} type="button" role="radio" aria-checked={goal.v === g.v}
                  className={`onb__goal ${goal.v === g.v ? 'is-on' : ''}`} onClick={() => setGoal(g)}>
                  <Icon name={g.icon} size={20} /> {t(g.label)}
                </button>
              ))}
            </div>
          </>}

          {step === 0 && pro && <>
            <h2 id="onb-title" className="onb__title">{t(kind === 'developer' ? 'Who buyers will talk to' : 'Set up your profile')}</h2>
            <p className="onb__lead">{t('Buyers see your photo, name and WhatsApp next to every listing. A real photo gets more replies.')}</p>
            <div className="onb__form">
              <AvatarPicker src={avatar} name={name || me.name} onChanged={(u) => { setAvatar(u); router.refresh(); }} />
              <div className="field"><label htmlFor="onb-name">{t('Your name')}</label>
                <input id="onb-name" className="input" value={name} onChange={(e) => setName(e.target.value)}
                  autoComplete="name" placeholder="María López" /></div>
              <div className="field"><label htmlFor="onb-wa">WhatsApp</label>
                <input id="onb-wa" className="input" type="tel" value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)}
                  autoComplete="tel" placeholder="+504 9999 0000" /></div>
            </div>
          </>}

          {step === 1 && <>
            <h2 id="onb-title" className="onb__title">{t(pro ? 'Your first steps' : 'Make Hogarli work for you')}</h2>
            <p className="onb__lead">{t(pro
              ? 'Everything is in your dashboard. Start with one of these, or come back to them later.'
              : 'A few things that save time while you look. All of them are in your account.')}</p>
            <div className="onb__rows">
              {rows.map((r) => (
                <a key={r.title} className="onb__row" href={r.href}
                  onClick={(e) => { e.preventDefault(); finish(r.icon, r.href); }}>
                  <span className="onb__ico"><Icon name={r.icon} size={18} /></span>
                  <span className="onb__txt"><b>{t(r.title)}</b><span>{t(r.text)}</span></span>
                  <Icon name="chevron" size={16} />
                </a>
              ))}
            </div>
          </>}

          <div className="onb__foot">
            {step === 1
              ? <button type="button" className="onb__back" aria-label={t('Back')} title={t('Back')} onClick={() => setStep(0)}>
                  <Icon name="arrowLeft" size={18} />
                </button>
              : <span />}
            <div className="onb__acts">
              <button type="button" className="btn" onClick={() => (step === 0 ? setStep(1) : finish('skip'))}>
                {t('Skip for now')}
              </button>
              {step === 0
                ? <button type="button" className="btn btn--primary" disabled={busy} onClick={() => (pro ? saveProfile() : setStep(1))}>
                    {busy ? t('Saving…') : t('Continue')}
                  </button>
                : main && <button type="button" className="btn btn--primary" onClick={() => finish('main', main)}>
                    {t(MAIN[kind])}
                  </button>}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Ліва половина: мʼякий фон, у центрі — «пілюля» або картка, навколо — плитки-іконки.
 * Без тіней і розмиття (DESIGN.md, розділ 0): край — рамка --line.
 */
function Art({ kind, step, goal, name, avatar, whatsapp }: {
  kind: WelcomeKind; step: number; goal: Goal; name: string; avatar: string; whatsapp: string;
}) {
  const t = useT();
  const icons: IconName[] = step === 1
    ? [...ROWS[kind].map((r) => r.icon), 'pin', 'chat', 'star', 'chart'].slice(0, 8)
    : kind === 'buyer' ? ['home', 'key', 'crane', 'land', 'island', 'heart', 'pin', 'bell']
    : ['camera', 'phone', 'verified', 'chat', 'star', 'pin', 'user', 'home'];

  return (
    <div className="onb__art" aria-hidden="true">
      {icons.map((ic, i) => (
        <span key={`${ic}-${i}`} className={`onb__tile onb__tile--${i}`}><Icon name={ic} size={20} /></span>
      ))}

      {step === 0 && kind !== 'buyer' ? (
        <div className="onb__card">
          <Avatar src={avatar} name={name} />
          <div className="onb__card-txt">
            <b>{name}</b>
            <span>{t(kind === 'developer' ? 'Developer' : kind === 'agency' ? 'Agency' : 'Realtor')} · Roatán</span>
          </div>
          <span className={`onb__card-wa ${whatsapp ? 'is-on' : ''}`}><Icon name="chat" size={16} /> WhatsApp</span>
        </div>
      ) : (
        <div className="onb__pill">
          <Icon name={step === 0 ? 'search' : kind === 'buyer' ? goal.icon : ROWS[kind][0].icon} size={18} />
          <span>{step === 0 ? t(goal.label) : kind === 'buyer' ? t(goal.label) : t(MAIN[kind])}</span>
          <span className="onb__pill-go"><Icon name={step === 0 ? 'arrowRight' : 'plus'} size={16} /></span>
        </div>
      )}
    </div>
  );
}
