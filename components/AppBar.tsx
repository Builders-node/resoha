'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import Icon from './Icon';
import Logo from './Logo';
import { useT } from './LangProvider';
import { useLp } from './useLp';
import { stripLang } from '@/lib/i18n/paths';

/**
 * Верхня панель застосунку — лише коли сайт відкрито з головного екрана (PWA, display-mode: standalone),
 * і лише на телефоні. У такому вікні немає браузерної кнопки «назад», тож панель її дає:
 * шеврон зліва на всіх сторінках, крім кореневих вкладок нижньої панелі; посередині — назва розділу,
 * а коли H1 сторінки сховався під панель — сам H1 (як великий заголовок в iOS); справа — «Поділитися».
 * На звичайному сайті панель схована CSS-ом (`html[data-pwa]` ставить скрипт у app/layout.tsx до першого кадру),
 * тож кнопок «назад» у браузері не з'являється. Стиль — DESIGN.md §14.
 */

/** Кореневі екрани: на них немає «назад», як на вкладках нижньої панелі в нативних застосунках. */
const ROOTS = ['/', '/listings', '/developments', '/agents', '/saved', '/account', '/agent', '/admin', '/menu'];

/** Коротка назва розділу для панелі — поки H1 сторінки ще видно. */
const SECTIONS: [RegExp, string][] = [
  [/^\/listings/, 'Listings'],
  [/^\/developments/, 'New developments'],
  [/^\/developers/, 'Developers'],
  [/^\/(agents|agency)/, 'Agents'],
  [/^\/saved/, 'Saved'],
  // /account — це «Saved» залогіненого (той самий екран, що й /saved), а не профіль
  [/^\/account/, 'Saved'],
  [/^\/profile/, 'Profile'],
  [/^\/agent$/, 'Dashboard'],
  [/^\/admin/, 'Admin'],
  [/^\/compare/, 'Compare'],
  [/^\/blog/, 'Blog'],
  [/^\/guides/, 'Guides'],
  [/^\/areas/, 'Areas'],
  [/^\/market/, 'Market'],
  [/^\/faq/, 'FAQ'],
  [/^\/about/, 'About'],
  [/^\/for-agents/, 'For agents'],
  [/^\/land-passport/, 'Land passport'],
];

/** Куди вести «назад», якщо застосунок відкрили одразу на внутрішній сторінці (ярлик, посилання). */
function parentOf(path: string) {
  const cut = path.replace(/\/+$/, '').split('/').slice(0, -1).join('/');
  return cut || '/';
}

const STACK_KEY = 'appbar:stack';
const readStack = (): string[] => {
  try { return JSON.parse(sessionStorage.getItem(STACK_KEY) || '[]'); } catch { return []; }
};

export default function AppBar() {
  const t = useT();
  const lp = useLp();
  const router = useRouter();
  const full = usePathname();
  const path = stripLang(full).path;
  const isRoot = ROOTS.includes(path);
  const section = SECTIONS.find(([re]) => re.test(path))?.[1];
  // H1, коли він сховався під панель; прив'язаний до адреси — після переходу старий не показуємо
  const [hd, setHd] = useState({ at: '', text: '' });
  const heading = hd.at === full ? hd.text : '';
  const [share, setShare] = useState<'ios' | 'other' | null>(null);
  const bar = useRef<HTMLElement>(null);

  // Власний стек переходів у межах вікна: знаємо, чи є куди повертатися історією,
  // а не виходити із застосунку (у standalone history.back() з першої сторінки нічого не робить).
  useEffect(() => {
    const s = readStack();
    if (s.at(-2) === full) s.pop();
    else if (s.at(-1) !== full) s.push(full);
    try { sessionStorage.setItem(STACK_KEY, JSON.stringify(s.slice(-50))); } catch { /* приватний режим */ }
  }, [full]);

  useEffect(() => {
    if (typeof navigator.share !== 'function') return;
    // iOS — квадрат зі стрілкою вгору, Android — три точки зі зв'язками: як звикли на кожній платформі
    const id = requestAnimationFrame(() => setShare(/iPhone|iPad|iPod/.test(navigator.userAgent) ? 'ios' : 'other'));
    return () => cancelAnimationFrame(id);
  }, []);

  // H1 пішов під панель — показуємо його в панелі
  useEffect(() => {
    const on = () => {
      const h1 = document.querySelector('main h1');
      const edge = bar.current?.getBoundingClientRect().bottom ?? 0;
      const gone = !!h1 && edge > 0 && h1.getBoundingClientRect().bottom <= edge;
      const text = gone ? (h1!.textContent ?? '').trim() : '';
      setHd((p) => (p.at === full && p.text === text ? p : { at: full, text }));
    };
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, [full]);

  function back() {
    if (readStack().length > 1) router.back();
    else router.push(lp(parentOf(path)));
  }

  async function doShare() {
    try { await navigator.share({ title: document.title, url: location.href }); } catch { /* скасували */ }
  }

  const title = heading || (section ? t(section) : '');

  return (
    <header className="appbar" ref={bar}>
      <div className="appbar__in">
        <div className="appbar__side">
          {isRoot ? (
            <Link className="appbar__logo" href={lp('/')} aria-label="Hogarli"><Logo size={26} /></Link>
          ) : (
            <button type="button" className="appbar__btn" onClick={back} aria-label={t('Back')} title={t('Back')}>
              <Icon name="back" size={22} />
            </button>
          )}
        </div>
        <div className={`appbar__title ${heading ? 'is-heading' : ''}`}>{title || 'Hogarli'}</div>
        <div className="appbar__side appbar__side--end">
          {!isRoot && share && (
            <button type="button" className="appbar__btn" onClick={doShare} aria-label={t('Share')} title={t('Share')}>
              <Icon name={share === 'ios' ? 'shareIos' : 'share'} size={22} />
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
