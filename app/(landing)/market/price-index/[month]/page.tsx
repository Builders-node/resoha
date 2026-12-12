import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import Crumbs from '@/components/Crumbs';
import JsonLd from '@/components/JsonLd';
import PriceIndexView, { INDEX_PATH, indexDatasetLd, indexMonthLabel } from '@/components/PriceIndexView';
import { makeT } from '@/lib/i18n';
import { getLang, getT } from '@/lib/i18n/server';
import { parseIndexMonth } from '@/lib/priceIndex';
import { indexMonths, indexSnapshot } from '@/lib/priceIndexArchive';
import { breadcrumbLd, graph } from '@/lib/seo';
import { localized } from '@/lib/seoMeta';
import { SITE_NAME } from '@/lib/site';

type Props = { params: Promise<{ month: string }> };

async function load(params: Props['params']) {
  const { month } = await params;
  const iso = parseIndexMonth(month);
  if (!iso) return null;
  const ix = await indexSnapshot(iso);
  return ix ? { ix, path: `${INDEX_PATH}/${month}` } : null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const r = await load(params);
  if (!r) return {};
  const t = await getT();
  const month = indexMonthLabel(r.ix.month, await getLang());
  return localized(r.path, {
    title: `${t('Hogarli Price Index, {month}: property prices in Honduras', { month })} | ${SITE_NAME}`,
    description: t('The final {month} edition of the Hogarli Price Index: median prices per m², rents and rental yields in Honduras. Free to cite.', { month }),
  });
}

/** Заморожений випуск індексу за місяць (/market/price-index/2026-11): цифри не змінюються після 1-го числа */
export default async function PriceIndexEditionPage({ params }: Props) {
  const r = await load(params);
  if (!r) notFound();
  const lang = await getLang();
  const t = makeT(lang);
  const months = await indexMonths();
  const label = indexMonthLabel(r.ix.month, lang);
  const crumbs = [
    { name: t('Home'), path: '/' }, { name: t('Market report'), path: '/market' },
    { name: t('Price index'), path: INDEX_PATH }, { name: label, path: r.path },
  ];
  return (
    <div className="wrap page">
      <JsonLd data={graph(breadcrumbLd(crumbs), indexDatasetLd(r.ix, r.path))} />
      <PriceIndexView ix={r.ix} lang={lang} path={r.path} frozen months={months} />
      <Crumbs items={crumbs} />
    </div>
  );
}
