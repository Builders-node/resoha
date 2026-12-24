import { Suspense } from 'react';
import type { Metadata, Viewport } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';
import AdPixels from '@/components/AdPixels';
import ConfirmHost from '@/components/Confirm';
import ModalMotion from '@/components/ModalMotion';
import NavProgress from '@/components/NavProgress';
import Toaster from '@/components/Toaster';
import Motion from '@/components/Motion';
import AuthModal from '@/components/AuthModal';
import Onboarding from '@/components/Onboarding';
import JsonLd from '@/components/JsonLd';
import GoogleAnalytics from '@/components/GoogleAnalytics';
import Clarity from '@/components/Clarity';
import GaSignup from '@/components/GaSignup';
import LangHint from '@/components/LangHint';
import ServiceWorker from '@/components/ServiceWorker';
import AppBar from '@/components/AppBar';
import { graph, organizationLd, websiteLd } from '@/lib/seo';
import { SITE_NAME, SITE_URL } from '@/lib/site';
import LangProvider from '@/components/LangProvider';
import { getLang } from '@/lib/i18n/server';
import CurrencyProvider from '@/components/CurrencyProvider';
import { getCurrencyRate } from '@/lib/currencyServer';
import { makeT } from '@/lib/i18n';
import { OG_LOCALE } from '@/lib/seoMeta';
import { ADSENSE_CLIENT } from '@/lib/ads';

const BING_VERIFICATION = process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION?.trim();

// next/font сам хостить шрифт: раніше сторінка чекала на окремий CSS із fonts.googleapis.com
const inter = Inter({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800', '900'],
  display: 'swap',
  variable: '--font-inter',
});

// viewport-fit=cover — щоб env(safe-area-inset-*) працював: нижня панель і липкі футери модалок
// на iPhone відступають від смуги «додому». Біла смуга статусу — як фон сайту.
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#ffffff',
};

export async function generateMetadata(): Promise<Metadata> {
  const lang = await getLang();
  const t = makeT(lang);
  return {
    metadataBase: new URL(SITE_URL),
    title: `${t('Honduras Real Estate: Homes, Condos & Land in Roatán, Tegucigalpa & San Pedro Sula')} | Hogarli`,
    description: t('Homes, condos, rentals and land for sale across Honduras: Roatán and the Bay Islands, Tegucigalpa and San Pedro Sula. Listings from local agencies, a land passport on every lot and direct WhatsApp contact with agents.'),
    openGraph: { siteName: SITE_NAME, type: 'website', locale: OG_LOCALE[lang] },
    twitter: { card: 'summary_large_image' },
    // iOS: «На екран Додому» відкриває сайт окремим вікном зі світлою смугою статусу
    appleWebApp: { capable: true, title: SITE_NAME, statusBarStyle: 'default' },
    // тег підтвердження сайту для AdSense; сама реклама — лише в блозі й гайдах (lib/ads.ts)
    ...(ADSENSE_CLIENT ? { other: { 'google-adsense-account': ADSENSE_CLIENT } } : {}),
    // код із Bing Webmaster Tools (спосіб «HTML Meta Tag»): без змінної тег не виводимо
    ...(BING_VERIFICATION && { verification: { other: { 'msvalidate.01': BING_VERIFICATION } } }),
  };
}

const PWA_FLAG = "try{if(matchMedia('(display-mode: standalone)').matches||navigator.standalone)document.documentElement.dataset.pwa=''}catch(e){}";

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const lang = await getLang();
  const money = await getCurrencyRate();
  return (
    // suppressHydrationWarning — лише атрибути самого <html>: скрипт PWA_FLAG ставить data-pwa до гідрації
    <html lang={lang} className={inter.variable} data-scroll-behavior="smooth" suppressHydrationWarning>
      <body>
        {/* Відкрито з головного екрана (PWA)? Позначаємо до першого кадру — тоді верхня панель AppBar
            і відступи липких шапок під неї з'являються без стрибка. На звичайному сайті панелі немає. */}
        <script dangerouslySetInnerHTML={{ __html: PWA_FLAG }} />
        <LangProvider lang={lang}>
        <CurrencyProvider cur={money.cur} rate={money.rate}>
        {/* хто ми — на кожній сторінці, щоб пошуковики й AI-асистенти звʼязували всі сторінки з одним брендом */}
        <JsonLd data={graph(organizationLd(), websiteLd())} />
        {/* полоска загрузки следующей страницы; useSearchParams внутри — своя межа Suspense */}
        <Suspense fallback={null}><NavProgress /></Suspense>
        <AppBar />
        {children}
        <Toaster />
        <ConfirmHost />
        <ModalMotion />
        <LangHint />
        <Motion />
        {/* useSearchParams усередині — тому власна межа Suspense */}
        <Suspense fallback={null}><AuthModal /></Suspense>
        {/* перші кроки нового акаунта — «1 of 2» після реєстрації */}
        <Suspense fallback={null}><Onboarding /></Suspense>
        </CurrencyProvider>
        </LangProvider>
        <GoogleAnalytics />
        <GaSignup />
        <Clarity />
        <AdPixels />
        <ServiceWorker />
      </body>
    </html>
  );
}
