'use client';
import { useEffect, useRef, useState } from 'react';
import Icon from './Icon';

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

/** Кнопка «⋯»; закривається кліком повз, Esc або вибором пункту. */
function Menu({ label, children }: { label: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc); };
  }, [open]);
  return (
    <span className="row-menu" ref={ref}>
      <button type="button" className={`btn btn--sm btn--ghost btn--icon ${open ? 'is-on' : ''}`} title={label} aria-label={label}
        aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}><Icon name="more" size={16} /></button>
      {open && <span className="row-menu__pop" role="menu" onClick={() => setOpen(false)}>{children}</span>}
    </span>
  );
}
