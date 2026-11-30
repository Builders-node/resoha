'use client';

/** Рядків на сторінку в таблицях адмінки. */
export const PAGE = 25;

/** Сторінки по 25 рядків — як пагінатор каталогу. */
export default function Pager({ page, pages, onPage }: { page: number; pages: number; onPage: (n: number) => void }) {
  if (pages <= 1) return null;
  // перша, остання і по одній навколо поточної; решта — «…»
  const nums = [...new Set([1, page - 1, page, page + 1, pages])].filter((n) => n >= 1 && n <= pages).sort((a, b) => a - b);
  return (
    <nav className="pager" aria-label="Pages">
      <button type="button" className="pager__btn" disabled={page === 1} aria-label="Previous page" onClick={() => onPage(page - 1)}>‹</button>
      {nums.map((n, i) => (
        <span key={n} style={{ display: 'contents' }}>
          {i > 0 && n - nums[i - 1] > 1 && <span className="pager__gap">…</span>}
          <button type="button" className={`pager__btn ${n === page ? 'is-on' : ''}`} aria-current={n === page ? 'page' : undefined} onClick={() => onPage(n)}>{n}</button>
        </span>
      ))}
      <button type="button" className="pager__btn" disabled={page === pages} aria-label="Next page" onClick={() => onPage(page + 1)}>›</button>
    </nav>
  );
}
