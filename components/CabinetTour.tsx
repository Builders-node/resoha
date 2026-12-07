'use client';
import { useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Icon, { type IconName } from './Icon';
import { useT } from './LangProvider';
import { gaEvent } from '@/lib/gtag';
import { markTourDone, TOUR_EVENT, tourDone, WELCOME_CLOSED } from '@/lib/cabinetTour';

/** Крок туру: якорь — `[data-tour="…"]` у кабінеті; кроки без якоря на сторінці пропускаємо. */
type Step = { at: string; icon: IconName; title: string; text: string };

const STEPS: Step[] = [
  { at: 'add', icon: 'plus', title: 'Add a listing',
    text: 'Start here. Photos, price and location — about five minutes. You can save a draft and finish later.' },
  { at: 'listings', icon: 'home', title: 'Your listings',
    text: 'Publish, hide, edit and renew every listing from one table. Listings stay live for 90 days — renew them with one click.' },
  { at: 'leads', icon: 'inbox', title: 'Leads',
    text: 'Every message and viewing request from buyers lands here. The orange number means someone is waiting for your reply.' },
  { at: 'visits', icon: 'calendar', title: 'Visits',
    text: 'Set the hours you show homes. Buyers book a viewing straight from your listing, and it appears in this calendar.' },
  { at: 'analytics', icon: 'chart', title: 'Analytics',
    text: 'Views, contacts and leads for each listing, so you see what works and what needs better photos or a new price.' },
  { at: 'promote', icon: 'sparkle', title: 'Promote',
    text: 'Put a listing at the top of search and on the home page when you need more buyers to see it.' },
  { at: 'team', icon: 'users', title: 'Agency',
    text: 'Join an agency with an invite code, or create your own and invite your realtors.' },
  { at: 'plan', icon: 'wallet', title: 'Plan',
    text: 'How many listings you can publish on your plan, and your payments.' },
  { at: 'checklist', icon: 'check', title: 'Your checklist',
    text: 'Your first steps, ticked off as you go. The tour is always in your menu if you want to see it again.' },
];

type Box = { top: number; left: number; width: number; height: number };
const PAD = 6;
const POP_W = 360;

/**
 * Тур по кабінету ріелтора (DESIGN.md §14): затемнення з «вікном» навколо розділу меню
 * і біла картка з поясненням поруч — «2 of 9», заголовок, текст, «Skip tour», ← і «Next».
 * На телефоні картка стоїть знизу над нижньою панеллю, а розділ підсвічується у стрічці вкладок.
 * Стартує сам при першому відкритті кабінету (після модалки привітання), з чек-листа, з меню (?tour=1).
 */
export default function CabinetTour({ meId, auto }: { meId: string; auto: boolean }) {
  const t = useT();
  const sp = useSearchParams();
  const [steps, setSteps] = useState<Step[] | null>(null);
  const [i, setI] = useState(0);
  const [box, setBox] = useState<Box | null>(null);
  const [phone, setPhone] = useState(false);
  const pop = useRef<HTMLDivElement>(null);
  const [popH, setPopH] = useState(0);

  const begin = useCallback(() => {
    const found = STEPS.filter((s) => document.querySelector(`[data-tour="${s.at}"]`));
    if (!found.length) return;
    setSteps(found); setI(0);
    gaEvent('cabinet_tour_start', {});
  }, []);

  const end = useCallback((how: 'done' | 'skip') => {
    markTourDone(meId);
    window.dispatchEvent(new Event(TOUR_EVENT + ':done'));
    gaEvent('cabinet_tour_end', { how });
    setSteps(null); setBox(null);
  }, [meId]);

  // старт з чек-листа (подія) і з меню (?tour=1)
  useEffect(() => {
    window.addEventListener(TOUR_EVENT, begin);
    return () => window.removeEventListener(TOUR_EVENT, begin);
  }, [begin]);
  const asked = sp.get('tour');
  useEffect(() => {
    if (!asked) return;
    const url = new URL(window.location.href);
    url.searchParams.delete('tour');
    window.history.replaceState(window.history.state, '', url);
    const id = setTimeout(begin, 300);
    return () => clearTimeout(id);
  }, [asked, begin]);

  // сам — один раз на акаунт, і не поверх модалки привітання
  useEffect(() => {
    if (!auto || tourDone(meId)) return;
    let id: ReturnType<typeof setTimeout>;
    const go = () => { id = setTimeout(() => { if (!document.querySelector('.onb')) begin(); }, 500); };
    const later = () => go();
    window.addEventListener(WELCOME_CLOSED, later);
    go();
    return () => { clearTimeout(id); window.removeEventListener(WELCOME_CLOSED, later); };
  }, [auto, meId, begin]);

  const step = steps?.[i] ?? null;

  // де зараз якорь: прокручуємо до нього і стежимо за прокруткою й розміром вікна
  useEffect(() => {
    if (!step) return;
    const el = document.querySelector<HTMLElement>(`[data-tour="${step.at}"]`);
    if (!el) return;
    const mq = window.matchMedia('(max-width:860px)');
    el.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
    let raf = 0;
    const measure = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const r = el.getBoundingClientRect();
        setBox({ top: r.top - PAD, left: r.left - PAD, width: r.width + PAD * 2, height: r.height + PAD * 2 });
        setPhone(mq.matches);
      });
    };
    measure();
    // плавна прокрутка: міряємо ще кілька разів, поки вона йде
    const ticks = [120, 260, 420].map((ms) => setTimeout(measure, ms));
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => {
      cancelAnimationFrame(raf); ticks.forEach(clearTimeout);
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [step]);

  useLayoutEffect(() => { if (pop.current) setPopH(pop.current.offsetHeight); }, [step, box, phone]);

  useEffect(() => {
    if (!steps) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') end('skip');
      if (e.key === 'ArrowRight') setI((x) => (x + 1 < steps.length ? x + 1 : x));
      if (e.key === 'ArrowLeft') setI((x) => Math.max(0, x - 1));
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [steps, end]);

  useEffect(() => { pop.current?.querySelector<HTMLElement>('.tour__next')?.focus({ preventScroll: true }); }, [i, steps]);

  if (!steps || !step || !box) return null;

  const last = i === steps.length - 1;
  const vw = window.innerWidth;
  const vh = window.innerHeight;

  // ПК: праворуч від якоря (меню кабінету зліва); не влазить — під ним або над ним
  let style: React.CSSProperties | undefined;
  if (!phone) {
    const right = box.left + box.width + 12;
    if (right + POP_W + 16 <= vw) {
      style = { left: right, top: Math.min(Math.max(16, box.top), vh - popH - 16) };
    } else {
      const left = Math.min(Math.max(16, box.left), vw - POP_W - 16);
      const below = box.top + box.height + 12;
      style = below + popH + 16 <= vh ? { left, top: below } : { left, top: Math.max(16, box.top - popH - 12) };
    }
  }

  return createPortal(
    <div className="tour" role="presentation">
      <svg className="tour__dim" width={vw} height={vh} aria-hidden="true">
        <defs>
          <mask id="tour-hole">
            <rect width={vw} height={vh} fill="#fff" />
            <rect x={box.left} y={box.top} width={box.width} height={box.height} rx={12} fill="#000" />
          </mask>
        </defs>
        <rect width={vw} height={vh} mask="url(#tour-hole)" />
      </svg>
      <div className="tour__ring" style={{ top: box.top, left: box.left, width: box.width, height: box.height }} aria-hidden="true" />

      <div ref={pop} className={`tour__pop ${phone ? 'tour__pop--dock' : ''}`} style={style}
        role="dialog" aria-modal="true" aria-labelledby="tour-title" aria-describedby="tour-text">
        <div className="tour__top">
          <span className="tour__ico"><Icon name={step.icon} size={18} /></span>
          <span className="tour__count">{t('{n} of {total}', { n: i + 1, total: steps.length })}</span>
          <button type="button" className="onb__x" aria-label={t('Close')} title={t('Close')} onClick={() => end('skip')}>
            <Icon name="close" size={16} />
          </button>
        </div>
        <h2 id="tour-title" className="tour__title">{t(step.title)}</h2>
        <p id="tour-text" className="tour__text">{t(step.text)}</p>
        <div className="tour__bar" aria-hidden="true">
          {steps.map((s, j) => <span key={s.at} className={j <= i ? 'is-on' : ''} />)}
        </div>
        <div className="tour__foot">
          {last ? <span /> : <button type="button" className="link-under tour__skip" onClick={() => end('skip')}>{t('Skip tour')}</button>}
          <div className="tour__acts">
            {i > 0 && (
              <button type="button" className="onb__back" aria-label={t('Back')} title={t('Back')} onClick={() => setI(i - 1)}>
                <Icon name="arrowLeft" size={18} />
              </button>
            )}
            <button type="button" className="btn btn--primary btn--sm tour__next" onClick={() => (last ? end('done') : setI(i + 1))}>
              {t(last ? 'Got it' : 'Next')}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
