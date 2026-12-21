import { cache } from 'react';
import type { Metadata } from 'next';
import { localized, metaDescription } from './seoMeta';
import { developmentCity, developmentSnippet } from './snippet';
import { notFound } from 'next/navigation';
import { getAgent, getDevelopment, listBuildings, listDocuments, listNews, listProgress, queryListings } from './db';
import { currentUser } from './session';
import { fromPrice } from './units';
import type { Listing } from './types';
import { SITE_NAME } from './site';
import { getLang, getLp, getT } from './i18n/server';
import { guideOf } from './content/residentGuides';

/**
 * Усе, що потрібно кожній сторінці ЖК (огляд і вкладки): сам ЖК, автор, квартири, доми,
 * документи, хід будівництва, новини — і які вкладки показувати. cache — один запит на рендер.
 */
export const loadDevelopment = cache(getDevelopment);

export const developmentContext = cache(async (slug: string) => {
  const dev = await loadDevelopment(slug);
  if (!dev) notFound();
  const [agent, me, units, buildings, docs, progress, news] = await Promise.all([
    getAgent(dev.agentId),
    currentUser(),
    queryListings({ developmentId: dev.id, sort: 'price_asc' }),
    listBuildings(dev.id),
    listDocuments(dev.id),
    listProgress(dev.id),
    listNews(dev.id),
  ]);
  // Автор може бути прихованим (заблокований акаунт) — тоді й ЖК не показуємо
  if (!agent) notFound();

  // на /es/... і вкладки, і внутрішні посилання ЖК лишаються в іспанській версії
  const base = (await getLp())(`/developments/${dev.slug}`);
  // вкладки, як у LUN; порожні не показуємо
  const tabs = [
    { href: base, key: 'overview', label: 'Overview' },
    units.length > 0 && { href: `${base}/layouts`, key: 'layouts', label: 'Layouts' },
    (progress.length > 0 || buildings.length > 0) && { href: `${base}/construction`, key: 'construction', label: 'Construction' },
    docs.length > 0 && { href: `${base}/documents`, key: 'documents', label: 'Documents' },
    (dev.video || dev.tour) && { href: `${base}/tour`, key: 'tour', label: dev.tour ? 'Video & 360°' : 'Video' },
    guideOf(dev) && { href: `${base}/guide`, key: 'guide', label: 'Resident guide' },
    { href: `${base}/contacts`, key: 'contacts', label: 'Contacts' },
    news.length > 0 && { href: `${base}/news`, key: 'news', label: 'News' },
  ].filter(Boolean) as DevTab[];

  return {
    dev, agent, me, units, buildings, docs, progress, news, tabs, base,
    from: fromPrice(units.filter((u) => u.deal === 'sale')),
    // заявку з форми привʼязуємо до найдешевшої вільної квартири — лід завжди про конкретний обʼєкт
    // Ціна «From» рахується з продажу, тож і квартира для картки — на продаж, інакше вийде «$107,207/mo»
    leadUnit: pickLeadUnit(units),
  };
});

export function pickLeadUnit(units: Listing[]) {
  return units.find((u) => u.deal === 'sale' && u.status === 'available')
    ?? units.find((u) => u.status === 'available') ?? units[0];
}

export type DevTab = { href: string; key: string; label: string };
export type DevContext = Awaited<ReturnType<typeof developmentContext>>;

/** Метадані сторінки ЖК; для вкладки — з її назвою й своїм canonical */
export async function developmentMetadata(slug: string, tab?: { path: string; label: string; about: string }): Promise<Metadata> {
  const d = await loadDevelopment(slug);
  if (!d) return { title: `Development not found — ${SITE_NAME}` };
  const [t, lang] = await Promise.all([getT(), getLang()]);
  // місто ЖК з колонки island, а якщо там порожньо — з району (не «Roatán» за замовчуванням)
  const city = developmentCity(d);
  // головна сторінка ЖК — той самий сніпет, що в превʼю Google у редакторі проєкту (lib/snippet.ts)
  const main = developmentSnippet(d, lang);
  const full = tab ? `${d.name}: ${t(tab.label).toLowerCase()} — ${d.neighborhood}, ${city} | ${SITE_NAME}` : main.title;
  const title = full.replace(/ \| [^|]+$/, '');
  const description = tab ? metaDescription(`${d.name}: ${t(tab.about)}`) : main.description;
  const url = `/developments/${d.slug}${tab ? `/${tab.path}` : ''}`;
  return localized(url, {
    title: full,
    description,
    openGraph: { title, description, url, type: 'website', siteName: SITE_NAME, images: d.photos.slice(0, 1) },
  });
}
