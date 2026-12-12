import type { Metadata } from 'next';
import Link from 'next/link';
import Avatar from '@/components/Avatar';
import EmptyState from '@/components/EmptyState';
import Icon from '@/components/Icon';
import JsonLd from '@/components/JsonLd';
import RankingTable from '@/components/RankingTable';
import { periodLabel, rankingPeriod, TOP_N, WEIGHTS } from '@/lib/agentRanking';
import { intlLocale, makeT, type Lang } from '@/lib/i18n';
import { getLang, getLp } from '@/lib/i18n/server';
import {
  AGENCY_RULES, AGENCY_WEIGHTS, DEVELOPER_RULES, DEVELOPER_WEIGHTS, KIND_SLUG, RANK_KINDS,
  loadMonth, loadYear, rankHref, type RankKind, type RankRow,
} from '@/lib/rankings';
import { breadcrumbLd, graph } from '@/lib/seo';
import { localized } from '@/lib/seoMeta';
import { SITE_NAME, SITE_URL } from '@/lib/site';

/** Що показуємо: місяць ('2026-11-01') або рік; current — минулий місяць за адресою без періоду */
export type RankView = { type: 'month'; month: string; current?: boolean } | { type: 'year'; year: number };

const monthLabel = (month: string, lang: Lang) => periodLabel({ from: month, to: month, month }, lang);
const slugOf = (v: RankView) => (v.type === 'year' ? String(v.year) : v.month.slice(0, 7));

/** Адреса рейтингу: /agents/top, /agents/top/agencies, /agents/top/developers/2026-11, /agents/top/agents/2026 */
export function rankPath(kind: RankKind, v: RankView) {
  if (v.type === 'month' && v.current) return kind === 'agent' ? '/agents/top' : `/agents/top/${KIND_SLUG[kind]}`;
  return `/agents/top/${KIND_SLUG[kind]}/${slugOf(v)}`;
}

export const currentView = (): RankView => ({ type: 'month', month: rankingPeriod().month.slice(0, 10), current: true });

function titleOf(kind: RankKind, v: RankView, lang: Lang) {
  const t = makeT(lang);
  if (v.type === 'year') {
    return kind === 'agent' ? t('Top agents of {year}', { year: v.year })
      : kind === 'agency' ? t('Top agencies of {year}', { year: v.year }) : t('Top developers of {year}', { year: v.year });
  }
  const month = monthLabel(v.month, lang);
  return kind === 'agent' ? t('Top agents of the month: {month}', { month })
    : kind === 'agency' ? t('Top agencies of the month: {month}', { month }) : t('Top developers of the month: {month}', { month });
}

export async function rankingMetadata(kind: RankKind, v: RankView): Promise<Metadata> {
  const lang = await getLang();
  const t = makeT(lang);
  const description = kind === 'agent'
    ? t('The monthly ranking of real-estate agents on Hogarli in Honduras: listing quality, how fast they answer buyers and what buyers say about them.')
    : kind === 'agency'
      ? t('The monthly ranking of real-estate agencies on Hogarli in Honduras: listing quality, reply speed, buyer reviews and new listings.')
      : t('The monthly ranking of property developers on Hogarli in Honduras: complete project pages, reply speed, verified documents and construction updates.');
  return localized(rankPath(kind, v), { title: `${titleOf(kind, v, lang)} | ${SITE_NAME}`, description });
}

function Mark({ kind, r }: { kind: RankKind; r: RankRow }) {
  if (kind === 'agent') return <Avatar src={r.avatar} name={r.name} />;
  if (kind === 'developer' && r.avatar) return <img className="top-agent__logo top-agent__logo--img" src={r.avatar} alt="" />;
  const ini = r.name.trim().split(/\s+/).slice(0, 2).map((w) => w[0] ?? '').join('').toUpperCase();
  return <span className="top-agent__logo" style={r.brand ? { background: r.brand } : undefined} aria-hidden="true">{ini}</span>;
}

/** Рейтинг місяця або року для агентів, агенцій і забудовників — одна сторінка на всі три */
export default async function RankingPage({ kind, view }: { kind: RankKind; view: RankView }) {
  const lp = await getLp();
  const lang = await getLang();
  const t = makeT(lang);
  const data = view.type === 'month' ? await loadMonth(kind, view.month) : await loadYear(kind, view.year);
  const rows = data.rows;
  const yearMonths = 'months' in data ? Number(data.months) : 0;
  const top = rows.filter((r) => r.top);
  const title = titleOf(kind, view, lang);
  const path = rankPath(kind, view);
  const who = { agent: t('Top agents'), agency: t('Top agencies'), developer: t('Top developers') }[kind];
  const crumbs = [{ name: 'Home', path: '/' }, { name: 'Agents & agencies', path: '/agents' }, { name: who, path }];
  const sub = (r: RankRow) => (kind === 'agent' ? r.subtitle || t('Independent agent')
    : kind === 'developer' && view.type === 'month' ? t('{n} developments', { n: r.metrics.developments ?? 0 })
      : kind === 'agency' && view.type === 'month' ? t('{n} listings', { n: r.metrics.listings ?? 0 }) : '');
  const ldType = kind === 'developer' ? 'Organization' : 'RealEstateAgent';

  const lead = view.type === 'year'
    ? t('The year in one table: the average of the monthly points, how many months each one was in the ranking and how often in the top {n}.', { n: TOP_N })
    : kind === 'agent'
      ? t('Every month Hogarli ranks the agents who make buying easier: complete listings, fast replies and happy buyers. The top {n} get the Top agent badge.', { n: TOP_N })
      : kind === 'agency'
        ? t('Every month Hogarli ranks the agencies that make buying easier: complete listings, fast replies, happy buyers and fresh listings.')
        : t('Every month Hogarli ranks the developers who are open with buyers: complete project pages, fast replies, verified documents and monthly construction photos.');

  return (
    <div className="wrap page">
      <JsonLd data={graph(breadcrumbLd(crumbs), {
        '@type': 'ItemList',
        name: titleOf(kind, view, 'en'),
        url: `${SITE_URL}${path}`,
        itemListElement: top.map((r) => ({
          '@type': 'ListItem', position: r.rank,
          item: { '@type': ldType, name: r.name, url: `${SITE_URL}${rankHref(kind, r.slug)}` },
        })),
      })} />

      <h1>{title}</h1>
      <p className="page__lead">{lead}</p>

      <nav className="crm-tabs rank-tabs" aria-label={t('Ranking')}>
        {RANK_KINDS.map((k) => (
          <Link key={k} className={`crm-tab${k === kind ? ' is-on' : ''}`} aria-current={k === kind ? 'page' : undefined}
            href={lp(rankPath(k, view))}>
            {{ agent: t('Agents'), agency: t('Agencies'), developer: t('Developers') }[k]}
          </Link>
        ))}
      </nav>

      {view.type === 'month' && view.current && data.frozen && (() => {
        // показуємо завершений місяць — кажемо це прямо, щоб «листопад» у грудні не виглядав помилкою
        const next = new Date(view.month);
        next.setUTCMonth(next.getUTCMonth() + 1);
        const out = new Date(next);
        out.setUTCMonth(out.getUTCMonth() + 1);
        const nextIso = next.toISOString();
        return (
          <p className="small muted">{t('The ranking for {month} is final. The {next} ranking comes out on {date}.', {
            month: monthLabel(view.month, lang),
            next: periodLabel({ from: nextIso, to: nextIso, month: nextIso }, lang),
            date: out.toLocaleDateString(intlLocale(lang), { day: 'numeric', month: 'long', timeZone: 'UTC' }),
          })}</p>
        );
      })()}

      {view.type === 'year' && !data.frozen && rows.length > 0 && (
        <p className="small muted">{t('So far: {n} of 12 months. The year closes on January 1.', { n: yearMonths })}</p>
      )}

      {top.length > 0 && (
        <div className="top-agents">
          {top.map((r) => (
            <Link key={r.id} className={`top-agent top-agent--${r.rank}`} href={lp(rankHref(kind, r.slug))}>
              <span className="top-agent__rank">#{r.rank}</span>
              <Mark kind={kind} r={r} />
              <b className="with-ico">
                {r.name}
                {r.verified && <Icon name="verified" size={16} className="ico ico--verified" />}
              </b>
              {sub(r) && <span className="small muted">{sub(r)}</span>}
              <span className="top-agent__score">{t('{s} of 100 points', { s: r.score })}</span>
            </Link>
          ))}
        </div>
      )}

      <section className="section">
        <div className="section__head"><h2>{t('Full ranking')}</h2></div>
        {rows.length === 0 ? (
          <EmptyState icon={<Icon name="chart" size={28} />} title={t('Nothing in this ranking yet.')}
            text={view.type === 'month' && !view.current
              ? t('This month is not in the archive. Rankings are saved on the 1st of each month.')
              : kind === 'developer' ? t('Developers with at least one published development join the ranking automatically.')
                : kind === 'agency' ? t('Agencies with at least one published listing join the ranking automatically.')
                  : t('Agents with at least one published listing join the ranking automatically.')} />
        ) : (
          <RankingTable kind={kind} rows={rows} year={view.type === 'year'} />
        )}
        <p className="small rank-archive-link">
          <Link className="link-under" href={lp('/agents/top/archive')}>{t('Earlier months and years')}</Link>
        </p>
      </section>

      <section className="prose prose--flush">
        <h2>{t('How the ranking works')}</h2>
        <Rules kind={kind} view={view} lang={lang} />
        {kind === 'agent' && (
          <p className="small">
            {t('Are you an agent?')} <Link className="link-accent" href="/profile">{t('Get your badge and story image in your dashboard')}</Link>
            {' · '}<Link className="link-accent" href={lp('/for-agents')}>{t('Join Hogarli')}</Link>
          </p>
        )}
      </section>

      <div className="crumbs crumbs--foot small muted">
        <Link href={lp('/')}>{t('Home')}</Link> · <Link href={lp('/agents')}>{t('Agents & agencies')}</Link> · {who}
      </div>
    </div>
  );
}

function Rules({ kind, view, lang }: { kind: RankKind; view: RankView; lang: Lang }) {
  const t = makeT(lang);
  const covers = view.type === 'year'
    ? t('The year ranking is the average of the twelve monthly rankings; a month without a place counts as 0 points.')
    : t('The ranking covers {month}. It cannot be bought: promoted listings do not change the points.', { month: monthLabel(view.month, lang) });
  const archive = t('On the 1st of every month the ranking is frozen and saved to the archive, so earlier months never change.');
  if (kind === 'agent') return (
    <ul>
      <li><b>{t('Listing quality, {n} points.', { n: WEIGHTS.quality })}</b> {t('The average completeness of the agent’s listings: photos, description, price, area, map pin and details. Full points from 5 listings.')}</li>
      <li><b>{t('Reply speed, {n} points.', { n: WEIGHTS.response })}</b> {t('The share of last month’s enquiries the agent answered within 24 hours. Counts from 3 enquiries in the month.')}</li>
      <li><b>{t('Buyer reviews, {n} points.', { n: WEIGHTS.reviews })}</b> {t('The average rating from buyers who contacted the agent. Full points from 5 reviews.')}</li>
      <li>{covers}</li>
      <li>{archive}</li>
    </ul>
  );
  if (kind === 'agency') return (
    <ul>
      <li><b>{t('Listing quality, {n} points.', { n: AGENCY_WEIGHTS.quality })}</b> {t('The average completeness of all the agency’s listings. Full points from {n} listings.', { n: AGENCY_RULES.fullListings })}</li>
      <li><b>{t('Reply speed, {n} points.', { n: AGENCY_WEIGHTS.response })}</b> {t('The share of the month’s enquiries the agency answered within 24 hours. Counts from {n} enquiries in the month.', { n: AGENCY_RULES.minLeads })}</li>
      <li><b>{t('Buyer reviews, {n} points.', { n: AGENCY_WEIGHTS.reviews })}</b> {t('The average rating of the agency’s agents. Full points from {n} reviews.', { n: AGENCY_RULES.fullReviews })}</li>
      <li><b>{t('Activity, {n} points.', { n: AGENCY_WEIGHTS.activity })}</b> {t('New listings published in the month. Full points from {n}.', { n: AGENCY_RULES.fullNew })}</li>
      <li>{covers}</li>
      <li>{archive}</li>
    </ul>
  );
  return (
    <ul>
      <li><b>{t('Project pages, {n} points.', { n: DEVELOPER_WEIGHTS.pages })}</b> {t('How complete the developments’ pages are: photos, description, units with prices, payment plan, map pin, amenities and completion date.')}</li>
      <li><b>{t('Reply speed, {n} points.', { n: DEVELOPER_WEIGHTS.response })}</b> {t('The share of the month’s enquiries about the developer’s units answered within 24 hours. Counts from {n} enquiries in the month.', { n: DEVELOPER_RULES.minLeads })}</li>
      <li><b>{t('Documents, {n} points.', { n: DEVELOPER_WEIGHTS.docs })}</b> {t('The share of developments with at least one document checked by Hogarli: land title, permit or completion.')}</li>
      <li><b>{t('Construction updates, {n} points.', { n: DEVELOPER_WEIGHTS.progress })}</b> {t('The share of developments under construction with new construction photos in the month. Developers with nothing under construction get full points.')}</li>
      <li>{covers}</li>
      <li>{archive}</li>
    </ul>
  );
}
