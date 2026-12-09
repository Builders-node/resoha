'use client';
import { useEffect, useState } from 'react';
import Icon from './Icon';
import { useT } from './LangProvider';
import { normalizePromo, PROMO_CODE_RE } from '@/lib/billingShared';

/**
 * Посилання-запрошення `/for-agents?promo=CODE`: запамʼятовуємо код у браузері,
 * а вкладка Plan у кабінеті підставить його сама після реєстрації.
 */
export default function PromoCapture() {
  const t = useT();
  const [code, setCode] = useState('');
  useEffect(() => {
    const c = normalizePromo(new URLSearchParams(window.location.search).get('promo'));
    if (!PROMO_CODE_RE.test(c)) return;
    try { localStorage.setItem('hg_promo', c); } catch { /* приватний режим */ }
    setCode(c);
  }, []);
  if (!code) return null;
  return (
    <div className="promo-note">
      <Icon name="check" size={20} />
      <span>{t('Your promo code {code} is saved. Create an agency account and it is applied on the Plan tab — no card needed.', { code })}</span>
    </div>
  );
}
