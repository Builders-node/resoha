'use client';
import { useEffect, useRef, useState } from 'react';
import Icon from './Icon';
import { useLang, useT } from './LangProvider';
import { gaEvent } from '@/lib/gtag';

/**
 * Лід-магніт «Roatán Buyer’s Guide 2027» (міграція 0129): одне поле email і чорна кнопка на сірій плашці.
 * Гайд у PDF приходить листом і одразу відкривається посиланням; далі — ланцюжок листів A (відписка в кожному).
 * Ставимо лише на сторінки про Роатан: гайди, райони, оголошення. area — район сторінки, щоб лист про нові оголошення був про нього.
 */
export default function LeadMagnetForm({ area = '', place }: { area?: string; place: 'guide' | 'area' | 'listing' }) {
  const t = useT();
  const lang = useLang();
  const [state, setState] = useState<'idle' | 'busy' | 'done'>('idle');
  const [pdf, setPdf] = useState('');
  const [error, setError] = useState('');
  const shownAt = useRef(0);
  useEffect(() => { shownAt.current = Date.now(); }, []);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setState('busy');
    setError('');
    const sp = new URLSearchParams(window.location.search);
    const utm = Object.fromEntries(['source', 'medium', 'campaign', 'content'].map((k) => [k, sp.get(`utm_${k}`) ?? '']).filter(([, v]) => v));
    const res = await fetch('/api/lead-magnets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: fd.get('email'), magnet: 'roatan-buyers-guide', lang, area, page: window.location.pathname, utm,
        website: fd.get('website'), ts: shownAt.current,
      }),
    });
    const d = await res.json().catch(() => ({}));
    if (res.ok) {
      setPdf(typeof d.pdf === 'string' ? d.pdf : '');
      gaEvent('lead_magnet', { method: 'roatan-buyers-guide', place });
      return setState('done');
    }
    setError(d.error ? t(d.error) : t('Something went wrong'));
    setState('idle');
  }

  return (
    <section className="lmag" aria-labelledby={`lmag-${place}`}>
      <span className="lmag__ico"><Icon name="book" size={22} /></span>
      <div className="lmag__body">
        <h2 className="lmag__t" id={`lmag-${place}`}>{t('Free: Roatán Buyer’s Guide 2027')}</h2>
        <p className="lmag__d">{t('Who can buy, the steps, costs on top of the price, how to check a land title and today’s prices by area. A PDF in your inbox.')}</p>
        {state === 'done' ? (
          <div className="lmag__ok" role="status">
            <p className="small note-ok"><Icon name="check" size={16} className="ico ico--ok" /> {t('Sent. Check your inbox — or open it right now.')}</p>
            {pdf && <a className="btn btn--primary" href={pdf} target="_blank" rel="noopener"><Icon name="download" size={18} /> {t('Open the guide (PDF)')}</a>}
          </div>
        ) : (
          <form className="lmag__form" onSubmit={submit}>
            <input className="input" name="email" type="email" required maxLength={200} autoComplete="email" inputMode="email"
              placeholder={t('Your email')} aria-label={t('Your email')} />
            <input className="hp" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" />
            <button className="btn btn--primary" disabled={state === 'busy'}>{state === 'busy' ? t('Sending…') : t('Get the guide')}</button>
          </form>
        )}
        {error && <p className="small err-text" role="alert">{error}</p>}
        {state !== 'done' && <p className="lmag__fine">{t('We’ll also send 5 short emails about buying in Roatán over 3 weeks. Unsubscribe in one click.')}</p>}
      </div>
    </section>
  );
}
