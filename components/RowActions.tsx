'use client';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Icon from './Icon';
import { useT } from './LangProvider';

export type RowAction = {
  label: string;
  icon: string;
  onClick?: () => void;
  /** зняти, видалити, заблокувати — завжди в меню, червоним і внизу */
  danger?: boolean;
  /** увімкнений стан (зірка «на головній») — кнопка підсвічена */
  on?: boolean;
  href?: string;
  /** посилання відкривається в новій вкладці (сторінка сайту, PDF) */
  newTab?: boolean;
  /** рідша дія — завжди в меню «⋯», навіть якщо місце для іконки є */
  menu?: boolean;
  /** додатковий клас кнопки, напр. star-btn для зірки «на головній» */
  className?: string;
};

/**
 * Дії рядка таблиці за правилом адмінки: щонайбільше три кнопки-іконки.
 * Якщо дій більше — дві перші іконками, решта в меню «⋯». Небезпечні дії
 * ніколи не стоять іконкою в рядку, лише в меню після розділювача.
 */
export default function RowActions({ actions, label = 'More actions' }: { actions: RowAction[]; label?: string }) {
  const safe = actions.filter((a) => !a.danger && !a.menu);
  const rare = actions.filter((a) => !a.danger && a.menu);
  const danger = actions.filter((a) => a.danger);
  const fitsInline = danger.length === 0 && rare.length === 0 && safe.length <= 3;
  const inline = fitsInline ? safe : safe.slice(0, 2);
  const menu = fitsInline ? [] : [...safe.slice(2), ...rare, ...danger];
  const menuSafe = menu.filter((a) => !a.danger);

  return (
    <div className="row-acts">
      {inline.map((a) => a.href ? (
        <a key={a.label} className={`btn btn--sm btn--ghost btn--icon ${a.on ? 'is-on' : ''}`} href={a.href}
          target={a.newTab ? '_blank' : undefined} rel={a.newTab ? 'noopener' : undefined} title={a.label} aria-label={a.label}>
          <Icon name={a.icon} size={16} />
        </a>
      ) : (
        <button key={a.label} type="button" className={`btn btn--sm btn--ghost btn--icon ${a.className ?? ''} ${a.on ? 'is-on' : ''}`}
          title={a.label} aria-label={a.label} aria-pressed={a.on} onClick={a.onClick}>
          <Icon name={a.icon} size={16} />
        </button>
      ))}
      {menu.length > 0 && (
        <Menu label={label}>
          {menuSafe.map((a) => <Item key={a.label} a={a} />)}
          {danger.length > 0 && menuSafe.length > 0 && <hr />}
          {danger.map((a) => <Item key={a.label} a={a} />)}
        </Menu>
      )}
    </div>
  );
}

function Item({ a }: { a: RowAction }) {
  const body = <><Icon name={a.icon} size={16} /> {a.label}</>;
  return a.href
    ? <a role="menuitem" href={a.href} target={a.newTab ? '_blank' : undefined} rel={a.newTab ? 'noopener' : undefined}>{body}</a>
    : <button type="button" role="menuitem" className={a.danger ? 'is-danger' : ''} onClick={a.onClick}>{body}</button>;
}

/**
 * Кнопка «⋯»; закривається кліком повз, Esc або вибором пункту.
 * На телефоні (≤860px) меню відкривається нижнім листом поверх сторінки — як «Other»,
 * щоб не вилазило за край екрана і пункти було зручно натискати пальцем.
 */
function Menu({ label, children }: { label: string; children: React.ReactNode }) {
  const t = useT();
  const [open, setOpen] = useState<false | 'pop' | 'sheet'>(false);
  const ref = useRef<HTMLSpanElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const popRef = useRef<HTMLSpanElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  // Поповер рендериться в body з position:fixed — так його не обрізає overflow картки таблиці.
  // Біля низу екрана відкривається вгору.
  useLayoutEffect(() => {
    if (open !== 'pop') return;
    const btn = ref.current?.getBoundingClientRect();
    const pop = popRef.current;
    if (!btn || !pop) return;
    const h = pop.offsetHeight, w = pop.offsetWidth, gap = 6, edge = 8;
    const below = btn.bottom + gap + h <= window.innerHeight - edge || btn.top - gap - h < edge;
    setPos({
      top: below ? btn.bottom + gap : btn.top - gap - h,
      left: Math.max(edge, Math.min(btn.right - w, window.innerWidth - w - edge)),
    });
  }, [open]);
  useEffect(() => {
    if (open !== 'pop') return;
    const close = () => setOpen(false);
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    return () => { window.removeEventListener('scroll', close, true); window.removeEventListener('resize', close); };
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => {
      const t = e.target as Node;
      if (!ref.current?.contains(t) && !sheetRef.current?.contains(t) && !popRef.current?.contains(t)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', esc);
    const prev = document.body.style.overflow;
    if (open === 'sheet') document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc);
      document.body.style.overflow = prev;
    };
  }, [open]);
  const toggle = () => setOpen((o) => o ? false : (window.matchMedia('(max-width:860px)').matches ? 'sheet' : 'pop'));
  return (
    <span className="row-menu" ref={ref}>
      <button type="button" className={`btn btn--sm btn--ghost btn--icon ${open ? 'is-on' : ''}`} title={label} aria-label={label}
        aria-haspopup="menu" aria-expanded={!!open} onClick={toggle}><Icon name="more" size={16} /></button>
      {open === 'pop' && createPortal(
        <span className="row-menu__pop row-menu__pop--float" role="menu" ref={popRef} onClick={() => setOpen(false)}
          style={pos ? { top: pos.top, left: pos.left } : { top: 0, left: 0, visibility: 'hidden' }}>{children}</span>,
        document.body,
      )}
      {open === 'sheet' && createPortal(
        <div className="sheet-wrap row-sheet">
          <div className="sheet" ref={sheetRef}>
            <div className="sheet__head">
              <span className="sheet__grip" />
              <button type="button" className="modal__close sheet__close" aria-label={t('Close')} title={t('Close')} onClick={() => setOpen(false)}>
                <Icon name="close" size={20} />
              </button>
            </div>
            <div className="row-menu__pop row-menu__pop--sheet" role="menu" onClick={() => setOpen(false)}>{children}</div>
          </div>
        </div>,
        document.body,
      )}
    </span>
  );
}
