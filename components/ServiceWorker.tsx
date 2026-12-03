'use client';

import { useEffect } from 'react';

/**
 * Реєструє public/sw.js — він лише показує сторінку «Немає зʼєднання» замість помилки браузера,
 * коли застосунок з головного екрана відкрили без мережі. Нічого з даних не кешує.
 * Тільки на проді: у dev сервіс-воркер заважав би гарячому перезавантаженню.
 */
export default function ServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return;
    const register = () => {
      navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' }).catch(() => {});
    };
    // після завантаження сторінки — щоб не забирати мережу в першого екрана
    if (document.readyState === 'complete') register();
    else window.addEventListener('load', register, { once: true });
  }, []);
  return null;
}
