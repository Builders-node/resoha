'use client';
import { useState } from 'react';
import Icon from './Icon';
import { useT } from './LangProvider';
import type { DeveloperSocials, SocialKey } from '@/lib/types';
import { formatPhone, telLink } from '@/lib/phone';

const SOCIAL_NAMES: Record<SocialKey, string> = {
  facebook: 'Facebook', instagram: 'Instagram', tiktok: 'TikTok', youtube: 'YouTube', linkedin: 'LinkedIn', telegram: 'Telegram',
};
const SOCIAL_CAPTIONS: Record<SocialKey, string> = {
  facebook: 'Official page', instagram: 'Official profile', tiktok: 'Official profile', youtube: 'Official channel', linkedin: 'Company page', telegram: 'Official channel',
};

/** «+504 9999 …» — середину номера ховаємо до натискання «Show», як у LUN */
const masked = (p: string) => {
  const digits = p.trim();
  return digits.length > 8 ? `${digits.slice(0, Math.min(9, digits.length - 4))} …` : digits;
};

/**
 * Плитки контактів забудовника: сайт, телефон із «Show», офіційні сторінки в соцмережах.
 * На сірій сторінці — сірі плитки `--panel`, у VIP-шапці поверх фото — напівпрозорі (`.devp-tiles--hero`).
 */
export default function DeveloperContactTiles({ website, phone, email, socials, hero = false }: {
  website: string; phone: string; email: string; socials: DeveloperSocials; hero?: boolean;
}) {
  const t = useT();
  const [shown, setShown] = useState(false);
  const site = website.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');
  const socialList = (Object.entries(socials) as [SocialKey, string][]).filter(([, url]) => url);
  if (!site && !phone && !email && !socialList.length) return null;

  return (
    <ul className={`devp-tiles${hero ? ' devp-tiles--hero' : ''}`}>
      {site && (
        <li><a className="devp-tile" href={website} target="_blank" rel="noopener noreferrer nofollow">
          <span><span className="devp-tile__l">{t('Official website')}</span><b>{site}</b></span>
          <span className="devp-tile__ico"><Icon name="globe" size={18} /></span>
        </a></li>
      )}
      {phone && (
        <li>{shown ? (
          <a className="devp-tile" href={telLink(phone)}>
            <span><span className="devp-tile__l">{t('Phone number')}</span><b>{formatPhone(phone)}</b></span>
            <span className="devp-tile__ico"><Icon name="phone" size={18} /></span>
          </a>
        ) : (
          <button type="button" className="devp-tile" onClick={() => setShown(true)} aria-label={t('Show phone number')}>
            <span><span className="devp-tile__l">{t('Phone number')}</span><b>{masked(phone)} <u>{t('Show')}</u></b></span>
            <span className="devp-tile__ico"><Icon name="phone" size={18} /></span>
          </button>
        )}</li>
      )}
      {email && (
        <li><a className="devp-tile" href={`mailto:${email}`}>
          <span><span className="devp-tile__l">{t('Email')}</span><b>{email}</b></span>
          <span className="devp-tile__ico"><Icon name="inbox" size={18} /></span>
        </a></li>
      )}
      {socialList.map(([k, url]) => (
        <li key={k}><a className="devp-tile" href={url} target="_blank" rel="noopener noreferrer nofollow">
          <span><span className="devp-tile__l">{t(SOCIAL_CAPTIONS[k])}</span><b>{SOCIAL_NAMES[k]}</b></span>
          <span className={`devp-tile__ico devp-tile__ico--${k}`}><Icon name={k} size={18} /></span>
        </a></li>
      ))}
    </ul>
  );
}
