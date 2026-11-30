'use client';
import { useEffect } from 'react';
import Icon from './Icon';

/**
 * Редагування в адмінці відкривається поверх списку, а не всередині нього:
 * таблиця лишається на місці, і після збереження адмін там, де й був.
 * Esc і клік по фону закривають; на телефоні вікно на весь екран.
 */
export default function AdminModal({ title, sub, onClose, wide, children }: {
  title: string;
  sub?: React.ReactNode;
  onClose: () => void;
  /** широке вікно — для форми оголошення з кроками й картою */
  wide?: boolean;
  children: React.ReactNode;
}) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', esc);
    // сторінка під вікном не прокручується разом із ним
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', esc); document.body.style.overflow = prev; };
  }, [onClose]);

  return (
    <div className="modal is-open adm-modal" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal__box adm-modal__box ${wide ? 'adm-modal__box--wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="adm-modal__head">
          <div>
            <h3>{title}</h3>
            {sub && <div className="muted small">{sub}</div>}
          </div>
          <button type="button" className="modal__close" aria-label="Close" title="Close (Esc)" onClick={onClose}>
            <Icon name="close" size={20} />
          </button>
        </div>
        <div className="adm-modal__body">{children}</div>
      </div>
    </div>
  );
}
