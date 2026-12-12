import type { Metadata } from 'next';
import { brandOnWhiteText, brandVars } from '@/lib/brandColor';
import { localized, metaDescription } from '@/lib/seoMeta';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import Icon from '@/components/Icon';
import VerifiedBadge from '@/components/VerifiedBadge';
import Photo from '@/components/Photo';
import DeveloperContactTiles from '@/components/DeveloperContactTiles';
import DeveloperMap from '@/components/DeveloperMap';
import type { Pin } from '@/components/MapView';
import EmptyState from '@/components/EmptyState';
import {
  developerVip, getDeveloper, listBuildingsFor, listDevelopers, listDevelopments, listNewsFor, queryListings,
} from '@/lib/db';
import { developerStats } from '@/lib/developerStats';
import { deliveryLog, summarize, trackItems } from '@/lib/trackRecord';
import { getMoney } from '@/lib/currencyServer';
import { SITE_NAME } from '@/lib/site';
import { fmtDay, fromPrice, groupUnits, salesLabel } from '@/lib/units';
import { newsPath } from '@/lib/newsUrl';
import { getLang, getLp, getT } from '@/lib/i18n/server';
import { offerLive, type Development } from '@/lib/types';
import JsonLd from '@/components/JsonLd';
import { developerLd, graph } from '@/lib/seo';

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ city?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const dev = await getDeveloper((await params).slug);
  if (!dev) return {};
  const [t, lang] = await Promise.all([getT(), getLang()]);
  // «про компанію» в базі англійською — на /es шаблон, а не англійський текст
  const about = lang === 'en' ? (dev.about ?? '').trim() : '';
  // без жодного ЖК сторінка тонка — noindex, доки не з'явиться перший проєкт (так само й у карті сайту)
  const projects = await listDevelopments({ developerId: dev.id });
  return localized(`/developers/${dev.slug}`, {
    title: `${dev.name} — ${t('developer in Honduras')} | ${SITE_NAME}`,
    description: metaDescription(about.length >= 70 ? about
      : t('Developments by {name} in Honduras: projects, available apartments and contacts.', { name: dev.name })),
    ...(projects.length ? {} : { robots: { index: false, follow: true } }),
  });
}

/** Бейдж на фото ЖК, як у LUN: «Down payment from 10%», спецпропозиція або стан продажів */
function projectBadge(p: Development, t: (k: string, v?: Record<string, string | number>) => string) {
  if (p.sales === 'closed') return t('Sold out');
  if (offerLive(p.offer)) return p.offer.title;
  if (p.finance.downPct !== null && p.finance.downPct > 0) return t('Down payment from {n}%', { n: p.finance.downPct });
  return t(salesLabel(p.sales));
}

/**
 * Сторінка забудовника за LUN. Два рівні:
 * — звичайна: назва, логотип, цифри «будується / здано / рік», плитки контактів, ЖК і «Ще забудовники»;
 * — VIP (Proyecto Pro, Hogarli Ventas або рішення адміна, міграція 0087): шапка на обкладинці з круглим
 *   логотипом і великими цифрами, картка бренду з гаслом і текстом, новини всіх ЖК забудовника.
 * Внизу обох — «About {name}»: зведення з цифрами й ціни за кількістю спалень (для пошуковиків і покупця).
 */
export default async function DeveloperPage({ params, searchParams }: Props) {
  const [lp, lang] = await Promise.all([getLp(), getLang()]);
  const dev = await getDeveloper((await params).slug);
  if (!dev) notFound();
  const { city } = await searchParams;
  const [t, money, vip, all, everyone] = await Promise.all([
    getT(), getMoney(), developerVip(dev.id), listDevelopments(), listDevelopers(),
  ]);
  const projects = all.filter((p) => p.developerId === dev.id);
  const [units, buildings, news] = await Promise.all([
    Promise.all(projects.map((p) => queryListings({ developmentId: p.id }))),
    listBuildingsFor(all.filter((p) => p.developerId).map((p) => p.id)),
    vip ? listNewsFor(projects.map((p) => p.id), 6) : Promise.resolve([]),
  ]);
  // Developer Track Record (0110): вчасно / із запізненням / дату перенесли
  const track = summarize(trackItems(await deliveryLog(projects.map((p) => p.id))));
  const trackDue = track.onTime + track.late + track.overdue;
  const stats = developerStats(projects, buildings);

  // міста — чипи-фільтри над ЖК, коли їх кілька («All · Roatán · Tegucigalpa»)
  const cities = [...new Set(projects.map((p) => p.island).filter(Boolean))].sort();
  const shown = projects
    .map((p, i) => ({ p, u: units[i] }))
    .filter(({ p }) => !city || p.island === city)
    // продані — у кінці, як у LUN
    .sort((a, b) => Number(a.p.sales === 'closed') - Number(b.p.sales === 'closed'));
  const byId = new Map(projects.map((p) => [p.id, p]));

  // карта: усі ЖК з координатами; відділ продажів — у картці піна (своїх координат у нього немає)
  const pins: Pin[] = projects.map((p, i) => ({ p, from: fromPrice(units[i].filter((x) => x.deal === 'sale')) }))
    .filter(({ p }) => p.lat && p.lng)
    .map(({ p, from }) => ({
      id: p.id, lat: p.lat, lng: p.lng, price: 0, deal: 'sale' as const, label: p.name,
      card: {
        href: `/developments/${p.slug}`,
        title: p.name,
        meta: p.office ? `${t('Sales office')}: ${p.office}` : [p.neighborhood, p.island].filter(Boolean).join(' · '),
        price: p.sales !== 'closed' && from !== null ? t('From {price}', { price: money.amount(from) }) : '',
        photo: p.photos[0],
        badge: projectBadge(p, t),
      },
    }));

  // «Ще забудовники»: у кого є ЖК; фото — обкладинка або перше фото їхнього ЖК
  const others = everyone.filter((d) => d.id !== dev.id).map((d) => {
    const own = all.filter((p) => p.developerId === d.id);
    return { d, own, s: developerStats(own, buildings), photo: d.cover || own.find((p) => p.photos[0])?.photos[0] || '' };
  }).filter((x) => x.own.length).sort((a, b) => b.s.delivered + b.s.building - (a.s.delivered + a.s.building));

  // зведення для «About»: ціни за спальнями з усіх ЖК, розстрочка й банки
  const sale = units.flat().filter((u) => u.deal === 'sale');
  const groups = groupUnits(sale).filter((g) => g.from > 0);
  const withPlan = projects.filter((p) => p.finance.months || p.payment).length;
  const withBanks = projects.filter((p) => p.finance.banks.length).length;
  const ready = projects.filter((p) => p.sales === 'closed' || p.stage === 'delivered');
  const groupName = (beds: number) => t(beds === 0 ? 'Studios' : beds === 1 ? '1 bedroom' : '{n} bedrooms', { n: beds });

  const statItems = [
    { n: stats.building, label: t(stats.building === 1 ? 'building under construction' : 'buildings under construction'),
      sub: stats.buildingIn ? t(stats.buildingIn === 1 ? 'in 1 development' : 'in {n} developments', { n: stats.buildingIn }) : '', icon: 'crane' },
    { n: stats.delivered, label: t(stats.delivered === 1 ? 'building delivered' : 'buildings delivered'),
      sub: stats.deliveredIn ? t(stats.deliveredIn === 1 ? 'in 1 development' : 'in {n} developments', { n: stats.deliveredIn }) : '', icon: 'building' },
    ...(dev.founded ? [{ n: dev.founded, label: t('founded'), sub: '', icon: 'calendar' }] : []),
  ];

  // колір бренду (0090) заливає шапку без обкладинки — лише темний, щоб білий текст шапки читався
  const heroBrand = vip && !dev.cover && dev.brandColor && brandOnWhiteText(dev.brandColor) ? dev.brandColor : '';
  const tiles = <DeveloperContactTiles website={dev.website} phone={dev.phone} email={dev.email} socials={dev.socials} hero={vip && !!dev.cover} />;

  return (
    <div className="wrap devp">
      <JsonLd data={graph(...developerLd(dev, projects))} />

      {vip ? (
        <header className={`devp-hero${dev.cover ? ' devp-hero--photo' : ''}${heroBrand ? ' devp-hero--brand' : ''}`}
          style={heroBrand ? brandVars(heroBrand) : undefined}>
          {dev.cover && <Photo className="devp-hero__bg" src={dev.cover} alt="" label="" eager sizes="100vw" />}
          <div className="devp-hero__in">
            <Photo className="devp-hero__logo" src={dev.logo} alt={dev.name} label="" eager />
            <h1 className="devp-hero__title with-ico">
              {dev.name}{dev.verified && <VerifiedBadge label={t('Verified developer: company documents checked by Hogarli')} />}
            </h1>
            {tiles}
            <ul className="devp-hero__stats">
              {dev.founded && <li><b>{dev.founded}</b><span>{t('founded')}</span></li>}
              <li><b>{stats.delivered}</b><span>{t(stats.delivered === 1 ? 'building delivered' : 'buildings delivered')}
                {stats.deliveredIn > 0 && <> {t(stats.deliveredIn === 1 ? 'in 1 development' : 'in {n} developments', { n: stats.deliveredIn })}</>}</span></li>
              <li><b>{stats.building}</b><span>{t(stats.building === 1 ? 'building under construction' : 'buildings under construction')}
                {stats.buildingIn > 0 && <> {t(stats.buildingIn === 1 ? 'in 1 development' : 'in {n} developments', { n: stats.buildingIn })}</>}</span></li>
            </ul>
          </div>
        </header>
      ) : (
        <>
          <h1 className="page-title with-ico devp__h1">
            {dev.name}{dev.verified && <VerifiedBadge label={t('Verified developer: company documents checked by Hogarli')} />}
          </h1>
          <div className="devp-head">
            <div className="devp-head__logo"><Photo src={dev.logo} alt={dev.name} label="" eager /></div>
            <div className="devp-head__main">
              <ul className="devp-stats">
                {statItems.map((s) => (
                  <li key={s.icon} className={s.n ? undefined : 'is-zero'}>
                    <span className="devp-stats__ico"><Icon name={s.icon} size={22} /></span>
                    {s.n ? <span><b>{s.icon === 'calendar' ? s.n : `${s.n} ${s.label}`}</b>
                      <span className="small muted">{s.icon === 'calendar' ? s.label : s.sub}</span></span>
                      : <span className="muted">{t(s.icon === 'building' ? 'No buildings delivered yet' : 'Nothing under construction')}</span>}
                  </li>
                ))}
              </ul>
              {tiles}
            </div>
          </div>
        </>
      )}

      {track.items > 0 && (
        <p className="devp-track">
          <Icon name="clock" size={18} />
          <span>
            <b>{t('Delivery track record')}:</b>{' '}
            {trackDue
              ? t('{n} of {m} buildings delivered on time.', { n: track.onTime, m: trackDue })
              : t('{n} buildings tracked, no deadline has passed yet.', { n: track.items })}
            {track.overdue > 0 && <> <span className="pill pill--bad">{t('{n} overdue', { n: track.overdue })}</span></>}
            {track.moved > 0 && <> <span className="pill pill--warn">{t('Date moved: {n}', { n: track.moved })}</span></>}
            {' '}<Link className="link-under" href={lp('/developers/track-record')}>{t('How we measure')}</Link>
          </span>
        </p>
      )}

      {/* VIP: картка бренду — керівник (як у LUN) або логотип, гасло й перші рядки «про компанію» */}
      {vip && (dev.tagline || dev.about || dev.leader.name) && (
        <section className={`devp-brand${dev.leader.name ? ' devp-brand--leader' : ''}`}>
          {dev.leader.name ? (
            <>
              <Photo className="devp-brand__face" src={dev.leader.photo || dev.logo} alt={dev.leader.name} label="" />
              <div className="devp-brand__name">
                <b className="devp-brand__person">{dev.leader.name}</b>
                <span className="devp-brand__role">
                  {dev.logo && <Photo className="devp-brand__mini" src={dev.logo} alt="" label="" />}
                  <span>{[dev.leader.role, dev.name].filter(Boolean).join(' · ')}</span>
                </span>
                {dev.tagline && <span className="muted">{dev.tagline}</span>}
              </div>
            </>
          ) : (
            <>
              <Photo className="devp-brand__logo" src={dev.logo} alt="" label="" />
              <div className="devp-brand__name">
                <b>{dev.name}</b>
                {dev.tagline && <span className="muted">{dev.tagline}</span>}
              </div>
            </>
          )}
          {dev.about && (
            <div className="devp-brand__text">
              <p>{dev.about.split('\n').find((l) => l.trim())}</p>
              <a className="btn btn--sm" href="#about">{t('Read more')}</a>
            </div>
          )}
        </section>
      )}

      {/* VIP: новини всіх ЖК забудовника */}
      {news.length > 0 && (
        <section className="devp-sec">
          <h2 className="sec-title">{t('News from {name}', { name: dev.name })}</h2>
          <ul className="devp-news">
            {news.map((n) => {
              const p = byId.get(n.developmentId);
              return (
                <li key={n.id}>
                  <Link className="devp-news__item" href={lp(p ? newsPath(p.slug, n) : '/developments')}>
                    <Photo className="devp-news__img" src={n.photo || p?.photos[0] || dev.logo} alt="" label="" />
                    <span className="devp-news__body">
                      <span className="small muted">{fmtDay(n.publishedOn, lang)}{p && ` · ${p.name}`}</span>
                      <b>{n.title}</b>
                    </span>
                    <Icon name="chevron" size={18} />
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section className="devp-sec">
        <h2 className="sec-title">{t(cities.length === 1 ? 'Developments by {name} in {city}' : 'Developments by {name}', { name: dev.name, city: cities[0] ?? '' })}</h2>
        {cities.length > 1 && (
          <div className="chip-row devp-cities">
            <Link className={`chip-btn${!city ? ' is-on' : ''}`} href={lp(`/developers/${dev.slug}`)} scroll={false}>{t('All')}</Link>
            {cities.map((c) => (
              <Link key={c} className={`chip-btn${city === c ? ' is-on' : ''}`} scroll={false}
                href={lp(`/developers/${dev.slug}?city=${encodeURIComponent(c)}`)}>{c}</Link>
            ))}
          </div>
        )}
        {!projects.length ? (
          <EmptyState icon={<Icon name="building" size={28} />} title={t('No developments listed yet.')} text={t('Projects appear here as soon as the developer publishes them.')} />
        ) : (
          <div className="grid grid--4 devp-grid">
            {shown.map(({ p, u }) => {
              const from = fromPrice(u.filter((x) => x.deal === 'sale'));
              return (
                <Link key={p.id} href={lp(`/developments/${p.slug}`)} className={`ov ov--tall${p.sales === 'closed' ? ' is-sold' : ''}`}>
                  <Photo src={p.photos[0]} alt={p.name} />
                  <div className="card__badges">
                    {p.featured && <span className="badge badge--featured"><Icon name="star" size={12} /> {t('Featured')}</span>}
                    <span className="badge">{projectBadge(p, t)}</span>
                  </div>
                  <div className="ov__b">
                    <div className="ov__title">{p.name}</div>
                    <div className="ov__meta">{[p.neighborhood, p.completion].filter(Boolean).join(' · ')}</div>
                    {p.sales !== 'closed' && from !== null && <div className="ov__price">{t('From {price}', { price: money.amount(from) })}</div>}
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      {pins.length > 0 && (
        <section className="devp-sec">
          <h2 className="sec-title">{t('Projects and sales offices of {name} on the map', { name: dev.name })}</h2>
          <DeveloperMap pins={pins} />
        </section>
      )}

      {others.length > 0 && (
        <section className="devp-sec">
          <div className="section__head">
            <h2 className="sec-title">{t('More developers')}</h2>
            <Link className="btn btn--sm" href={lp('/developers')}>{others.length + 1} <Icon name="chevron" size={16} /></Link>
          </div>
          <div className="grid grid--4 grid--rail">
            {others.slice(0, 8).map(({ d, s, photo }) => (
              <Link key={d.id} className="ov ov--area devp-other" href={lp(`/developers/${d.slug}`)}>
                <Photo src={photo} alt={d.name} />
                <div className="devp-other__name">{d.name}</div>
                <div className="ov__b devp-other__nums">
                  <span><b>{s.delivered}</b> {t(s.delivered === 1 ? 'building delivered' : 'buildings delivered')}</span>
                  <span><b>{s.building}</b> {t('under construction')}</span>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* «Про забудовника»: текст компанії й зведення з цифрами */}
      <section className="devp-sec devp-about" id="about">
        <h2 className="sec-title">{t('About {name}', { name: dev.name })}</h2>
        {dev.about && <p className="devp-about__own">{dev.about}</p>}
        <div className="devp-about__grid">
          <div>
            <h3>{t('Projects and construction')}</h3>
            <p>
              {t(projects.length === 1 ? '{name} has 1 development on Hogarli.' : '{name} has {n} developments on Hogarli.', { name: dev.name, n: projects.length })}
              {dev.founded ? ` ${t('The company was founded in {year}.', { year: dev.founded })}` : ''}
              {' '}{t('{d} buildings delivered, {b} under construction and {p} planned.', { d: stats.delivered, b: stats.building, p: stats.planned })}
              {ready.length > 0 && ` ${t('Completed: {list}.', { list: ready.slice(0, 3).map((p) => p.name).join(', ') })}`}
            </p>
            {cities.length > 0 && (
              <ul className="devp-about__list">
                {cities.map((c) => {
                  const n = projects.filter((p) => p.island === c).length;
                  return <li key={c}>{c} — {t(n === 1 ? '1 development' : '{n} developments', { n })}</li>;
                })}
              </ul>
            )}
          </div>
          {groups.length > 0 && (
            <div>
              <h3>{t('Prices and payment')}</h3>
              <ul className="devp-about__list">
                {groups.map((g) => <li key={g.beds}>{groupName(g.beds)} — {t('from {price}', { price: money.amount(g.from) })}</li>)}
              </ul>
              <p className="small muted">
                {withPlan > 0 && t(withPlan === 1 ? 'A payment plan from the developer is offered in 1 development.' : 'A payment plan from the developer is offered in {n} developments.', { n: withPlan })}
                {withBanks > 0 && ` ${t(withBanks === 1 ? 'Bank mortgage with partner banks in 1 development.' : 'Bank mortgage with partner banks in {n} developments.', { n: withBanks })}`}
                {' '}{t('Confirm the terms for a specific unit with the sales office.')}
              </p>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
