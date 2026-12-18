'use client';
import { useState, useSyncExternalStore } from 'react';
import Icon from './Icon';
import CardShare from './CardShare';
import { toast } from './Toaster';
import { useT } from './LangProvider';

type Lang = 'en' | 'es';
type Tone = 'orange' | 'ink';

/**
 * «Your digital business card» у профілі агента: QR, що веде на електронну візитку /c/<id>,
 * і все, щоб нею користуватись: посилання, PNG і SVG коду, друкована візитка PDF для друкарні, «Поділитися».
 * Мова визначає адресу (/c/… чи /es/c/…) і підписи на візитці; колір — «очі» коду й знак у центрі.
 */
export default function AgentCardPanel({ agentId, name, hasPhone }: { agentId: string; name: string; hasPhone: boolean }) {
  const t = useT();
  const [lang, setLang] = useState<Lang>('es');
  const [tone, setTone] = useState<Tone>('orange');
  // на сервері адреси сайту немає: порожньо і при гідрації, далі — справжня
  const origin = useSyncExternalStore(() => () => {}, () => window.location.origin, () => '');
  const path = `${lang === 'es' ? '/es' : ''}/c/${agentId}`;
  const url = `${origin}${path}`;
  const q = `lang=${lang}&tone=${tone}`;
  const qr = `/api/agents/${agentId}/qr?${q}`;

  async function copy() {
    try { await navigator.clipboard.writeText(url); toast(t('Link copied')); } catch { /* поле нижче можна виділити вручну */ }
  }

  const tabs = <V extends string>(items: { v: V; label: string }[], value: V, set: (v: V) => void, label: string) => (
    <div className="crm-tabs" role="tablist" aria-label={label}>
      {items.map((i) => (
        <button key={i.v} type="button" role="tab" aria-selected={value === i.v}
          className={`crm-tab ${value === i.v ? 'is-on' : ''}`} onClick={() => set(i.v)}>{i.label}</button>
      ))}
    </div>
  );

  return (
    <section className="panel vcp" id="business-card">
      <div className="vcp__head">
        <h3>{t('Your digital business card')}</h3>
        <p className="small muted">
          {t('One QR code for everything: buyers scan it, save your contact in one tap and message you on WhatsApp. Put it on your printed card, listing signs, email signature and Instagram bio.')}
        </p>
      </div>

      <div className="vcp__body">
        <div className="vcp__qr">
          <img src={qr} alt={t('QR code for {name}’s card', { name })} width={200} height={200} />
          <a className="vcp__url" href={path} target="_blank" rel="noopener">{url.replace(/^https?:\/\//, '') || path}</a>
        </div>

        <div className="vcp__side">
          <div className="vcp__row">
            <span className="vcp__label">{t('Language')}</span>
            {tabs<Lang>([{ v: 'es', label: 'Español' }, { v: 'en', label: 'English' }], lang, setLang, t('Language'))}
          </div>
          <div className="vcp__row">
            <span className="vcp__label">{t('Code colour')}</span>
            {tabs<Tone>([{ v: 'orange', label: t('Orange') }, { v: 'ink', label: t('Black') }], tone, setTone, t('Code colour'))}
          </div>

          <div className="vcp__link">
            <input className="input" readOnly value={url} onFocus={(e) => e.currentTarget.select()} aria-label={t('Card link')} />
            <button type="button" className="btn btn--ghost btn--icon" onClick={copy} aria-label={t('Copy link')} title={t('Copy link')}>
              <Icon name="copy" size={18} />
            </button>
          </div>

          <div className="vcp__acts">
            <a className="btn btn--primary" href={`/api/agents/${agentId}/qr?${q}&format=png&download=1`}>
              <Icon name="download" size={18} /> {t('Download QR')}
            </a>
            <a className="btn btn--ghost" href={`/api/agents/${agentId}/qr?${q}&download=1`}>SVG</a>
            <a className="btn btn--ghost" href={`/api/agents/${agentId}/card-pdf?${q}`}>
              <Icon name="card" size={18} /> {t('Printable card (PDF)')}
            </a>
          </div>
          <div className="vcp__acts">
            <a className="link-under" href={path} target="_blank" rel="noopener">{t('Open my card')}</a>
            <CardShare url={url} title={name} className="btn--sm" />
          </div>
          {!hasPhone && (
            <p className="vcp__warn small">
              <Icon name="info" size={16} /> {t('Add your phone or WhatsApp above — without them the card has nothing to call or save.')}
            </p>
          )}
          <p className="small muted">{t('The PDF is 85 × 55 mm with 3 mm bleed — ready for any print shop.')}</p>
        </div>
      </div>
    </section>
  );
}
