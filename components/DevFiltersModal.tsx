'use client';
import { useState } from 'react';
import Icon from './Icon';
import { useT } from './LangProvider';
import { useMoney } from './CurrencyProvider';
import { STAGE_GROUPS } from '@/lib/units';

/** pay: '' — будь-які умови; 'plan' — є розстрочка від забудовника; 'zero' — розстрочка без відсотків */
export type DevFilters = { year: string; area: string; cap: string; pay: string; stage: string };
export const EMPTY_DEV_FILTERS: DevFilters = { year: '', area: '', cap: '', pay: '', stage: '' };

/**
 * Фільтри новобудов — у такій самій модалці, як «Filters» у каталозі: секції з іконкою,
 * варіанти сірими чипами (вибраний чорний), унизу Reset і «Show N developments».
 * Чернетка застосовується лише по кнопці — лічильник показує, скільки ЖК буде.
 */
export default function DevFiltersModal({ open, value, years, areas, caps, count, onApply, onClose }: {
  open: boolean; value: DevFilters; years: number[]; areas: string[]; caps: number[];
  /** скільки ЖК лишиться з такими фільтрами */
  count: (f: DevFilters) => number;
  onApply: (f: DevFilters) => void; onClose: () => void;
}) {
  const t = useT();
  const money = useMoney();
  const [draft, setDraft] = useState(value);
  // модалку відкрили знову — чернетка починається з того, що зараз застосовано
  const [seenOpen, setSeenOpen] = useState(open);
  if (open !== seenOpen) { setSeenOpen(open); if (open) setDraft(value); }
  const set = (patch: Partial<DevFilters>) => setDraft((d) => ({ ...d, ...patch }));
  const n = count(draft);

  const chip = (on: boolean, label: string, onClick: () => void, key: string) => (
    <button key={key} type="button" className={`chip-btn ${on ? 'is-on' : ''}`} aria-pressed={on} onClick={onClick}>{label}</button>
  );

  return (
    <div className={`modal ${open ? 'is-open' : ''}`} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal__box">
        <div className="modal__head">
          <h3>{t('Filters')}</h3>
          <button className="modal__close" onClick={onClose} aria-label={t('Close')}><Icon name="close" size={20} /></button>
        </div>

        <div className="modal__body">
          <section className="fsec">
            <div className="fsec__head"><span className="fsec__ico"><Icon name="clock" size={19} /></span><h4>{t('Completion')}</h4></div>
            <div className="chip-row">
              {chip(!draft.year, t('Any year'), () => set({ year: '' }), 'any')}
              {chip(draft.year === 'ready', t('Completed'), () => set({ year: 'ready' }), 'ready')}
              {years.map((y) => chip(draft.year === String(y), String(y), () => set({ year: String(y) }), String(y)))}
            </div>
          </section>

          <section className="fsec">
            <div className="fsec__head"><span className="fsec__ico"><Icon name="crane" size={19} /></span><h4>{t('Construction')}</h4></div>
            <div className="chip-row">
              {chip(!draft.stage, t('Any stage'), () => set({ stage: '' }), 'any')}
              {STAGE_GROUPS.map(([k, label]) => chip(draft.stage === k, t(label), () => set({ stage: k }), k))}
            </div>
          </section>

          <section className="fsec">
            <div className="fsec__head"><span className="fsec__ico"><Icon name="pin" size={19} /></span><h4>{t('Area')}</h4></div>
            <div className="chip-row">
              {chip(!draft.area, t('All areas'), () => set({ area: '' }), 'any')}
              {areas.map((a) => chip(draft.area === a, a, () => set({ area: a }), a))}
            </div>
          </section>

          <section className="fsec">
            <div className="fsec__head"><span className="fsec__ico"><Icon name="calendar" size={19} /></span><h4>{t('Payment plan')}</h4></div>
            <div className="chip-row">
              {chip(!draft.pay, t('Any terms'), () => set({ pay: '' }), 'any')}
              {chip(draft.pay === 'plan', t('Developer payment plan'), () => set({ pay: 'plan' }), 'plan')}
              {chip(draft.pay === 'zero', t('Interest-free plan'), () => set({ pay: 'zero' }), 'zero')}
            </div>
          </section>

          <section className="fsec">
            <div className="fsec__head"><span className="fsec__ico"><Icon name="wallet" size={19} /></span><h4>{t('Prices from')}</h4></div>
            <div className="chip-row">
              {chip(!draft.cap, t('Any price'), () => set({ cap: '' }), 'any')}
              {caps.map((p) => chip(draft.cap === String(p), t('under {price}', { price: money.amount(p) }), () => set({ cap: String(p) }), String(p)))}
            </div>
          </section>
        </div>

        <div className="modal__foot">
          <button className="btn btn--ghost btn--lg" onClick={() => setDraft(EMPTY_DEV_FILTERS)}>{t('Reset')}</button>
          <button className="btn btn--primary btn--lg" onClick={() => { onApply(draft); onClose(); }}>
            {t(n === 1 ? 'Show {n} development' : 'Show {n} developments', { n })}
          </button>
        </div>
      </div>
    </div>
  );
}
