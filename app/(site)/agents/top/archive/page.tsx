import Link from 'next/link';
import { rankPath, type RankView } from '@/components/RankingPage';
import { periodLabel } from '@/lib/agentRanking';
import { makeT } from '@/lib/i18n';
import { getLang, getLp } from '@/lib/i18n/server';
import { archivePeriods, RANK_KINDS, type RankKind } from '@/lib/rankings';
import { localized } from '@/lib/seoMeta';
import { SITE_NAME } from '@/lib/site';
import EmptyState from '@/components/EmptyState';
import Icon from '@/components/Icon';

export async function generateMetadata() {
  const t = makeT(await getLang());
  return localized('/agents/top/archive', {
    title: `${t('Rankings archive')} | ${SITE_NAME}`,
    description: t('Every monthly and yearly ranking of agents, agencies and developers on Hogarli, saved month by month.'),
  });
}

/** Архів рейтингів: роки й місяці, за які є знімки (ranking_snapshots, міграція 0085) */
export default async function RankingsArchivePage() {
  const lang = await getLang();
  const t = makeT(lang);
  const lp = await getLp();
  const periods = await archivePeriods().catch(() => null);
  const names: Record<RankKind, string> = { agent: t('Agents'), agency: t('Agencies'), developer: t('Developers') };

  // рік → місяці, за які є хоч один рейтинг
  const years = new Map<number, Set<string>>();
  RANK_KINDS.forEach((k) => periods?.[k].month.forEach((m) => {
    const y = Number(m.slice(0, 4));
    years.set(y, (years.get(y) ?? new Set()).add(m));
  }));
  const has = (k: RankKind, type: 'month' | 'year', p: string) => periods?.[k][type].includes(p) ?? false;
  const links = (v: RankView, ok: (k: RankKind) => boolean) => RANK_KINDS.filter(ok).map((k, i) => (
    <span key={k}>{i > 0 && ' · '}<Link className="link-under" href={lp(rankPath(k, v))}>{names[k]}</Link></span>
  ));

  return (
    <div className="wrap page">
      <h1>{t('Rankings archive')}</h1>
      <p className="page__lead">{t('On the 1st of every month the rankings of agents, agencies and developers are frozen and saved here. At the end of the year they add up to the year ranking.')}</p>

      {years.size === 0 ? (
        <EmptyState icon={<Icon name="chart" size={28} />} title={t('The archive is empty for now.')}
          text={t('The first month is saved on the 1st. Until then, see the current ranking.')}>
          <Link className="btn" href={lp('/agents/top')}>{t('Top agents of the month')}</Link>
        </EmptyState>
      ) : (
        [...years.entries()].sort((a, b) => b[0] - a[0]).map(([year, months]) => (
          <section key={year} className="section rank-archive">
            <div className="section__head"><h2>{year}</h2></div>
            <ul className="rank-archive__list">
              <li>
                <b>{t('Whole year')}</b>
                <span className="small">{links({ type: 'year', year }, () => true)}</span>
              </li>
              {[...months].sort().reverse().map((m) => (
                <li key={m}>
                  <span>{periodLabel({ from: m, to: m, month: m }, lang, true)}</span>
                  <span className="small">{links({ type: 'month', month: m }, (k) => has(k, 'month', m))}</span>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}

      <div className="crumbs crumbs--foot small muted">
        <Link href={lp('/')}>{t('Home')}</Link> · <Link href={lp('/agents')}>{t('Agents & agencies')}</Link> ·{' '}
        <Link href={lp('/agents/top')}>{t('Top agents')}</Link> · {t('Archive')}
      </div>
    </div>
  );
}
