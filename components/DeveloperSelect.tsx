'use client';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Icon from './Icon';
import Photo from './Photo';
import { useT } from './LangProvider';
import type { Developer } from '@/lib/types';

/**
 * Вибір застройщика замість системного <select>: лого й назва в кожному рядку, пошук зверху,
 * стрілки й Enter з клавіатури. Список рендериться в body (position:fixed), щоб модалка його не обрізала.
 * value '' — «не вказано», 'new' — завести нового (якщо передано onNew).
 */
export default function DeveloperSelect({ developers, value, onChange, allowEmpty = true, onNew, size = 'md', label }: {
  developers: Pick<Developer, 'id' | 'name' | 'logo' | 'verified'>[];
  value: string;
  onChange: (id: string) => void;
  allowEmpty?: boolean;
  /** «+ Add a new developer…» унизу списку */
  onNew?: () => void;
  size?: 'md' | 'sm';
  label?: string;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [hi, setHi] = useState(0);
  const [pos, setPos] = useState<{ top: number; left: number; width: number; maxH: number } | null>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const current = developers.find((d) => d.id === value);
  const shown = useMemo(() => {
    const n = q.trim().toLowerCase();
    return n ? developers.filter((d) => d.name.toLowerCase().includes(n)) : developers;
  }, [developers, q]);
  // рядки списку: «не вказано» (без пошуку) + застройщики
  const rows: string[] = [...(allowEmpty && !q.trim() ? [''] : []), ...shown.map((d) => d.id)];

  // під кнопкою, а біля низу екрана — над нею
  useLayoutEffect(() => {
    if (!open) return;
    const b = btnRef.current?.getBoundingClientRect();
    if (!b) return;
    const edge = 8, gap = 6, want = 360;
    const below = window.innerHeight - b.bottom - gap - edge;
    const above = b.top - gap - edge;
    const down = below >= Math.min(want, 240) || below >= above;
    const maxH = Math.min(want, down ? below : above);
    const width = Math.max(b.width, 280);
    setPos({ top: down ? b.bottom + gap : b.top - gap - maxH, left: Math.min(b.left, window.innerWidth - width - edge), width, maxH });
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
    window.addEventListener('scroll', scroll, true);
    window.addEventListener('resize', scroll);
    return () => {
      document.removeEventListener('pointerdown', away);
      window.removeEventListener('scroll', scroll, true);
      window.removeEventListener('resize', scroll);
    };
  }, [open]);

  // фокус у пошук, щойно список став на місце (autoFocus у порталі спрацьовує не завжди)
  useEffect(() => { if (open && pos) inputRef.current?.focus({ preventScroll: true }); }, [open, pos]);

  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-i="${hi}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [hi]);

  function toggle() {
    if (open) return setOpen(false);
    setQ('');
    setHi(Math.max(0, rows.indexOf(value)));
    setOpen(true);
  }
  function pick(id: string) {
    onChange(id);
    setOpen(false);
    btnRef.current?.focus();
  }
  function key(e: React.KeyboardEvent) {
    if (e.key === 'ArrowDown') { e.preventDefault(); setHi((i) => Math.min(rows.length - 1, i + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setHi((i) => Math.max(0, i - 1)); }
    else if (e.key === 'Enter') { e.preventDefault(); if (rows[hi] !== undefined) pick(rows[hi]); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setOpen(false); btnRef.current?.focus(); }
  }

  return (
    <>
      <button type="button" ref={btnRef} className={`input dsel ${size === 'sm' ? 'input--sm dsel--sm' : ''} ${open ? 'is-open' : ''}`}
        aria-haspopup="listbox" aria-expanded={open} aria-label={label} onClick={toggle}
        onKeyDown={(e) => { if (!open && (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); toggle(); } }}>
        {value === 'new'
          ? <span className="dsel__name">{t('+ Add a new developer…')}</span>
          : current
            ? <><Logo d={current} /><span className="dsel__name">{current.name}</span></>
            : <span className="dsel__name dsel__ph">{t('Not specified')}</span>}
        <Icon name="caretDown" size={16} className="dsel__caret" />
      </button>
      {open && createPortal(
        <div className="dsel__pop" ref={popRef} onKeyDown={key}
          style={pos ? { top: pos.top, left: pos.left, width: pos.width, maxHeight: pos.maxH } : { top: 0, left: 0, visibility: 'hidden' }}>
          <div className="dsel__search">
            <Icon name="search" size={16} />
            <input ref={inputRef} value={q} onChange={(e) => { setQ(e.target.value); setHi(0); }}
              placeholder={t('Search {n} developers', { n: developers.length })} aria-label={t('Search developers')} />
          </div>
          <ul className="dsel__list" role="listbox" ref={listRef}>
            {rows.map((id, i) => {
              const d = developers.find((x) => x.id === id);
              return (
                <li key={id || 'none'} data-i={i} role="option" aria-selected={id === value}
                  className={`dsel__opt ${i === hi ? 'is-hi' : ''} ${id === value ? 'is-on' : ''}`}
                  onMouseEnter={() => setHi(i)} onClick={() => pick(id)}>
                  {d ? <Logo d={d} /> : <span className="dsel__logo dsel__logo--none"><Icon name="close" size={16} /></span>}
                  <span className="dsel__name">{d ? d.name : t('Not specified')}</span>
                  {d?.verified && <Icon name="verified" size={16} className="ico ico--verified" />}
                  {id === value && <Icon name="check" size={16} className="dsel__check" />}
                </li>
              );
            })}
            {!shown.length && <li className="dsel__empty">{t('No developers match the search')}</li>}
          </ul>
          {onNew && (
            <button type="button" className="dsel__new" onClick={() => { setOpen(false); onNew(); }}>
              <Icon name="plus" size={16} />{t('+ Add a new developer…').replace(/^\+\s*/, '')}
            </button>
          )}
        </div>,
        document.body,
      )}
    </>
  );
}

function Logo({ d }: { d: { name: string; logo: string } }) {
  return (
    <span className="dsel__logo">
      {d.logo ? <Photo src={d.logo} alt="" sizes="64px" /> : <span aria-hidden>{initials(d.name)}</span>}
    </span>
  );
}

function initials(name: string) {
  const w = name.replace(/[^\p{L}\p{N} ]/gu, ' ').split(/\s+/).filter(Boolean);
  return ((w[0]?.[0] ?? '') + (w[1]?.[0] ?? '')).toUpperCase() || '·';
}
