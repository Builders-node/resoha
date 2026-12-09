import Script from 'next/script';
import { analyticsHostCheck } from '@/lib/analyticsHost';

// Google Analytics 4. На продакшені Vercel — потік сайту G-MPK4B66TKZ; NEXT_PUBLIC_GA_ID перекриває його.
// Друга перевірка — у браузері: gtag.js вантажимо лише на hogarli.com (lib/analyticsHost.ts), тож прев'ю-деплої,
// адреси *.vercel.app і localhost статистику не засмічують, навіть якщо змінна оточення потрапила в прев'ю.
// Переходи між сторінками GA рахує сам (Enhanced measurement → «Page changes based on browser history events»).
const GA_ID = process.env.NEXT_PUBLIC_GA_ID || (process.env.VERCEL_ENV === 'production' ? 'G-MPK4B66TKZ' : undefined);

export default function GoogleAnalytics() {
  if (!GA_ID) return null;
  const id = JSON.stringify(GA_ID);
  return (
    <Script id="ga-init" strategy="afterInteractive">
      {`if(${analyticsHostCheck}){var s=document.createElement('script');s.async=1;s.src='https://www.googletagmanager.com/gtag/js?id='+${id};document.head.appendChild(s);window.dataLayer=window.dataLayer||[];window.gtag=function(){dataLayer.push(arguments);};gtag('js',new Date());gtag('config',${id});}`}
    </Script>
  );
}
