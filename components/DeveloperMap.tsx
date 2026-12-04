'use client';
import dynamic from 'next/dynamic';
import type { Pin } from './MapView';
import { useT } from './LangProvider';

function MapLoading() {
  const t = useT();
  return <div className="map-skeleton" role="status" aria-label={t('Loading map…')} />;
}

const MapView = dynamic(() => import('./MapView'), { ssr: false, loading: () => <MapLoading /> });

/**
 * «Projects and sales offices of {developer} on the map», як у LUN: усі ЖК забудовника
 * пінами з назвою; клік — міні-картка з фото, адресою відділу продажів і переходом на ЖК.
 */
export default function DeveloperMap({ pins }: { pins: Pin[] }) {
  return (
    <div className="devp-map">
      <MapView items={pins} layer={false} />
    </div>
  );
}
