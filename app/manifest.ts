import type { MetadataRoute } from 'next';
import { SITE_NAME } from '@/lib/site';

/**
 * PWA: «На головний екран» на Android та iOS. Відкривається окремим вікном (standalone),
 * білий фон і біла смуга статусу — як сам сайт (DESIGN.md §0.1: фон білий).
 * Іконки — помаранчева плитка на весь квадрат, знак у центрі займає менше 50%,
 * тож вони ж годяться як maskable (безпечна зона — коло 80%).
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: `${SITE_NAME} — Honduras real estate`,
    short_name: SITE_NAME,
    description: 'Homes, condos, rentals and land for sale across Honduras.',
    lang: 'en',
    dir: 'ltr',
    start_url: '/?source=pwa',
    scope: '/',
    display: 'standalone',
    background_color: '#ffffff',
    theme_color: '#ffffff',
    categories: ['lifestyle', 'business'],
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    // довге натискання на іконку застосунку (Android): швидкі переходи
    shortcuts: [
      { name: 'Listings', url: '/listings?source=pwa', icons: [{ src: '/icon-192.png', sizes: '192x192' }] },
      { name: 'New developments', url: '/developments?source=pwa', icons: [{ src: '/icon-192.png', sizes: '192x192' }] },
      { name: 'Saved', url: '/saved?source=pwa', icons: [{ src: '/icon-192.png', sizes: '192x192' }] },
    ],
  };
}
