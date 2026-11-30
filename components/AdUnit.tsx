'use client';

import { useEffect, useRef } from 'react';
import Script from 'next/script';

declare global {
  interface Window { adsbygoogle?: unknown[] }
}

/**
 * Один адаптивний блок AdSense. Скрипт з однаковим id next/script вантажить один раз,
 * скільки б блоків не стояло на сторінці. Підпис і рамку CSS показує лише для заповненого
 * блоку (data-ad-status="filled"), тож без реклами в статті не лишається порожнього місця.
 */
export default function AdUnit({ client, slot, label }: { client: string; slot: string; label: string }) {
  const ref = useRef<HTMLModElement>(null);

  useEffect(() => {
    // у dev React запускає ефект двічі, а повторний push на заповнений <ins> AdSense вважає помилкою
    if (!ref.current || ref.current.dataset.adsbygoogleStatus) return;
    try {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
    } catch {
      // блокувальник реклами або ще не завантажений скрипт — стаття працює й без блоку
    }
  }, []);

  return (
    <aside className="ad-slot" aria-label={label}>
      <span className="ad-slot__label">{label}</span>
      <ins
        ref={ref}
        className="adsbygoogle"
        style={{ display: 'block' }}
        data-ad-client={client}
        data-ad-slot={slot}
        data-ad-format="auto"
        data-full-width-responsive="true"
      />
      <Script
        id="adsbygoogle-js"
        src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${client}`}
        strategy="afterInteractive"
        crossOrigin="anonymous"
      />
    </aside>
  );
}
