import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import DevelopmentBuildings from '@/components/DevelopmentBuildings';
import DevelopmentChess from '@/components/DevelopmentChess';
import { ProgressPhotos } from '@/components/DevelopmentProgress';
import DevelopmentShell from '@/components/DevelopmentShell';
import EmptyState from '@/components/EmptyState';
import Icon from '@/components/Icon';
import Photo from '@/components/Photo';
import StageTrack from '@/components/StageTrack';
import { developmentContext, loadDevelopment } from '@/lib/developmentPage';
import { getLang, getT } from '@/lib/i18n/server';
import { localized } from '@/lib/seoMeta';
import { SITE_NAME } from '@/lib/site';
import { BUILDING_STAGES, fmtMonth, stageIndex, stageLabel } from '@/lib/units';

type Props = { params: Promise<{ slug: string; id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug, id } = await params;
  const d = await loadDevelopment(slug);
  if (!d) return { title: `Development not found — ${SITE_NAME}` };
  const { buildings } = await developmentContext(slug);
  const b = buildings.find((x) => x.id === id);
  const t = await getT();
  const title = b ? `${b.name} — ${d.name}` : d.name;
  return localized(`/developments/${d.slug}/buildings/${id}`, {
    title: `${title} | ${SITE_NAME}`,
    description: t('{name}: construction stage, site photos and units of this building.', { name: title }),
  });
}

/**
 * Сторінка одного дому ЖК: стадії будівництва, цифри, фото з будмайданчика й шахматка.
 * Чого ще немає — показуємо чесною заглушкою, а не ховаємо: покупець бачить, що буде тут.
 */
export default async function BuildingPage({ params }: Props) {
  const { slug, id } = await params;
  const ctx = await developmentContext(slug);
  const { dev, buildings, units, progress, base } = ctx;
  const b = buildings.find((x) => x.id === id);
  if (!b) notFound();
  const [t, lang] = await Promise.all([getT(), getLang()]);

  const mine = units.filter((u) => u.buildingId === b.id);
  const free = mine.filter((u) => u.status === 'available').length;
  const photos = progress.filter((e) => e.buildingId === b.id && e.photos.length);
  const step = stageIndex(b.stage);
  const done = b.stage === 'built' || b.stage === 'delivered';
  const others = buildings.filter((x) => x.id !== b.id);
  const none = <span className="bpage__none">{t('Not specified')}</span>;

  return (
    <DevelopmentShell ctx={ctx} active="construction" title={b.name}>
      <Link className="link-under small bpage__back" href={`${base}/construction`}>
        <Icon name="arrowLeft" size={16} /> {t('All buildings')}
      </Link>

      <div className="bpage__photo">
        <Photo src={b.photo || dev.photos[0] || ''} alt={`${dev.name}, ${b.name}`} eager label="No photo of this building yet" />
      </div>

      <div className="specs">
        <div className="spec"><span className="muted small">{t('Stage')}</span>
          <b>{t(stageLabel(b.stage))}</b>
          <StageTrack stage={b.stage} label={t(stageLabel(b.stage))} light /></div>
        <div className="spec"><span className="muted small">{t('Floors')}</span><b>{b.floors ?? none}</b></div>
        <div className="spec"><span className="muted small">{t('Units')}</span>
          <b>{mine.length || none}</b>
          {mine.length > 0 && <span className="muted small">{t('{n} available', { n: free })}</span>}</div>
        <div className="spec"><span className="muted small">{t(done ? 'Delivered' : 'Completion')}</span><b>{b.completion || none}</b></div>
      </div>
      {b.address && <p className="muted with-ico"><Icon name="pin" size={16} /> {b.address}</p>}

      <section className="dev">
        <h2 className="dev__title">{t('Construction stages')}</h2>
        <ol className="bstages">
          {BUILDING_STAGES.map(([k, label], i) => {
            const state = i < step || (i === step && done) ? 'done' : i === step ? 'now' : 'next';
            return (
              <li key={k} className={`bstages__i is-${state}`}>
                <span className="bstages__dot">{state === 'done' && <Icon name="check" size={16} />}</span>
                <span>
                  <b>{t(label)}</b>
                  <span className="small muted">{t(state === 'done' ? 'Done' : state === 'now' ? 'Current stage' : 'Upcoming')}</span>
                </span>
              </li>
            );
          })}
        </ol>
      </section>

      <section className="dev" id="site-photos">
        <h2 className="dev__title">{t('Site photos')}</h2>
        {photos.length ? photos.map((e) => (
          <section key={e.id} className="prog__month">
            <h3 className="prog__title">{fmtMonth(e.month, lang)}</h3>
            {e.note && <p className="small muted" style={{ margin: '4px 0 10px' }}>{e.note}</p>}
            <ProgressPhotos photos={e.photos} title={t('{name} construction, {when}', { name: `${dev.name}, ${b.name}`, when: fmtMonth(e.month, lang) })} />
          </section>
        )) : (
          <EmptyState icon={<Icon name="camera" size={28} />} title={t('No site photos yet')}
            text={t('Monthly photos from the construction site will appear here.')} />
        )}
      </section>

      <section className="dev">
        <h2 className="dev__title">{t('Availability by floor')}</h2>
        {mine.some((u) => u.floor !== null) ? <DevelopmentChess units={mine} /> : (
          <EmptyState icon={<Icon name="building" size={28} />} title={t('No units listed yet')}
            text={t('The developer hasn’t published units for this building — ask the agent about availability.')} />
        )}
      </section>

      {others.length > 0 && (
        <section className="dev">
          <h2 className="dev__title">{t('Other buildings')}</h2>
          <DevelopmentBuildings buildings={others} units={units} devName={dev.name} fallbackPhoto={dev.photos[0] ?? ''} base={base} />
        </section>
      )}
    </DevelopmentShell>
  );
}
