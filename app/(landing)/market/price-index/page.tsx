import type { Metadata } from 'next';
import Crumbs from '@/components/Crumbs';
import JsonLd from '@/components/JsonLd';
import PriceIndexView, { INDEX_PATH, indexDatasetLd, indexMonthLabel } from '@/components/PriceIndexView';
import { makeT } from '@/lib/i18n';
import { getLang, getT } from '@/lib/i18n/server';
import { landingPhotos } from '@/lib/landingPhotos';
import { buildPriceIndex } from '@/lib/priceIndex';
import { indexHistory } from '@/lib/priceIndexArchive';
import { breadcrumbLd, graph } from '@/lib/seo';
import { localized } from '@/lib/seoMeta';
import { SITE_NAME } from '@/lib/site';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  const month = indexMonthLabel(new Date().toISOString(), await getLang());
  return localized(INDEX_PATH, {
    title: `${t('Hogarli Price Index, {month}: property prices in Honduras', { month })} | ${SITE_NAME}`,
    description: t('Monthly median prices per m², rents and rental yields in Roatán, San Pedro Sula, Tegucigalpa and other cities of Honduras, month by month, from open listings on Hogarli. Free to cite.'),
  });
}

/** «Індекс Hogarli» поточного місяця наживо, з рядом попередніх місяців (lib/priceIndexHistory.ts) */
export default async function PriceIndexPage() {
  const lang = await getLang();
  const t = makeT(lang);
  const [history, photos] = await Promise.all([indexHistory(), landingPhotos()]);
  const ix = history[history.length - 1] ?? { ...buildPriceIndex([]), kind: 'live' as const };
  const crumbs = [{ name: 'Home', path: '/' }, { name: 'Market report', path: '/market' }, { name: 'Price index', path: INDEX_PATH }];
  return (
    <div className="wrap page">
      <JsonLd data={graph(breadcrumbLd(crumbs), { ...indexDatasetLd(ix, INDEX_PATH), dateModified: new Date().toISOString().slice(0, 10) })} />
      <PriceIndexView ix={ix} history={history.length ? history : [ix]} lang={lang} photos={photos.listings} />
      <Crumbs items={crumbs.map((c) => ({ ...c, name: t(c.name) }))} />
    </div>
  );
}
