import Script from 'next/script';
import { analyticsHostCheck } from '@/lib/analyticsHost';

/**
 * Рекламні пікселі для кампаній (план «Маркетинг Hogarli», 24.12.2026): Meta Pixel і тег Google Ads.
 * Кожен вмикається лише своєю змінною (NEXT_PUBLIC_META_PIXEL_ID, NEXT_PUBLIC_GOOGLE_ADS_ID = «AW-…»)
 * і, як GA, вантажиться тільки на hogarli.com. Конверсії шле gaEvent з lib/gtag.ts — окремих викликів у компонентах немає.
 */
const META = process.env.NEXT_PUBLIC_META_PIXEL_ID;
const ADS = process.env.NEXT_PUBLIC_GOOGLE_ADS_ID;

export default function AdPixels() {
  if (!META && !ADS) return null;
  return (
    <>
      {META && (
        <Script id="meta-pixel" strategy="afterInteractive">
          {`if(${analyticsHostCheck}){!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init',${JSON.stringify(META)});fbq('track','PageView');}`}
        </Script>
      )}
      {ADS && (
        <Script id="google-ads" strategy="afterInteractive">
          {`if(${analyticsHostCheck}){var s=document.createElement('script');s.async=1;s.src='https://www.googletagmanager.com/gtag/js?id='+${JSON.stringify(ADS)};document.head.appendChild(s);window.dataLayer=window.dataLayer||[];window.gtag=window.gtag||function(){dataLayer.push(arguments);};gtag('js',new Date());gtag('config',${JSON.stringify(ADS)});}`}
        </Script>
      )}
    </>
  );
}
