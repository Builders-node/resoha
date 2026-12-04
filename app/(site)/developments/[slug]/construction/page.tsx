import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import BuildingMonitor from '@/components/BuildingMonitor';
import DevelopmentBuildings from '@/components/DevelopmentBuildings';
import DevelopmentProgress from '@/components/DevelopmentProgress';
import DevelopmentShell from '@/components/DevelopmentShell';
import { developmentContext, developmentMetadata } from '@/lib/developmentPage';
import { getT } from '@/lib/i18n/server';

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ building?: string; month?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return developmentMetadata((await params).slug, {
    path: 'construction', label: 'Construction progress', about: 'Construction status of every building and monthly site photos.',
  });
}

export default async function ConstructionPage({ params, searchParams }: Props) {
  const [ctx, { building = '', month = '' }] = await Promise.all([developmentContext((await params).slug), searchParams]);
  const { dev, buildings, units, progress, base } = ctx;
  const t = await getT();
  if (!progress.length && !buildings.length) notFound();
  return (
    <DevelopmentShell ctx={ctx} active="construction" title="Construction progress">
      {buildings.length > 0 ? (
        <>
          <section className="dev" style={{ marginTop: 0 }}>
            <h2 className="dev__title">{t(buildings.length > 1 ? 'Buildings' : 'Construction status')}</h2>
            {/* як у LUN: клік по картці вибирає дім нижче, на цій самій сторінці */}
            <DevelopmentBuildings buildings={buildings} units={units} devName={dev.name} fallbackPhoto={dev.photos[0] ?? ''}
              base={base} selected={buildings.some((b) => b.id === building) ? building : buildings[0].id} />
          </section>
          <BuildingMonitor buildings={buildings} units={units} progress={progress} base={base}
            building={building} month={month} devName={dev.name} />
        </>
      ) : (
        <section className="dev" id="site-photos" style={{ marginTop: 0 }}>
          <h2 className="dev__title">{t('Site photos')}</h2>
          <DevelopmentProgress entries={progress} buildings={buildings} building={building} base={base} name={dev.name} />
        </section>
      )}
    </DevelopmentShell>
  );
}
