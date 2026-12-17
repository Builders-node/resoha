'use client';
import { useState } from 'react';
import Select from './Select';
import { useT } from './LangProvider';
import { COUNTRIES, DEFAULT_CODE, joinPhone, splitPhone } from '@/lib/phone';

/**
 * Поле телефону з кодом країни (DESIGN.md §6, «поле с единицей»): зліва всередині рамки — свій `Select`
 * з кодом («+504 ⌄», за замовчуванням Гондурас), справа — номер лише цифрами. Людині не треба думати,
 * як писати код: обирає країну, вводить номер. Значення — «+504 8984 5731».
 *
 * Як `<input>`: `value` + `onChange(value)` або `name` + `defaultValue` для звичайної форми
 * (повний номер іде прихованим полем, `required` працює на полі номера).
 */
/** Значення поля; поки в номері «+» без впізнаного коду — порожньо (номер ще не дописано). */
const valueOf = (code: string, num: string) => (num.trim().startsWith('+') ? '' : joinPhone(code, num));

export default function PhoneInput({
  value, defaultValue, onChange, name, required, placeholder, id, autoFocus, autoComplete = 'tel', disabled, small,
  'aria-label': ariaLabel,
}: {
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  name?: string;
  required?: boolean;
  placeholder?: string;
  id?: string;
  autoFocus?: boolean;
  autoComplete?: string;
  disabled?: boolean;
  /** маленьке поле `.input--sm` */
  small?: boolean;
  'aria-label'?: string;
}) {
  const t = useT();
  const start = splitPhone(value ?? defaultValue ?? '');
  const [code, setCode] = useState(start.code || DEFAULT_CODE);
  const [num, setNum] = useState(start.number);

  // керований режим: батько змінив значення ззовні (скинув форму, підставив інший номер) — підхоплюємо під час рендеру
  const [seen, setSeen] = useState(value);
  if (value !== undefined && value !== seen) {
    setSeen(value);
    if (value !== valueOf(code, num)) {
      const s = splitPhone(value);
      setCode(s.code || DEFAULT_CODE);
      setNum(s.number);
    }
  }

  function update(nextCode: string, nextNum: string) {
    // вставили «+1 305 …» або «00 44 …» у поле номера — забираємо код звідти
    if (/^\s*(\+|00)/.test(nextNum)) {
      const s = splitPhone(nextNum);
      if (s.code) { nextCode = s.code; nextNum = s.number; }
    }
    // «+» на початку лишаємо, поки код ще не впізнано (людина друкує «+3…» → «+34»)
    const plus = /^\s*\+/.test(nextNum);
    nextNum = (plus ? '+' : '') + nextNum.replace(/[^\d\s-]/g, '');
    setCode(nextCode);
    setNum(nextNum);
    onChange?.(valueOf(nextCode, nextNum));
  }

  const full = valueOf(code, num);
  const known = COUNTRIES.some((c) => c.code === code);

  return (
    <div className={`phone-in input ${small ? 'input--sm' : ''} ${disabled ? 'is-off' : ''}`}>
      <Select className="phone-in__code" value={code} onChange={(e) => update(e.target.value, num)} disabled={disabled}
        aria-label={t('Country code')} title={t('Country code')} search renderValue={(v) => `+${v}`}>
        {!known && code && <option value={code}>{`+${code}`}</option>}
        {COUNTRIES.map((c) => <option key={c.iso} value={c.code}>{`${t(c.name)} +${c.code}`}</option>)}
      </Select>
      <input className="phone-in__num" id={id} type="tel" inputMode="tel" autoComplete={autoComplete === 'tel' ? 'tel-national' : autoComplete}
        value={num} onChange={(e) => update(code, e.target.value)} placeholder={placeholder ?? (code === '504' ? '9999 0000' : '')}
        required={required} autoFocus={autoFocus} disabled={disabled} maxLength={20} aria-label={ariaLabel} />
      {name && <input type="hidden" name={name} value={full} />}
    </div>
  );
}
