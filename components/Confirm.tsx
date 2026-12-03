'use client';
import { useEffect, useState } from 'react';
import { useT } from './LangProvider';

/**
 * Підтвердження в стилі сайту замість window.confirm (DESIGN.md §10):
 * `if (!(await ask(t('Delete “{title}”?', …), { ok: 'Delete', danger: true }))) return;`
 * Вікно одне на сайт — ConfirmHost у app/layout.tsx. Текст передаємо вже перекладеним,
 * підпис кнопки — англійським ключем, його перекладе хост.
 */
type Req = { text: string; ok: string; danger: boolean; done: (yes: boolean) => void };

export function ask(text: string, opts: { ok?: string; danger?: boolean } = {}): Promise<boolean> {
  return new Promise((done) => {
    window.dispatchEvent(new CustomEvent<Req>('hogarli:confirm', {
      detail: { text, ok: opts.ok ?? 'Confirm', danger: opts.danger ?? false, done },
    }));
  });
}

export default function ConfirmHost() {
  const t = useT();
  const [req, setReq] = useState<Req | null>(null);

  useEffect(() => {
    const on = (e: Event) => setReq((e as CustomEvent<Req>).detail);
    window.addEventListener('hogarli:confirm', on);
    return () => window.removeEventListener('hogarli:confirm', on);
  }, []);

  useEffect(() => {
    if (!req) return;
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') close(false); };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });

  function close(yes: boolean) {
    req?.done(yes);
    setReq(null);
  }

  if (!req) return null;
  return (
    <div className="modal is-open" onClick={(e) => e.target === e.currentTarget && close(false)}>
      <div className="modal__box modal__box--sm confirm" role="alertdialog" aria-modal="true" aria-labelledby="confirm-text">
        <p id="confirm-text" className="confirm__text">{req.text}</p>
        <div className="confirm__foot">
          <button type="button" className="link-under" onClick={() => close(false)}>{t('Cancel')}</button>
          <button type="button" autoFocus className={`btn ${req.danger ? 'btn--danger' : 'btn--primary'}`} onClick={() => close(true)}>
            {t(req.ok)}
          </button>
        </div>
      </div>
    </div>
  );
}
