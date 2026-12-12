'use client';
import { useEffect, useRef, useState } from 'react';
import Icon from './Icon';
import { useLang, useT } from './LangProvider';

/**
 * «Отримувати індекс листом» для журналістів (міграція 0107): email, ім'я та видання.
 * Лист іде 1-го числа, коли випуск за минулий місяць замерзає. Відписка — одним кліком у листі.
 */
export default function PressSubscribe() {
  const t = useT();
  const lang = useLang();
  const [state, setState] = useState<'idle' | 'busy' | 'done'>('idle');
  const [error, setError] = useState('');
  const shownAt = useRef(0);
  useEffect(() => { shownAt.current = Date.now(); }, []);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setState('busy');
    setError('');
    const res = await fetch('/api/press/subscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: fd.get('email'), name: fd.get('name'), outlet: fd.get('outlet'), lang,
        website: fd.get('website'), ts: shownAt.current,
      }),
    });
    if (res.ok) return setState('done');
    const d = await res.json().catch(() => ({}));
    setError(d.error ? t(d.error) : t('Something went wrong'));
    setState('idle');
  }

  if (state === 'done') {
    return (
      <p className="small note-ok press-sub__ok">
        <Icon name="check" size={16} className="ico ico--ok" />
        {t('You’re on the list. The next edition arrives on the 1st of the month.')}
      </p>
    );
  }
  return (
    <form className="press-sub" onSubmit={submit}>
      <div className="press-sub__head">
        <b>{t('Get the index by email')}</b>
        <span className="small muted">{t('One email on the 1st of each month with the key findings and the data. For journalists and analysts.')}</span>
      </div>
      <div className="press-sub__fields">
        <input className="input" name="email" type="email" required maxLength={200} autoComplete="email" placeholder={t('Work email')} aria-label={t('Work email')} />
        <input className="input" name="name" maxLength={120} autoComplete="name" placeholder={t('Your name')} aria-label={t('Your name')} />
        <input className="input" name="outlet" maxLength={120} autoComplete="organization" placeholder={t('Media outlet')} aria-label={t('Media outlet')} />
        <input className="hp" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" />
        <button className="btn btn--primary" disabled={state === 'busy'}>{state === 'busy' ? t('Sending…') : t('Subscribe')}</button>
      </div>
      {error && <p className="small err-text" role="alert">{error}</p>}
    </form>
  );
}
