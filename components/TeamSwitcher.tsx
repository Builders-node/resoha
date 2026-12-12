'use client';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Icon from './Icon';
import { useT } from './LangProvider';
import { fmtNumber } from '@/lib/format';
import { roleLabel, type AgencyRole } from '@/lib/teamRoles';
import type { Agency } from '@/lib/types';

export type TeamOption = { agency: Agency; isOwner: boolean; active: boolean; role?: AgencyRole; listings?: number };

/** Логотип агенції або квадрат її кольору з ініціалами (як .adm-logo, лише менший). */
export function TeamLogo({ agency, size = 36 }: { agency: Agency; size?: 24 | 36 }) {
  const ini = agency.name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  return agency.logo
    ? <img className={`tsw-logo tsw-logo--${size} tsw-logo--img`} src={agency.logo} alt="" />
    : <span className={`tsw-logo tsw-logo--${size}`} style={{ background: agency.brand || undefined }} aria-hidden>{ini}</span>;
}

/**
 * Перемикач агенції — над меню кабінету на ПК і в шапці на телефоні (DESIGN.md §14): біла пілюля з лого, назвою й шевроном.
 * Він лише показує кабінет обраної агенції; куди піде нове оголошення, людина бачить і обирає у формі («Publish under»).
 * На ПК відкриває білий поповер під кнопкою, на телефоні — нижній лист. Рядок команди: лого, назва,
 * «роль · N listings», галочка в активної; внизу — «Agency settings», «New agency…», «Join with a code…».
 */
export default function TeamSwitcher({ teams, current, onSwitch, onManage, onCreate, onJoin, block = false }: {
  teams: TeamOption[];
  current: Agency;
  onSwitch: (agencyId: string) => void;
  onManage?: () => void;
  /** «New agency…» і «Join with a code…» — тут, а не окремим блоком «Your teams» на сторінці агенції */
  onCreate?: () => void;
  onJoin?: () => void;
  /** на всю ширину — у меню кабінету */
  block?: boolean;
}) {
  const t = useT();
  const [open, setOpen] = useState<false | 'pop' | 'sheet'>(false);
  const btnRef = useRef<HTMLButtonElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);

  useLayoutEffect(() => {
    if (open !== 'pop') return;
    const b = btnRef.current?.getBoundingClientRect();
    const p = popRef.current;
    if (!b || !p) return;
    const h = p.offsetHeight, w = p.offsetWidth, gap = 8, edge = 8;
    const below = b.bottom + gap + h <= window.innerHeight - edge || b.top - gap - h < edge;
    setPos({ top: below ? b.bottom + gap : b.top - gap - h, left: Math.max(edge, Math.min(b.left, window.innerWidth - w - edge)) });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => {
      const n = e.target as Node;
      if (!btnRef.current?.contains(n) && !popRef.current?.contains(n)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); btnRef.current?.focus(); } };
    const close = () => setOpen(false);
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', esc);
    if (open === 'pop') { window.addEventListener('scroll', close, true); window.addEventListener('resize', close); }
    const prev = document.body.style.overflow;
    if (open === 'sheet') document.body.style.overflow = 'hidden';
    // фокус на активну команду — стрілками далі
    popRef.current?.querySelector<HTMLButtonElement>('.tsw-item.is-on')?.focus();
    return () => {
      document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc);
      window.removeEventListener('scroll', close, true); window.removeEventListener('resize', close);
      document.body.style.overflow = prev;
    };
  }, [open]);

  const toggle = () => setOpen((o) => o ? false : (window.matchMedia('(max-width:860px)').matches ? 'sheet' : 'pop'));
  const pick = (id: string) => { setOpen(false); if (id !== current.id) onSwitch(id); };
  const arrows = (e: React.KeyboardEvent) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const items = [...(popRef.current?.querySelectorAll<HTMLButtonElement>('.tsw-item') ?? [])];
    const i = items.indexOf(document.activeElement as HTMLButtonElement);
    items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus();
  };

  const list = (
    <>
      <div className="tsw-cap">{t('Your agencies')}</div>
      {teams.map((x) => {
        const on = x.agency.id === current.id;
        const meta = [t(roleLabel(x.role ?? (x.isOwner ? 'owner' : 'agent')))];
        if (x.listings != null) meta.push(x.listings === 1 ? t('1 listing') : t('{n} listings', { n: fmtNumber(x.listings) }));
        return (
          <button key={x.agency.id} type="button" role="menuitemradio" aria-checked={on}
            className={`tsw-item ${on ? 'is-on' : ''}`} onClick={() => pick(x.agency.id)}>
            <TeamLogo agency={x.agency} />
            <span className="tsw-item__txt">
              <span className="tsw-item__name">{x.agency.name}</span>
              <span className="tsw-item__meta">{meta.join(' · ')}</span>
            </span>
            {on && <Icon name="check" size={18} className="tsw-item__check" />}
          </button>
        );
      })}
      {(onManage || onCreate || onJoin) && <hr className="tsw-sep" />}
      {onManage && (
        <button type="button" className="tsw-manage" onClick={() => { setOpen(false); onManage(); }}>
          <Icon name="sliders" size={18} /> {t('Agency settings')}
        </button>
      )}
      {onCreate && (
        <button type="button" className="tsw-manage" onClick={() => { setOpen(false); onCreate(); }}>
          <Icon name="plus" size={18} /> {t('New agency…')}
        </button>
      )}
      {onJoin && (
        <button type="button" className="tsw-manage" onClick={() => { setOpen(false); onJoin(); }}>
          <Icon name="key" size={18} /> {t('Join with a code…')}
        </button>
      )}
    </>
  );

  return (
    <>
      <button ref={btnRef} type="button" className={`tsw ${block ? 'tsw--block' : ''} ${open ? 'is-open' : ''}`} onClick={toggle}
        aria-haspopup="menu" aria-expanded={!!open} title={t('Switch agency')}>
        <TeamLogo agency={current} size={24} />
        <span className="tsw__name">{current.name}</span>
        <Icon name="caretDown" size={16} className="tsw__caret" />
      </button>
      {open === 'pop' && createPortal(
        <div className="tsw-pop" role="menu" aria-label={t('Switch agency')} ref={popRef} onKeyDown={arrows}
          style={pos ? { top: pos.top, left: pos.left } : { top: 0, left: 0, visibility: 'hidden' }}>{list}</div>,
        document.body,
      )}
      {open === 'sheet' && createPortal(
        <div className="sheet-wrap">
          <div className="sheet" ref={popRef} role="menu" aria-label={t('Switch agency')} onKeyDown={arrows}>
            <div className="sheet__head">
              <span className="sheet__grip" />
              <button type="button" className="modal__close sheet__close" aria-label={t('Close')} title={t('Close')} onClick={() => setOpen(false)}>
                <Icon name="close" size={20} />
              </button>
            </div>
            <div className="tsw-sheet">{list}</div>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
