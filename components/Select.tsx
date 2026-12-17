'use client';
import {
  Children, Fragment, isValidElement, useEffect, useId, useLayoutEffect, useMemo, useRef, useState,
  type CSSProperties, type ReactElement, type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import Icon from './Icon';
import { useT } from './LangProvider';

/**
 * Свій селект Hogarli замість системного <select> (DESIGN.md §6): кнопка як поле, список — білий поповер
 * у body на ПК і нижній лист на телефоні (≤860px). Пошук зверху, коли варіантів більше 8; стрілки, Enter, Esc,
 * Home/End і пошук за першою літерою — як у системного.
 *
 * Розмітка та сама, що в <select>, тож заміна механічна: діти — <option> / <optgroup>, `value` + `onChange(e)`
 * (у `e.target.value` — рядок) або `defaultValue` + `name` для звичайних форм (значення йде прихованим полем,
 * `required` працює). Клас (`input`, `input--sm`, `fbar__sel`, `crm-stage`…) лягає на кнопку.
 */

export type SelectChange = { target: { value: string; name: string }; currentTarget: { value: string; name: string } };

type Opt = { value: string; label: ReactNode; text: string; disabled: boolean; group?: string; title?: string };

type Props = {
  value?: string | number;
  defaultValue?: string | number;
  onChange?: (e: SelectChange) => void;
  name?: string;
  required?: boolean;
  disabled?: boolean;
  className?: string;
  style?: CSSProperties;
  id?: string;
  title?: string;
  autoFocus?: boolean;
  'aria-label'?: string;
  /** пошук у списку: за замовчуванням — коли варіантів більше 8 */
  search?: boolean;
  /** що показати на кнопці замість підпису варіанта (код країни «+504» замість «Honduras +504») */
  renderValue?: (value: string) => ReactNode;
  children?: ReactNode;
};

const SEARCH_FROM = 9;

function textOf(n: ReactNode): string {
  if (n == null || typeof n === 'boolean') return '';
  if (typeof n === 'string' || typeof n === 'number') return String(n);
  if (Array.isArray(n)) return n.map(textOf).join('');
  if (isValidElement(n)) return textOf((n.props as { children?: ReactNode }).children);
  return '';
}

function collect(nodes: ReactNode, out: Opt[], group?: string) {
  Children.forEach(nodes, (n) => {
    if (!isValidElement(n)) return;
    const el = n as ReactElement<{ children?: ReactNode; value?: string | number; disabled?: boolean; label?: string; title?: string }>;
    if (el.type === Fragment) return collect(el.props.children, out, group);
    if (el.type === 'optgroup') return collect(el.props.children, out, el.props.label);
    if (el.type === 'option') {
      const text = textOf(el.props.children);
      out.push({
        value: el.props.value != null ? String(el.props.value) : text,
        label: el.props.children, text, disabled: !!el.props.disabled, group, title: el.props.title,
      });
    }
  });
}

const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

export default function Select({
  value, defaultValue, onChange, name, required, disabled, className = 'input', style, id, title, autoFocus,
  'aria-label': ariaLabel, search, renderValue, children,
}: Props) {
  const t = useT();
  const opts = useMemo(() => { const o: Opt[] = []; collect(children, o); return o; }, [children]);
  const [inner, setInner] = useState(() => (defaultValue != null ? String(defaultValue) : opts[0]?.value ?? ''));
  const cur = value !== undefined ? String(value) : inner;
  const selected = opts.find((o) => o.value === cur) ?? (value === undefined ? undefined : opts[0]);

  const [open, setOpen] = useState<false | 'pop' | 'sheet'>(false);
  const [q, setQ] = useState('');
  const [hi, setHi] = useState(0);
  const [invalid, setInvalid] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number; width: number; maxH: number } | null>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const typed = useRef({ s: '', at: 0 });
  const listId = useId();

  const withSearch = search ?? opts.length >= SEARCH_FROM;
  const shown = useMemo(() => {
    const n = fold(q.trim());
    return n ? opts.filter((o) => fold(o.text).includes(n)) : opts;
  }, [opts, q]);

  useEffect(() => { if (autoFocus) btnRef.current?.focus(); }, [autoFocus]);

  // поповер під кнопкою, а біля низу екрана — над нею
  useLayoutEffect(() => {
    if (open !== 'pop') return;
    const b = btnRef.current?.getBoundingClientRect();
    if (!b) return;
    const edge = 8, gap = 6, want = 360;
    const below = window.innerHeight - b.bottom - gap - edge;
    const above = b.top - gap - edge;
    const down = below >= Math.min(want, 240) || below >= above;
    const maxH = Math.min(want, down ? below : above);
    const width = Math.min(Math.max(b.width, 220), window.innerWidth - edge * 2);
    setPos({ top: down ? b.bottom + gap : b.top - gap - maxH, left: Math.max(edge, Math.min(b.left, window.innerWidth - width - edge)), width, maxH });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => {
      const n = e.target as Node;
      if (!btnRef.current?.contains(n) && !popRef.current?.contains(n)) setOpen(false);
    };
    // прокрутка сторінки чи модалки зсуває кнопку — закриваємо; прокрутка самого списку — ні
    const scroll = (e: Event) => { if (!popRef.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('pointerdown', away);
    if (open === 'pop') { window.addEventListener('scroll', scroll, true); window.addEventListener('resize', scroll); }
    const prev = document.body.style.overflow;
    if (open === 'sheet') document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('pointerdown', away);
      window.removeEventListener('scroll', scroll, true);
      window.removeEventListener('resize', scroll);
      document.body.style.overflow = prev;
    };
  }, [open]);

  // фокус у пошук (або на список), щойно він став на місце
  useEffect(() => {
    if (!open || (open === 'pop' && !pos)) return;
    if (withSearch && open === 'pop') searchRef.current?.focus({ preventScroll: true });
    else listRef.current?.focus({ preventScroll: true });
  }, [open, pos, withSearch]);

  useEffect(() => {
    if (!open) return;
    listRef.current?.querySelector<HTMLElement>(`[data-i="${hi}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [hi, open, shown]);

  function show() {
    if (disabled) return;
    setQ('');
    setHi(Math.max(0, opts.findIndex((o) => o.value === cur)));
    setPos(null);
    setOpen(window.matchMedia('(max-width:860px)').matches ? 'sheet' : 'pop');
  }
  function close(focus = true) {
    setOpen(false);
    if (focus) btnRef.current?.focus({ preventScroll: true });
  }
  function pick(o: Opt | undefined) {
    if (!o || o.disabled) return;
    close();
    setInvalid(false);
    if (o.value === cur) return;
    if (value === undefined) setInner(o.value);
    const ev = { value: o.value, name: name ?? '' };
    onChange?.({ target: ev, currentTarget: ev });
  }
  const step = (from: number, dir: 1 | -1, list: Opt[]) => {
    for (let i = from + dir; i >= 0 && i < list.length; i += dir) if (!list[i].disabled) return i;
    return from;
  };
  // пошук за першими літерами, як у системного селекта
  function typeahead(ch: string, list: Opt[], from: number, now: number) {
    typed.current = { s: now - typed.current.at < 700 ? typed.current.s + ch : ch, at: now };
    const s = fold(typed.current.s);
    const n = list.length;
    for (let k = typed.current.s.length > 1 ? 0 : 1; k <= n; k++) {
      const i = (from + k) % n;
      if (!list[i].disabled && fold(list[i].text).startsWith(s)) return i;
    }
    return -1;
  }

  function onListKey(e: React.KeyboardEvent) {
    const list = shown;
    if (e.key === 'ArrowDown') { e.preventDefault(); setHi((i) => step(i, 1, list)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setHi((i) => step(i, -1, list)); }
    else if (e.key === 'Home') { e.preventDefault(); setHi(step(-1, 1, list)); }
    else if (e.key === 'End') { e.preventDefault(); setHi(step(list.length, -1, list)); }
    else if (e.key === 'Enter' || (e.key === ' ' && e.target === listRef.current)) { e.preventDefault(); pick(list[hi]); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
    else if (e.key === 'Tab') close(false);
    else if (e.target === listRef.current && e.key.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey) {
      const i = typeahead(e.key, list, hi, e.timeStamp);
      if (i >= 0) setHi(i);
    }
  }

  function onBtnKey(e: React.KeyboardEvent) {
    if (open) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ' || (e.altKey && e.key === 'ArrowDown')) {
      e.preventDefault(); show(); return;
    }
    if (e.key.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey) {
      const i = typeahead(e.key, opts, Math.max(0, opts.findIndex((o) => o.value === cur)), e.timeStamp);
      if (i >= 0) { e.preventDefault(); pick(opts[i]); }
    }
  }

  // події з порталу спливають React-деревом — не даємо їм дійти до рядка таблиці чи модалки
  const stop = (e: React.SyntheticEvent) => e.stopPropagation();
  const label = selected ? (renderValue ? renderValue(selected.value) : selected.label) : '';
  const caption = ariaLabel || title;

  const list = (
    <ul className="sel__list" role="listbox" id={listId} ref={listRef} tabIndex={-1} aria-label={caption}
      aria-activedescendant={shown[hi] ? `${listId}-${hi}` : undefined} onKeyDown={onListKey}>
      {shown.map((o, i) => (
        <Fragment key={`${o.group ?? ''}|${o.value}|${i}`}>
          {o.group && o.group !== shown[i - 1]?.group && <li className="sel__group" role="presentation">{o.group}</li>}
          <li id={`${listId}-${i}`} data-i={i} role="option" aria-selected={o.value === cur} aria-disabled={o.disabled || undefined}
            title={o.title} className={`sel__opt ${i === hi ? 'is-hi' : ''} ${o.value === cur ? 'is-on' : ''} ${o.disabled ? 'is-off' : ''}`}
            onMouseMove={() => { if (i !== hi && !o.disabled) setHi(i); }} onClick={() => pick(o)}>
            <span className="sel__txt">{o.label}</span>
            {o.value === cur && <Icon name="check" size={16} className="sel__check" />}
          </li>
        </Fragment>
      ))}
      {!shown.length && <li className="sel__empty" role="presentation">{t('Nothing matches the search')}</li>}
    </ul>
  );

  const searchBox = withSearch && (
    <div className="sel__search">
      <Icon name="search" size={16} />
      <input ref={searchRef} value={q} type="search" placeholder={t('Search')} aria-label={t('Search')}
        aria-controls={listId} aria-activedescendant={shown[hi] ? `${listId}-${hi}` : undefined}
        onChange={(e) => { setQ(e.target.value); setHi(0); }} onKeyDown={onListKey} />
    </div>
  );

  return (
    <>
      <button type="button" ref={btnRef} id={id} style={style} title={title} disabled={disabled}
        className={`sel ${className} ${open ? 'is-open' : ''} ${invalid ? 'is-invalid' : ''}`}
        role="combobox" aria-haspopup="listbox" aria-expanded={!!open} aria-controls={open ? listId : undefined} aria-label={ariaLabel}
        onClick={() => (open ? close() : show())} onKeyDown={onBtnKey}>
        <span className="sel__val">{label}</span>
        <Icon name="caretDown" size={16} className="sel__caret" />
      </button>
      {name != null && (required
        ? <input className="sel__req" tabIndex={-1} aria-hidden required name={name} value={cur} onChange={() => {}} onInvalid={() => setInvalid(true)} />
        : <input type="hidden" name={name} value={cur} />)}
      {open === 'pop' && createPortal(
        <div className="sel__pop" ref={popRef} onClick={stop} onPointerDown={stop} onKeyDown={stop}
          style={pos ? { top: pos.top, left: pos.left, width: pos.width, maxHeight: pos.maxH } : { top: 0, left: 0, visibility: 'hidden' }}>
          {searchBox}
          {list}
        </div>,
        document.body,
      )}
      {open === 'sheet' && createPortal(
        <div className="sheet-wrap sel-sheet" onPointerDown={stop} onKeyDown={stop}
          onClick={(e) => { e.stopPropagation(); if (e.target === e.currentTarget) close(false); }}>
          <div className="sheet" ref={popRef} role="dialog" aria-label={caption}>
            <div className="sheet__head">
              <span className="sheet__grip" />
              {caption && <span className="sel-sheet__title">{caption}</span>}
              <button type="button" className="modal__close sheet__close" aria-label={t('Close')} title={t('Close')} onClick={() => close()}>
                <Icon name="close" size={20} />
              </button>
            </div>
            {searchBox}
            {list}
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
