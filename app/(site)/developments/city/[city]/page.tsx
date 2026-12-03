import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { localized } from '@/lib/seoMeta';
import { getT } from '@/lib/i18n/server';
import DevelopmentsExplorer from '@/components/DevelopmentsExplorer';
import { DEV_CITIES, devCity, loadDevItems } from '@/lib/devHub';
import { SITE_NAME } from '@/lib/site';

type Props = { params: Promise<{ city: string }> };

export function generateStaticParams() {
  return DEV_CITIES.map((c) => ({ city: c.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const c = devCity((await params).city);
  if (!c) return {};
  const t = await getT();
  return localized(`/developments/city/${c.slug}`, {
    title: `${t(c.title)} | ${SITE_NAME}`,
    description: t(c.intro),
  });
}

/** Новобудови одного міста: той самий хаб із картою, місто вже вибране, свій заголовок для пошуковиків. */
export default async function DevelopmentsCityPage({ params }: Props) {
  const c = devCity((await params).city);
  if (!c) notFound();
  const [items, t] = await Promise.all([loadDevItems(), getT()]);
  const cityLinks = DEV_CITIES.filter((x) => x.slug !== c.slug)
    .map((x) => ({ href: `/developments/city/${x.slug}`, label: t(x.title) }));
  return (
    <DevelopmentsExplorer items={items} cityLinks={cityLinks}
      cityPage={{ city: c.city, title: t(c.title), intro: t(c.intro) }} />
  );
}
