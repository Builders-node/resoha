import type { ReactNode } from 'react';

/** Порожній стан кабінету: біла плитка з іконкою поверх двох «карток-привидів», заголовок, пояснення
 *  і кнопки (.empty__acts). Стиль — DESIGN.md §11. */
export default function EmptyState({ icon, title, text, children }: {
  icon: ReactNode;
  title: string;
  text?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="empty empty--state">
      <div className="empty__art" aria-hidden>
        <span className="empty__ghost empty__ghost--l" />
        <span className="empty__ghost empty__ghost--r" />
        <div className="empty__badge">{icon}</div>
      </div>
      <h3 className="empty__title">{title}</h3>
      {text && <p className="empty__text">{text}</p>}
      {children && <div className="empty__acts">{children}</div>}
    </div>
  );
}
