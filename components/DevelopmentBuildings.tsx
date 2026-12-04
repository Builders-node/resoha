import Link from 'next/link';
import { BUILDING_STAGES, stageIndex, stageLabel } from '@/lib/units';
import type { Building, Listing } from '@/lib/types';
import { getT } from '@/lib/i18n/server';
import OptImg from './OptImg';

/**
 * «Статус будівництва»: картка на кожен дім ЖК — фото, назва, стадія зі шкалою,
 * поверхи й кількість квартир, термін здачі, адреса. Клік відкриває стадії й фото цього дому на вкладці Construction.
 */
export default async function DevelopmentBuildings({ buildings, units, fallbackPhoto, base, devName, selected }: {
  buildings: Building[];
  /** Назва ЖК для alt фото: «Darien Village, Building C» */
  devName: string;
  units: Listing[];
  fallbackPhoto: string;
  /** Адреса ЖК (/developments/slug, з мовою): картка відкриває моніторинг цього дому на вкладці Construction */
  base: string;
  /** вибраний дім на вкладці Construction — його картка обведена */
  selected?: string;
}) {
  const t = await getT();
  return (
    <div className="bld-grid">
      {buildings.map((b) => {
        const count = units.filter((u) => u.buildingId === b.id).length;
        const step = stageIndex(b.stage);
        const photo = b.photo || fallbackPhoto;
        const done = b.stage === 'built' || b.stage === 'delivered';
        return (
          <Link key={b.id} href={`${base}/construction?building=${b.id}#construction`} scroll={!selected}
            className={`bld${selected === b.id ? ' is-on' : ''}`} aria-current={selected === b.id ? 'true' : undefined}>
            {photo
              ? <OptImg src={photo} alt={`${devName}, ${b.name}`} className="bld__img" sizes="(max-width: 560px) 100vw, (max-width: 1080px) 50vw, 360px" />
              : <div className="bld__img bld__img--empty" />}
            <span className="bld__name">{b.name}</span>
            <div className="bld__body">
              <b className="bld__stage">{t(stageLabel(b.stage))}</b>
              <div className={`bld__track${done ? ' is-done' : ''}`} aria-label={t('Stage {n} of {total}', { n: step + 1, total: BUILDING_STAGES.length })}>
                {BUILDING_STAGES.map(([k], i) => <i key={k} className={i <= step ? 'is-on' : undefined} />)}
              </div>
              <ul className="bld__facts">
                {(b.floors || count > 0) && (
                  <li>{[b.floors && t('{n} floors', { n: b.floors }), count > 0 && t(count === 1 ? '1 unit' : '{n} units', { n: count })].filter(Boolean).join(', ')}</li>
                )}
                {b.completion && <li>{t(done ? 'Delivered' : 'Completion')} {b.completion}</li>}
                {b.address && <li>{b.address}</li>}
              </ul>
            </div>
          </Link>
        );
      })}
    </div>
  );
}
