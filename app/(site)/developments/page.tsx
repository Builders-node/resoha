import type { Metadata } from 'next';
import { localized } from '@/lib/seoMeta';
import { getT } from '@/lib/i18n/server';
import DevelopmentsExplorer from '@/components/DevelopmentsExplorer';
import { DEV_CITIES, loadDevItems } from '@/lib/devHub';
import { SITE_NAME } from '@/lib/site';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return localized('/developments', {
    title: `${t('New developments in Honduras')} | ${SITE_NAME}`,
    description: t('Condo towers and new-build projects in Roatán, San Pedro Sula and Tegucigalpa, straight from the developer.'),
  });
}

export default async function DevelopmentsPage() {
  const [items, t] = await Promise.all([loadDevItems(), getT()]);
  const cityLinks = DEV_CITIES.map((c) => ({ href: `/developments/city/${c.slug}`, label: t(c.title) }));
  return <DevelopmentsExplorer items={items} cityLinks={cityLinks} />;
}
