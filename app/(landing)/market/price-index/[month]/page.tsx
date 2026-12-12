import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import Crumbs from '@/components/Crumbs';
import JsonLd from '@/components/JsonLd';
import PriceIndexView, { INDEX_PATH, indexDatasetLd, indexMonthLabel } from '@/components/PriceIndexView';
import { makeT } from '@/lib/i18n';
import { getLang, getLp, getT } from '@/lib/i18n/server';
import { landingPhotos } from '@/lib/landingPhotos';
import { MONTH_RE } from '@/lib/priceIndex';
import { indexHistory } from '@/lib/priceIndexArchive';
import { breadcrumbLd, graph } from '@/lib/seo';
import { localized } from '@/lib/seoMeta';
import { SITE_NAME } from '@/lib/site';

type Props = { params: Promise<{ month: string }> };

/** Випуск за місяць: заморожений знімок або місяць, відновлений з історії цін */
async function load(params: Props['params']) {
  const { month } = await params;
  if (!MONTH_RE.test(month)) return null;
  const history = await indexHistory();
  const ix = history.find((h) => h.month.slice(0, 7) === month);
  return ix ? { ix, history, path: `${INDEX_PATH}/${month}` } : null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const r = await load(params);
  if (!r || r.ix.kind === 'live') return {};
  const t = await getT();
  const month = indexMonthLabel(r.ix.month, await getLang());
  return localized(r.path, {
    title: `${t('Hogarli Price Index, {month}: property prices in Honduras', { month })} | ${SITE_NAME}`,
    description: t('The {month} edition of the Hogarli Price Index: median prices per m², rents and rental yields in Honduras. Free to cite.', { month }),
  });
}

/** /market/price-index/2026-11 — цифри місяця не змінюються після того, як він закрився */
export default async function PriceIndexEditionPage({ params }: Props) {
  const r = await load(params);
  if (!r) notFound();
  // поточний місяць живе на самому індексі
  if (r.ix.kind === 'live') permanentRedirect((await getLp())(INDEX_PATH));
  const lang = await getLang();
  const t = makeT(lang);
  const photos = await landingPhotos();
  const label = indexMonthLabel(r.ix.month, lang);
  const crumbs = [
    { name: t('Home'), path: '/' }, { name: t('Market report'), path: '/market' },
    { name: t('Price index'), path: INDEX_PATH }, { name: label, path: r.path },
  ];
  return (
    <div className="wrap page">
      <JsonLd data={graph(breadcrumbLd(crumbs), indexDatasetLd(r.ix, r.path))} />
      <PriceIndexView ix={r.ix} history={r.history} lang={lang} photos={photos.listings} />
      <Crumbs items={crumbs} />
    </div>
  );
}
