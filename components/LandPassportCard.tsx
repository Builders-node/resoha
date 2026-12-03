'use client';
import { useState } from 'react';
import Icon from './Icon';
import AdminModal from './AdminModal';
import { useT } from './LangProvider';

/**
 * Паспорт ділянки на сторінці обʼєкта: компактна картка з підсумком (оцінка, 3 цифри, перевірки),
 * повний паспорт відкривається в модалці — на телефоні на весь екран. Повний текст лишається в DOM
 * лише для друку (.land__print), щоб PDF/друк сторінки його не втратили.
 */
export default function LandPassportCard({ score, scoreTone, sub, facts, checks, children }: {
  score: string;
  scoreTone: string;
  sub: string;
  facts: { k: string; v: string }[];
  checks: { ok: number; of: number };
  children: React.ReactNode;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  return (
    <>
      <section className="lpc no-print" id="land-check">
        <button type="button" className="lpc__card" onClick={() => setOpen(true)} aria-haspopup="dialog">
          <span className="lpc__ico"><Icon name="deed" size={20} /></span>
          <span className="lpc__main">
            <span className="lpc__top">
              <b className="lpc__title">{t('Land passport')}</b>
              <span className={`land__score land__score--${scoreTone} lpc__score`}>{score}</span>
            </span>
            <span className="lpc__sub">{sub}</span>
            {facts.length > 0 && (
              <span className="lpc__facts">
                {facts.map((f) => <span key={f.k}><span className="lpc__k">{f.k}</span> <b>{f.v}</b></span>)}
              </span>
            )}
            <span className="lpc__more">
              {t('{ok} of {of} checks on the ground', { ok: checks.ok, of: checks.of })}
              <span className="link-under">{t('Open passport')}</span>
            </span>
          </span>
          <Icon name="chevron" size={16} className="lpc__chev" />
        </button>
      </section>
      <div className="land__print">{children}</div>
      {open && (
        <AdminModal wide title={t('Land passport')} sub={sub} onClose={() => setOpen(false)}>
          {children}
        </AdminModal>
      )}
    </>
  );
}
