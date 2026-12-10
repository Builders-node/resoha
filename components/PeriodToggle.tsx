'use client';

import { useState } from 'react';
import { useT } from './LangProvider';

/**
 * Переключатель периода оплаты на лендинге: «3 months / 1 year». Цены обоих периодов уже в разметке
 * (data-show), переключатель только меняет data-period у обёртки .b2b-period — без JS видна цена за 3 месяца.
 */
export default function PeriodToggle({ saving }: { saving: number }) {
  const t = useT();
  const [period, setPeriod] = useState<'quarter' | 'year'>('quarter');
  const pick = (p: 'quarter' | 'year', el: HTMLElement) => {
    setPeriod(p);
    const box = el.closest<HTMLElement>('.b2b-period');
    if (box) box.dataset.period = p;
  };
  return (
    <div className="crm-tabs b2b-toggle" role="tablist" aria-label={t('Billing period')}>
      <button type="button" role="tab" aria-selected={period === 'quarter'} className={`crm-tab ${period === 'quarter' ? 'is-on' : ''}`}
        onClick={(e) => pick('quarter', e.currentTarget)}>{t('3 months')}</button>
      <button type="button" role="tab" aria-selected={period === 'year'} className={`crm-tab ${period === 'year' ? 'is-on' : ''}`}
        onClick={(e) => pick('year', e.currentTarget)}>
        {t('1 year')}{saving > 0 && <span className="crm-tab__n">−{saving}%</span>}
      </button>
    </div>
  );
}
