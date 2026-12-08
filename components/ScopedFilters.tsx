'use client';
import { useMemo, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import Icon from './Icon';
import FilterChips from './FilterChips';
import FiltersModal from './FiltersModal';
import { useT } from './LangProvider';
import { EMPTY_FILTERS, type Filters, countActive, fromParams, toQuery } from '@/lib/filters';

type Scope = { agencyId?: string; agentId?: string };

/**
 * Фільтри каталогу на сторінці агенції чи ріелтора: та сама модалка й ті самі чипи, але лише
 * по їхніх об'єктах. Стан живе в адресі (?beds=2&priceMax=…), сторінку фільтрує сервер.
 * Вкладка угоди (deal) — своя над сіткою, тож у модалці її не чіпаємо й при застосуванні зберігаємо.
 */
function useScopedFilters(scope: Scope) {
  const sp = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const filters = useMemo<Filters>(
    () => ({ ...fromParams(sp), agencyId: scope.agencyId ?? '', agentId: scope.agentId ?? '' }),
    [sp, scope.agencyId, scope.agentId],
  );
  const apply = (f: Filters) => {
    // агенція й ріелтор — це сама сторінка, в адресу їх не пишемо; номер сторінки скидаємо
    const qs = toQuery({ ...f, agencyId: '', agentId: '' });
    router.push(`${pathname}${qs ? `?${qs}` : ''}#listings`, { scroll: false });
  };
  const patch = (p: Partial<Filters>) => apply({ ...filters, ...p });
  const reset = () => apply({ ...EMPTY_FILTERS, deal: filters.deal });
  return { filters, apply, patch, reset, active: countActive(filters) };
}

/** Кнопка «Filters» з лічильником + модалка каталогу. */
export function ScopedFiltersButton(scope: Scope) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const { filters, apply, active } = useScopedFilters(scope);
  return (
    <>
      <button type="button" className={`fbtn fbtn--sm ${active > 0 ? 'is-on' : ''}`} onClick={() => setOpen(true)}
        aria-label={t('Filters')}>
        <Icon name="sliders" size={18} /> <span className="fbtn__t">{t('Filters')}</span>
        {active > 0 && <span className="fbtn__n">{active}</span>}
      </button>
      <FiltersModal open={open} filters={filters} onClose={() => setOpen(false)} onApply={apply} />
    </>
  );
}

/** Увімкнені фільтри чипами з хрестиком — під рядком вкладок. */
export function ScopedFilterChips(scope: Scope) {
  const { filters, patch, reset } = useScopedFilters(scope);
  return <FilterChips filters={filters} onChange={patch} onReset={reset} />;
}

/** «Clear filters» у порожньому стані, коли під фільтри нічого не підійшло. */
export function ScopedFiltersClear(scope: Scope) {
  const t = useT();
  const { reset } = useScopedFilters(scope);
  return <button type="button" className="btn" onClick={reset}>{t('Clear filters')}</button>;
}
