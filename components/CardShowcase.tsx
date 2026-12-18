import Link from 'next/link';
import Icon from './Icon';
import { qrSvg } from '@/lib/qr';
import { SITE_URL } from '@/lib/site';
import { LOGO_PATHS, LOGO_TONES, LOGO_VIEWBOX } from '@/lib/logo';
import type { T } from '@/lib/i18n';

const POINTS = [
  { icon: 'userPlus', title: 'Saved in one tap', text: 'Buyers scan the code and your name, photo, phone and WhatsApp land in their contacts — no typing, no lost paper.' },
  { icon: 'chat', title: 'WhatsApp, call or Telegram', text: 'Big buttons for every way you work, plus your rating, years of experience and latest listings.' },
  { icon: 'qr', title: 'One QR for everything', text: 'On your printed card, listing signs, flyers, email signature and Instagram bio. Download it as PNG or SVG.' },
  { icon: 'card', title: 'Print-ready card included', text: 'A business card PDF with your QR, sized 85 × 55 mm with bleed — take it to any print shop.' },
];

/**
 * Секція «Digital business card» на лендингах для бізнесу (/for-agents, /for-developers):
 * текст і чотири переваги зліва, справа — сцена на сірій плашці: телефон із візиткою, «плаваючий» QR і друкована візитка.
 * Візитка на сцені — ілюстрація з «Your name», а QR справжній: веде на цю ж секцію.
 */
export default function CardShowcase({ t, lp, variant = 'agents' }: { t: T; lp: (href: string) => string; variant?: 'agents' | 'business' }) {
  const qr = qrSvg(`${SITE_URL}${lp('/for-agents')}#business-card`, { px: 160 });
  const mark = (h: number, tone: keyof typeof LOGO_TONES = 'orange') => (
    <svg width={h * 0.87} height={h} viewBox={LOGO_VIEWBOX} aria-hidden="true">
      {LOGO_PATHS.map((d, i) => <path key={i} d={d} fill={LOGO_TONES[tone][i]} />)}
    </svg>
  );
  return (
    <section className="section cshow" id="business-card">
      <div className="cshow__text">
        <span className="hero__eyebrow">{t('New · free on every plan')}</span>
        <h2>
          {variant === 'agents'
            ? <><span className="lp-hl">{t('Your digital business card,')}</span> {t('with a QR buyers actually scan')}</>
            : <><span className="lp-hl">{t('A digital business card')}</span> {t('for every agent and sales manager')}</>}
        </h2>
        <p className="cshow__lead">
          {t('Every agent on Hogarli gets a card page with a branded QR code. Hand it out at a showing, put it on a sign — the buyer saves your contact and writes to you in seconds.')}
        </p>
        <ul className="cshow__points">
          {POINTS.map((p) => (
            <li key={p.title}>
              <span className="cshow__ico"><Icon name={p.icon} size={20} /></span>
              <div><b>{t(p.title)}</b><span>{t(p.text)}</span></div>
            </li>
          ))}
        </ul>
        <div className="cshow__cta">
          <Link className="btn btn--primary btn--lg" href="/signup?as=agent">
            <span className="lp-ar"><Icon name="arrowRight" size={16} /></span>{t('Get your free card')}
          </Link>
          <Link className="btn btn--ghost btn--lg" href="/profile#business-card">{t('I already have an account')}</Link>
        </div>
      </div>

      <div className="cshow__stage" aria-hidden="true">
        <div className="cshow__phone">
          <div className="cshow__cover">{mark(14)}<span>Hogarli</span></div>
          <div className="cshow__ava">YN</div>
          <b className="cshow__name">{t('Your name')}</b>
          <span className="cshow__role">{t('Real estate agent')} · {t('Your agency')}</span>
          <span className="cshow__save"><Icon name="userPlus" size={16} />{t('Save contact')}</span>
          <div className="cshow__acts">
            <span><Icon name="phone" size={18} />{t('Call')}</span>
            <span className="is-wa"><Icon name="chat" size={18} />WhatsApp</span>
            <span><Icon name="telegram" size={18} />Telegram</span>
          </div>
          <div className="cshow__facts">
            <span><b>24</b>{t('Listings')}</span>
            <span><b>4.9</b>{t('Rating')}</span>
            <span><b>8</b>{t('Years')}</span>
          </div>
          <div className="cshow__thumbs"><i /><i /></div>
        </div>

        <div className="cshow__qr">
          <span dangerouslySetInnerHTML={{ __html: qr }} />
          <small>{t('Scan me')}</small>
        </div>

        <div className="cshow__print">
          <div>
            <span className="cshow__print-brand">{mark(9)} Hogarli</span>
            <b>{t('Your name')}</b>
            <span>{t('Real estate agent')}</span>
            <i />
            <span className="cshow__print-line">+504 9000 0000</span>
          </div>
          <span className="cshow__print-qr" dangerouslySetInnerHTML={{ __html: qr }} />
        </div>
      </div>
    </section>
  );
}
