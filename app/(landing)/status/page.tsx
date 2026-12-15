import type { Metadata } from 'next';
import Link from 'next/link';
import EmptyState from '@/components/EmptyState';
import Icon from '@/components/Icon';
import { getLang, getLp, getT } from '@/lib/i18n/server';
import { intlLocale } from '@/lib/i18n';
import { localized } from '@/lib/seoMeta';
import { CONTACT_EMAIL, CONTACT_WHATSAPP, SITE_NAME } from '@/lib/site';
import {
  dayLevel, IMPACT_LABEL, loadStatus, STATE_LABEL, STATUS_DAYS, type Incident, type Overall,
} from '@/lib/status';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return localized('/status', {
    title: `${t('Hogarli status')} | ${SITE_NAME}`,
    description: t('Is Hogarli working? Live checks of the website, search, sign-in, photos and the API every 5 minutes, with 90 days of uptime and incident history.'),
  });
}

const BANNER: Record<Overall, { text: string; icon: string }> = {
  ok: { text: 'All systems operational', icon: 'check' },
  degraded: { text: 'Some systems are slow or partly down', icon: 'warning' },
  down: { text: 'Some systems are down', icon: 'warning' },
  maintenance: { text: 'Planned maintenance in progress', icon: 'info' },
  none: { text: 'Monitoring is starting — the first checks appear within 5 minutes', icon: 'clock' },
};
const LEVEL_TEXT = { ok: 'Operational', slow: 'Slow', down: 'Down', none: 'No data' } as const;
const IMPACT_PILL = { minor: 'pill--warn', major: 'pill--bad', maintenance: 'pill--info' } as const;

/** Публичная страница статуса, как papermark.openstatus.dev: общий баннер, 90 дней по каждому сервису, инциденты. */
export default async function StatusPage() {
  const [t, lp, lang, data] = await Promise.all([getT(), getLp(), getLang(), loadStatus()]);
  const loc = intlLocale(lang);
  const day = (iso: string) => new Date(iso).toLocaleDateString(loc, { day: 'numeric', month: 'short', timeZone: 'UTC' });
  const dayLong = (iso: string) => new Date(iso).toLocaleDateString(loc, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  const time = (iso: string) => new Date(iso).toLocaleString(loc, {
    day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'UTC', hour12: false,
  });
  const pct = (v: number | null) => v === null ? '—' : `${(Math.floor(v * 10000) / 100).toFixed(2)}%`;

  // база не ответила — сама страница честно говорит, что что-то не так
  const overall: Overall = data.reachable ? data.overall : 'down';
  const banner = data.reachable ? BANNER[overall] : { text: 'We can’t reach our database right now', icon: 'warning' };
  const names = new Map(data.services.map((s) => [s.key, s.name]));
  const active = data.incidents.filter((i) => i.state !== 'resolved' && !(i.state === 'scheduled' && new Date(i.startedAt) > new Date()));
  const upcoming = data.incidents.filter((i) => i.state === 'scheduled' && new Date(i.startedAt) > new Date());
  const past = data.incidents.filter((i) => i.state === 'resolved');
  const support = CONTACT_WHATSAPP ? `https://wa.me/${CONTACT_WHATSAPP}` : CONTACT_EMAIL ? `mailto:${CONTACT_EMAIL}` : '';

  const card = (i: Incident) => (
    <article key={i.id} className="st-inc">
      <div className="st-inc__head">
        <h3>{i.title}</h3>
        <span className={`pill ${i.state === 'resolved' ? 'pill--on' : IMPACT_PILL[i.impact]}`}>
          {t(i.state === 'resolved' ? STATE_LABEL.resolved : i.state === 'scheduled' ? IMPACT_LABEL.maintenance : STATE_LABEL[i.state])}
        </span>
      </div>
      {i.message && <p className="st-inc__msg">{i.message}</p>}
      <p className="st-inc__meta">
        {time(i.startedAt)} UTC{i.resolvedAt ? ` — ${time(i.resolvedAt)} UTC` : ''}
        {i.services.length > 0 && ` · ${i.services.map((k) => t(names.get(k) ?? k)).join(', ')}`}
      </p>
    </article>
  );

  return (
    <div className="wrap page st">
      <header className="st__head">
        <h1>{t('Hogarli status')}</h1>
        <p>{t('We check the website, search, sign-in, photos and the API every 5 minutes from outside the site.')}</p>
      </header>

      <div className={`st-banner st-banner--${overall}`} role="status">
        <span className="st-banner__ico"><Icon name={banner.icon} size={18} /></span>
        <b>{t(banner.text)}</b>
        {data.checkedAt && <span className="st-banner__time">{t('Last check')} {time(data.checkedAt)} UTC</span>}
      </div>

      {active.length > 0 && <section className="st-sec">{active.map(card)}</section>}
      {upcoming.length > 0 && (
        <section className="st-sec">
          <h2>{t('Planned maintenance')}</h2>
          {upcoming.map(card)}
        </section>
      )}

      {data.services.length > 0 && (
        <section className="st-sec st-svcs" aria-label={t('Systems')}>
          {data.services.map((s) => (
            <div key={s.key} className="st-svc">
              <div className="st-svc__head">
                <h2>{t(s.name)}</h2>
                <span className="st-svc__up">{pct(s.uptime)}</span>
                <span className={`st-dot st-dot--${s.now}`} title={t(LEVEL_TEXT[s.now])} aria-label={t(LEVEL_TEXT[s.now])} />
              </div>
              <div className="st-bars">
                {s.days.map((d, n) => {
                  const lvl = dayLevel(d);
                  const date = d?.day ?? new Date(Date.now() - (STATUS_DAYS - 1 - n) * 86400000).toISOString();
                  const tip = d
                    ? `${day(date)} · ${t(LEVEL_TEXT[lvl])} · ${pct((d.total - d.failed) / d.total)}${d.failed ? ` · ${d.failed} ${t('failed checks')}` : ''}`
                    : `${day(date)} · ${t('No data')}`;
                  return <span key={n} className={`st-bar st-bar--${lvl}${n < STATUS_DAYS - 45 ? ' st-bar--old' : ''}`} data-tip={tip} title={tip} />;
                })}
              </div>
              <div className="st-svc__foot">
                <span className="st-svc__from">{t('90 days ago')}</span>
                <span className="st-svc__from45">{t('45 days ago')}</span>
                <span>{t('Today')}</span>
              </div>
            </div>
          ))}
          <p className="st-legend">
            <span><i className="st-bar st-bar--ok" /> {t('Operational')}</span>
            <span><i className="st-bar st-bar--slow" /> {t('Slow or short outage')}</span>
            <span><i className="st-bar st-bar--down" /> {t('Down')}</span>
            <span><i className="st-bar st-bar--none" /> {t('No data')}</span>
          </p>
        </section>
      )}

      <section className="st-sec">
        <h2>{t('Past incidents')}</h2>
        {past.length === 0 ? (
          <EmptyState icon={<Icon name="check" size={28} />} title={t('No incidents reported')}
            text={t('There have been no reported incidents in the last 90 days.')} />
        ) : (
          <div className="st-days">
            {[...new Set(past.map((i) => i.startedAt.slice(0, 10)))].map((d) => (
              <div key={d} className="st-day">
                <h3 className="st-day__date">{dayLong(d)}</h3>
                {past.filter((i) => i.startedAt.slice(0, 10) === d).map(card)}
              </div>
            ))}
          </div>
        )}
      </section>

      <p className="st-help">
        {t('Something not working for you?')}{' '}
        {support
          ? <a className="link-under" href={support} target="_blank" rel="noreferrer">{t('Tell us')}</a>
          : <Link className="link-under" href={lp('/faq')}>{t('Help and FAQ')}</Link>}
      </p>
    </div>
  );
}
