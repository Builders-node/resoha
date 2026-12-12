import type { Metadata } from 'next';
import Link from 'next/link';
import EmptyState from '@/components/EmptyState';
import Icon from '@/components/Icon';
import JsonLd from '@/components/JsonLd';
import TrackRecordTable, { type TrackTableRow } from '@/components/TrackRecordTable';
import { listDevelopers, listDevelopments } from '@/lib/db';
import { intlLocale } from '@/lib/i18n';
import { getLang, getLp, getT } from '@/lib/i18n/server';
import { breadcrumbLd, graph } from '@/lib/seo';
import { localized } from '@/lib/seoMeta';
import { SITE_NAME, SITE_URL } from '@/lib/site';
import { deliveryLog, summarize, trackingSince, trackItems, trackTable } from '@/lib/trackRecord';

const PATH = '/developers/track-record';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return localized(PATH, {
    title: `${t('Which developers in Honduras deliver on time')} | ${SITE_NAME}`,
    description: t('Developer Track Record: every completion date a developer promised on Hogarli, and whether they delivered on time, late or moved the date.'),
  });
}

/**
 * Developer Track Record (міграція 0110, lib/trackRecord.ts): хто здає вчасно.
 * Каркас як у рейтингів (RankingPage): H1 → лід → дата початку відстеження → цифри → таблиця → «How we measure».
 */
export default async function TrackRecordPage() {
  const [t, lp, lang] = await Promise.all([getT(), getLp(), getLang()]);
  const [developers, developments, log] = await Promise.all([listDevelopers(), listDevelopments(), deliveryLog()]);
  const table = trackTable(developers, developments, log);
  const all = summarize(trackItems(log.filter((r) => developments.some((d) => d.id === r.developmentId && d.developerId))));
  const since = trackingSince(log);
  const rows: TrackTableRow[] = table.map(({ developer: d, summary: s, projects }) => ({
    id: d.id, slug: d.slug, name: d.name, verified: d.verified, projects,
    items: s.items, onTime: s.onTime, late: s.late, overdue: s.overdue, onTrack: s.onTrack, moved: s.moved, onTimePct: s.onTimePct,
  }));
  const fmt = (iso: string) => new Date(iso).toLocaleDateString(intlLocale(lang), { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  const title = t('Which developers deliver on time');
  const crumbs = [{ name: 'Home', path: '/' }, { name: 'Developers', path: '/developers' }, { name: 'Track record', path: PATH }];

  return (
    <div className="wrap page">
      <JsonLd data={graph(breadcrumbLd(crumbs), {
        '@type': 'ItemList', name: 'Developer Track Record', url: `${SITE_URL}${PATH}`,
        itemListElement: rows.slice(0, 20).map((r, i) => ({
          '@type': 'ListItem', position: i + 1, item: { '@type': 'Organization', name: r.name, url: `${SITE_URL}/developers/${r.slug}` },
        })),
      })} />

      <h1>{title}</h1>
      <p className="page__lead">{t('Hogarli records every completion date a developer promises and every change of construction stage. Here you see who finished on time, who is late and who moved the date.')}</p>
      {since && (
        <p className="small muted">{t('Tracking since {date}. Buildings finished before that are not counted as on time or late.', { date: fmt(since) })}</p>
      )}

      {rows.length > 0 && (
        <div className="stats track-stats">
          <div className="stat"><span className="small">{t('Buildings tracked')}</span><b>{all.items}</b></div>
          <div className="stat"><span className="small">{t('Delivered on time')}</span><b>{all.onTime}</b></div>
          <div className="stat"><span className="small">{t('Overdue now')}</span><b>{all.overdue}</b></div>
          <div className="stat"><span className="small">{t('Date moved')}</span><b>{all.moved}</b></div>
        </div>
      )}

      <section className="section">
        {rows.length
          ? <TrackRecordTable rows={rows} />
          : <EmptyState icon={<Icon name="crane" size={28} />} title={t('Nothing to track yet')}
              text={t('As soon as developers add completion dates to their projects, they appear here.')} />}
      </section>

      <section className="prose prose--flush">
        <h2>{t('How we measure')}</h2>
        <ul>
          <li>{t('Each building counts on its own; a project without separate buildings counts as one.')}</li>
          <li>{t('The promise is the first completion date we saw for the building, such as “Q4 2026”: the last day of that period is the deadline, with one week of grace.')}</li>
          <li>{t('Delivered means the stage changed to Built or Delivered. If that happened by the deadline, the building is on time; later, it is late.')}</li>
          <li>{t('Overdue means the deadline has passed and the building is still not finished. Date moved means the developer changed the date to a later one.')}</li>
          <li>{t('The history is written automatically and cannot be edited, by the developer or by us. Buildings without a date are listed but not judged.')}</li>
          <li>{t('On time is the share of buildings delivered by the deadline among those whose deadline has come.')}</li>
        </ul>
        <p className="small">
          <Link className="link-accent" href={lp('/agents/top/developers')}>{t('Top developers of the month')}</Link>
          {' · '}<Link className="link-accent" href={lp('/developers')}>{t('All developers')}</Link>
        </p>
      </section>

      <div className="crumbs crumbs--foot small muted">
        <Link href={lp('/')}>{t('Home')}</Link> · <Link href={lp('/developers')}>{t('Developers')}</Link> · {t('Track record')}
      </div>
    </div>
  );
}
