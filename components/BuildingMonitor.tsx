import Link from 'next/link';
import EmptyState from './EmptyState';
import Icon from './Icon';
import { ProgressPhotos } from './DevelopmentProgress';
import { BUILDING_STAGES, fmtMonth, stageIndex, stageLabel } from '@/lib/units';
import type { Building, Listing, ProgressEntry } from '@/lib/types';
import { getLang } from '@/lib/i18n/server';
import { makeT } from '@/lib/i18n';

/**
 * «Моніторинг будівництва», як у LUN: вибір дому вкладками на тій самій сторінці,
 * у вибраного — стадії по кроках, цифри й фото з будмайданчика по місяцях.
 * Чого ще немає — чесна заглушка, а не порожнеча.
 */
export default async function BuildingMonitor({ buildings, units, progress, base, building, month, devName }: {
  buildings: Building[];
  units: Listing[];
  progress: ProgressEntry[];
  base: string;
  /** id вибраного дому з адреси (?building=); порожньо — перший дім */
  building: string;
  /** вибраний місяць YYYY-MM (?month=); порожньо — найновіший із фото */
  month: string;
  devName: string;
}) {
  const lang = await getLang();
  const t = makeT(lang);
  const b = buildings.find((x) => x.id === building) ?? buildings[0];
  const href = (q: Record<string, string>) => `${base}/construction?${new URLSearchParams(q)}#construction`;

  const mine = units.filter((u) => u.buildingId === b.id);
  const free = mine.filter((u) => u.status === 'available').length;
  // фото саме цього дому та загальні по ЖК (без дому), від нових до старих
  const entries = progress.filter((e) => e.photos.length && (e.buildingId === b.id || !e.buildingId))
    .sort((x, y) => y.month.localeCompare(x.month));
  const months = [...new Set(entries.map((e) => e.month.slice(0, 7)))];
  const cur = months.includes(month) ? month : months[0] ?? '';
  const shown = entries.filter((e) => e.month.startsWith(cur));
  const step = stageIndex(b.stage);
  const done = b.stage === 'built' || b.stage === 'delivered';
  const none = <span className="bmon__none">{t('Not specified')}</span>;

  return (
    <section className="dev bmon" id="construction">
      {buildings.length > 1 && (
        <nav className="crm-tabs bmon__tabs" role="tablist" aria-label={t('Buildings')}>
          {buildings.map((x) => (
            <Link key={x.id} role="tab" aria-selected={x.id === b.id} scroll={false}
              className={`crm-tab${x.id === b.id ? ' is-on' : ''}`} href={href({ building: x.id })}>{x.name}</Link>
          ))}
        </nav>
      )}

      <div className="bmon__panel">
        <div className="bmon__head">
          <h2 className="bmon__name">{b.name}</h2>
          <span className={`pill ${done ? 'pill--on' : b.stage === 'planned' ? 'pill--off' : 'pill--warn'}`}>{t(stageLabel(b.stage))}</span>
        </div>

        <ol className="bmon__steps" aria-label={t('Stage {n} of {total}', { n: step + 1, total: BUILDING_STAGES.length })}>
          {BUILDING_STAGES.map(([k, label], i) => {
            const state = i < step || (i === step && done) ? 'done' : i === step ? 'now' : 'next';
            return (
              <li key={k} className={`bmon__step is-${state}`}>
                <span className="bmon__dot">{state === 'done' && <Icon name="check" size={16} />}</span>
                <b>{t(label)}</b>
                <span className="small muted">{t(state === 'done' ? 'Done' : state === 'now' ? 'Current stage' : 'Upcoming')}</span>
              </li>
            );
          })}
        </ol>

        <dl className="bmon__facts">
          <div><dt>{t(done ? 'Delivered' : 'Completion')}</dt><dd>{b.completion || none}</dd></div>
          <div><dt>{t('Floors')}</dt><dd>{b.floors ?? none}</dd></div>
          <div><dt>{t('Units')}</dt><dd>{mine.length ? <>{mine.length} <span className="small muted">· {t('{n} available', { n: free })}</span></> : none}</dd></div>
          <div><dt>{t('Address')}</dt><dd>{b.address || none}</dd></div>
        </dl>
      </div>

      <h3 className="bmon__sub">{t('Site photos')}</h3>
      {months.length > 0 ? (
        <>
          <div className="chip-row bmon__months">
            {months.map((m) => (
              <Link key={m} scroll={false} className={`chip-btn${m === cur ? ' is-on' : ''}`}
                href={href({ building: b.id, month: m })}>{fmtMonth(`${m}-01`, lang)}</Link>
            ))}
          </div>
          {shown.map((e) => (
            <div key={e.id} className="bmon__month">
              {e.note && <p className="small muted">{e.note}</p>}
              <ProgressPhotos photos={e.photos}
                title={t('{name} construction, {when}', { name: `${devName}, ${b.name}`, when: fmtMonth(e.month, lang) })} />
            </div>
          ))}
        </>
      ) : (
        <EmptyState icon={<Icon name="camera" size={28} />} title={t('No site photos yet')}
          text={t('Monthly photos from the construction site will appear here.')} />
      )}
    </section>
  );
}
