'use client';
import { useId, useState } from 'react';
import PurchaseCalculator from './PurchaseCalculator';
import { useT } from './LangProvider';
import { useMoney } from './CurrencyProvider';

/**
 * Отдельная страница калькулятора (/tools/…): цену, HOA и место вписывает человек,
 * дальше — тот же PurchaseCalculator, что на странице объявления.
 * mode="mortgage" — только финансирование, "closing" — расходы и финансирование (без взноса не посчитать «наличные на сделке»).
 */
export default function PurchaseCalcTool({ mode }: { mode: 'mortgage' | 'closing' }) {
  const t = useT();
  const money = useMoney();
  const id = useId();
  const [price, setPrice] = useState(250000);
  const [hoa, setHoa] = useState(0);
  const [where, setWhere] = useState<'roatan' | 'mainland'>('roatan');
  const n = (s: string) => {
    const x = Number(s.replace(',', '.'));
    return Number.isFinite(x) && x > 0 ? x : 0;
  };
  const place = (w: 'roatan' | 'mainland', label: string) => (
    <button type="button" role="tab" className={`crm-tab ${where === w ? 'is-on' : ''}`} aria-selected={where === w} onClick={() => setWhere(w)}>
      {t(label)}
    </button>
  );

  return (
    <div className="calc-tool">
      <div className="calc-tool__head">
        <div className="crm-tabs" role="tablist" aria-label={t('Where is the property?')}>
          {place('roatan', 'Roatán and Bay Islands')}
          {place('mainland', 'Mainland Honduras')}
        </div>
        <div className="calc-tool__fields">
          <div className="field">
            <label htmlFor={`${id}-price`}>{t('Purchase price')}</label>
            <span className="calc__inline">
              <span className="muted small">{money.symbol.trim()}</span>
              <input id={`${id}-price`} className="input" type="number" inputMode="decimal" min={0} step={5000}
                value={Math.round(money.fromUsd(price))} onChange={(e) => setPrice(money.toUsd(n(e.target.value)))} />
            </span>
          </div>
          {mode === 'mortgage' && (
            <div className="field">
              <label htmlFor={`${id}-hoa`}>{t('HOA a month')}</label>
              <span className="calc__inline">
                <span className="muted small">{money.symbol.trim()}</span>
                <input id={`${id}-hoa`} className="input" type="number" inputMode="decimal" min={0} step={10}
                  value={Math.round(money.fromUsd(hoa))} onChange={(e) => setHoa(money.toUsd(n(e.target.value)))} />
              </span>
            </div>
          )}
        </div>
      </div>
      {price > 0 && (
        <PurchaseCalculator price={price} hoa={mode === 'mortgage' ? hoa : 0} ownerFinancing={where === 'roatan'}
          showCosts={mode === 'closing'} showFinancing island={where === 'roatan' ? 'Roatán' : 'San Pedro Sula'} />
      )}
    </div>
  );
}
