'use client';

import Icon from './Icon';

/** «Show less» в конце раскрытого <details>: сворачивает текст и возвращает к его началу. */
export default function SeoLess({ label }: { label: string }) {
  return (
    <button type="button" className="btn btn--ghost seo-text__lessbtn"
      onClick={(e) => {
        const d = e.currentTarget.closest('details');
        if (!d) return;
        d.open = false;
        d.closest('.seo-text')?.scrollIntoView({ block: 'start', behavior: 'smooth' });
      }}>
      {label}<Icon name="chevron" size={18} />
    </button>
  );
}
