import { BUILDING_STAGES, stageIndex, stageLabel } from '@/lib/units';
import type { Building, Listing } from '@/lib/types';
import { getT } from '@/lib/i18n/server';
import OptImg from './OptImg';

/**
 * «Статус будівництва»: картка на кожен дім ЖК — фото, назва, стадія зі шкалою,
 * поверхи й кількість квартир, термін здачі, адреса. Клік веде до шахматки цього дому.
 */
export default async function DevelopmentBuildings({ buildings, units, fallbackPhoto, hrefFor, devName }: {
  buildings: Building[];
  /** Назва ЖК для alt фото: «Darien Village, Building C» */
  devName: string;
  units: Listing[];
  fallbackPhoto: string;
  /** Куди веде картка; за замовчуванням — до шахматки дому на тій самій сторінці.
   *  null — за карткою нічого немає (ні квартир, ні фото): картка без посилання. */
  hrefFor?: (b: Building) => string | null;
}) {
  const t = await getT();
  return (
    <div className="bld-grid">
      {buildings.map((b) => {
        const count = units.filter((u) => u.buildingId === b.id).length;
        const step = stageIndex(b.stage);
        const photo = b.photo || fallbackPhoto;
        const done = b.stage === 'built' || b.stage === 'delivered';
        // шахматка дому є лише тоді, коли в ньому є квартири; інакше посилання вело б у нікуди
        const href = hrefFor ? hrefFor(b) : count > 0 ? `#bld-${b.id}` : null;
        const Tag = href ? 'a' : 'div';
        return (
          <Tag key={b.id} {...(href ? { href } : {})} className={`bld${href ? '' : ' bld--static'}`}>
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
          </Tag>
        );
      })}
    </div>
  );
}
