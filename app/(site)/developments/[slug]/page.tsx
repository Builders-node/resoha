import type { Metadata } from 'next';
import Link from 'next/link';
import DevPaymentCalc from '@/components/DevPaymentCalc';
import DevInfoVote from '@/components/DevInfoVote';
import dynamic from 'next/dynamic';
import DevelopmentBuildings from '@/components/DevelopmentBuildings';
import DevelopmentChess from '@/components/DevelopmentChess';
import DevelopmentSalesOffice from '@/components/DevelopmentSalesOffice';
import DevelopmentShell from '@/components/DevelopmentShell';
import DevelopmentUnits from '@/components/DevelopmentUnits';
import Gallery from '@/components/Gallery';
import Icon from '@/components/Icon';
import { FeatureGrid, developmentFeatures } from '@/components/DevelopmentFeatures';
import { ProgressPhotos } from '@/components/DevelopmentProgress';
import { trackAfterResponse } from '@/lib/track';
import { trackPromo } from '@/lib/promo';
import { developmentContext, developmentMetadata } from '@/lib/developmentPage';
import { RESIDENT_GUIDES } from '@/lib/content/residentGuides';
import { fmtDay, fmtMonth, stageGroup, stageLabel, toM2 } from '@/lib/units';
import { newsPath } from '@/lib/newsUrl';
import StageTrack from '@/components/StageTrack';
import { DEAL_LABELS, fmtNumber } from '@/lib/format';
import { getLang, getLp } from '@/lib/i18n/server';
import { makeT } from '@/lib/i18n';
import { getMoney } from '@/lib/currencyServer';
import { developerVip, getDeveloper } from '@/lib/db';
import { loadRecommended } from '@/lib/devHub';
import { offerLive } from '@/lib/types';
import Photo from '@/components/Photo';
import JsonLd from '@/components/JsonLd';
import { developmentLd, graph } from '@/lib/seo';

const MapView = dynamic(() => import('@/components/MapView'));

/** Рядки умов оплати; «10% reservation deposit» стає кроком із відсотком, решта лишається текстом */
function paymentSteps(text: string) {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  const pct: { pct: number; label: string }[] = [];
  const other: string[] = [];
  for (const l of lines) {
    // «10% on signing» або «On signing: 10%»
    const a = l.match(/^(\d{1,3}(?:[.,]\d+)?)\s*%\s*[-–—:]?\s*(.*)$/);
    const b = a ? null : l.match(/^(.*?)[\s:–—-]+(\d{1,3}(?:[.,]\d+)?)\s*%$/);
    const [num, label] = a ? [a[1], a[2]] : b ? [b[2], b[1]] : ['', ''];
    const n = Number(num.replace(',', '.'));
    if (num && n > 0 && n <= 100) pct.push({ pct: n, label: (label.trim() || l).replace(/^./, (c) => c.toUpperCase()) });
    else other.push(l);
  }
  return { lines, pct, other };
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  return developmentMetadata((await params).slug);
}

export default async function DevelopmentPage({ params, searchParams }: {
  params: Promise<{ slug: string }>; searchParams: Promise<{ utm_source?: string }>;
}) {
  const { slug } = await params;
  const ctx = await developmentContext(slug);
  const { dev, units, buildings, docs, progress, news, base, from } = ctx;
  const [lang, lp, money, company, recommended] = await Promise.all([
    getLang(), getLp(), getMoney(), dev.developerId ? getDeveloper(dev.developerId) : Promise.resolve(null),
    // «Recommended on other projects» (0084): платні ЖК інших забудовників
    loadRecommended(dev.id),
  ]);
  const t = makeT(lang);
  // колір бренду показуємо лише поки сторінка забудовника VIP (0090)
  const brandColor = company?.brandColor && (await developerVip(company.id)) ? company.brandColor : undefined;
  await trackAfterResponse({ developmentId: dev.id }, 'dev_view', { utm: (await searchParams).utm_source });
  await trackPromo('development', [{ id: dev.id, featured: dev.featured, promo: dev.promoFlags }], 'click');

  const beds = units.map((u) => u.beds);
  const types = units.length
    ? [...new Set([Math.min(...beds), Math.max(...beds)])].map((b) => (b ? t('{n} bd', { n: b }) : t('Studio'))).join(' – ')
    : '—';
  const sizes = units.filter((u) => u.sqft > 0).map((u) => u.sqft);
  const chessGroups = [
    ...buildings.map((b) => ({ id: b.id, name: b.name, units: units.filter((u) => u.buildingId === b.id) })),
    { id: '', name: t('Other units'), units: units.filter((u) => !u.buildingId || !buildings.some((b) => b.id === u.buildingId)) },
  ].filter((g) => g.units.some((u) => u.floor !== null));
  const chessDeals = (['sale', 'rent'] as const)
    .map((deal) => ({
      deal,
      groups: chessGroups
        .map((g) => ({ ...g, units: g.units.filter((u) => u.deal === deal) }))
        .filter((g) => g.units.some((u) => u.floor !== null)),
    }))
    .filter((d) => d.groups.length);
  // характеристики будинку: показуємо лише заповнене
  const facts = developmentFeatures(dev, buildings, units, money);
  const latest = progress.find((p) => p.photos.length);

  return (
    <DevelopmentShell ctx={ctx} active="overview" top={(
      <div className="gallery-wrap page-top">
        <Gallery photos={dev.photos} title={dev.name} />
      </div>
    )}>
      {/* ЖК для пошуковиків: ApartmentComplex і діапазон цін квартир */}
      <JsonLd data={graph(developmentLd(dev, units))} />
      <div className="specs" style={{ marginTop: 0 }}>
        <div className="spec"><span className="muted small">{t('Units')}</span><b>{units.length || '—'}</b></div>
        <div className="spec"><span className="muted small">{t('Types')}</span><b>{types}</b></div>
        <div className="spec"><span className="muted small">{t('Sizes')}</span>
          <b>{sizes.length ? `${Math.round(toM2(Math.min(...sizes)))} – ${Math.round(toM2(Math.max(...sizes)))} m²` : '—'}</b>
          {sizes.length > 0 && <span className="muted small">{fmtNumber(Math.min(...sizes))} – {fmtNumber(Math.max(...sizes))} ft²</span>}</div>
        {/* стадія ЖК: здано чи ще будується, і термін здачі під нею (0078) */}
        <div className="spec"><span className="muted small">{t('Construction')}</span>
          <b>{t(stageLabel(dev.stage))}{dev.progress !== null && stageGroup(dev.stage) === 'building' ? ` · ${dev.progress}%` : ''}</b>
          {dev.completion && <span className="muted small">{t(stageGroup(dev.stage) === 'ready' ? 'Delivered' : 'Completion')} {dev.completion}</span>}
          <StageTrack stage={dev.stage} label={t(stageLabel(dev.stage))} light /></div>
      </div>

      {/* спецпропозиція забудовника (0084): мʼяка оранжева плашка під цифрами */}
      {offerLive(dev.offer) && (
        <div className="dev-offer">
          <span className="dev-offer__ico"><Icon name="tag" size={20} /></span>
          <div>
            <b>{dev.offer.title}</b>
            {dev.offer.text && <p className="small">{dev.offer.text}</p>}
            {dev.offer.until && <span className="tiny">{t('Valid until {date}', { date: fmtDay(dev.offer.until, lang) })}</span>}
          </div>
          <a className="btn btn--primary btn--sm" href="#contact">{t('Ask about the offer')}</a>
        </div>
      )}

      <section className="dev" id="units">
        <div className="dev__head">
          <h2 className="dev__title">{t('Units & prices')}</h2>
          {units.length > 0 && <Link className="dev__more" href={`${base}/layouts`}>{t('Layouts')} →</Link>}
        </div>
        <DevelopmentUnits units={units}
          buildings={buildings.length > 1 ? Object.fromEntries(buildings.map((b) => [b.id, b.name])) : undefined} developer={dev.developer} developerHref={dev.developerId ? `/developers/${company?.slug ?? dev.developerId}` : undefined} developerVerified={!!company?.verified} developerLogo={company?.logo || undefined} brandColor={brandColor} completion={dev.completion} sales={dev.sales}
          contactHref="#contact" />
        {units.length > 0 && <DevInfoVote developmentId={dev.id} />}
        <ul className="dev__facts">
          {dev.website && (
            <li><a href={dev.website} target="_blank" rel="noopener noreferrer nofollow">
              {dev.website.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')}</a></li>
          )}
        </ul>
        <p className="tiny muted" style={{ marginTop: 8 }}>
          {t('Prices from the developer’s price list — ask the agent which units are still open.')}
        </p>
        {/* PDF для покупця: прайс одним аркушем і повний буклет ЖК */}
        <div className="ptools">
          {units.length > 0 && (
            <a className="ptools__btn" href={`${base}/price-list`} target="_blank" rel="noreferrer">
              <Icon name="download" size={16} /> {t('Price list (PDF)')}
            </a>
          )}
          <a className="ptools__btn" href={`${base}/booklet`} target="_blank" rel="noreferrer">
            <Icon name="download" size={16} /> {t('Booklet (PDF)')}
          </a>
        </div>
      </section>

      {buildings.length > 0 && (
        <section className="dev" id="buildings">
          <div className="dev__head">
            <h2 className="dev__title">{t(buildings.length > 1 ? 'Buildings' : 'Construction status')}</h2>
            <Link className="dev__more" href={`${base}/construction`}>{t('Construction progress')} →</Link>
          </div>
          <DevelopmentBuildings buildings={buildings} units={units} devName={dev.name} fallbackPhoto={dev.photos[0] ?? ''} base={base} />
        </section>
      )}

      {/* продаж і оренда — окремі шахматки, щоб ціни $126K і $1,000/mo не змішувались */}
      {chessDeals.map(({ deal, groups }, i) => (
        <section key={deal} className="dev" id={i ? `floors-${deal}` : 'floors'}>
          <h2 className="dev__title">{t('Availability by floor')} <span className="dev__title-tag">{t(DEAL_LABELS[deal])}</span></h2>
          {/* у кожного дому своя шахматка; квартири без дому — окремим блоком наприкінці */}
          {groups.map((g) => (
            <div key={g.id} id={g.id && !i ? `bld-${g.id}` : undefined} className="chess-group">
              {groups.length > 1 && <h3 className="chess-group__title">{g.name}</h3>}
              <DevelopmentChess units={g.units} />
            </div>
          ))}
        </section>
      ))}

      {(facts.length > 0 || dev.amenities.length > 0) && (
        <section className="dev" id="features">
          <h2 className="dev__title">{t('Project features')}</h2>
          <p className="small muted" style={{ margin: '-6px 0 16px' }}>{t('As stated by the developer.')}</p>
          <FeatureGrid items={facts} />
          {dev.amenities.length > 0 && (
            <ul className="dev__facts" style={{ marginTop: 16 }}>{dev.amenities.map((a) => <li key={a}>{t(a)}</li>)}</ul>
          )}
        </section>
      )}

      {latest && (
        <section className="dev">
          <div className="dev__head">
            <h2 className="dev__title">{t('Construction progress')}</h2>
            <Link className="dev__more" href={`${base}/construction`}>{t('All updates')} →</Link>
          </div>
          <p className="small muted" style={{ margin: '-6px 0 12px' }}>
            {fmtMonth(latest.month, lang)}{latest.buildingId && buildings.length > 1 ? ` · ${buildings.find((b) => b.id === latest.buildingId)?.name ?? ''}` : ''}
          </p>
          <ProgressPhotos photos={latest.photos} max={4} title={`${dev.name}, ${fmtMonth(latest.month, lang)}`} />
        </section>
      )}

      {(dev.video || dev.tour) && (
        <section className="dev">
          <Link className="dteaser" href={`${base}/tour`}>
            <Icon name={dev.tour ? 'orbit' : 'play'} size={28} />
            <span><b>{t(dev.tour ? 'Video & 360° tour' : 'Video')}</b><span className="small muted">{t('Walk around {name} without leaving home', { name: dev.name })}</span></span>
            <Icon name="arrowRight" size={20} />
          </Link>
        </section>
      )}

      {RESIDENT_GUIDES[dev.slug] && (
        <section className="dev">
          <Link className="dteaser" href={`${base}/guide`}>
            <Icon name="key" size={28} />
            <span><b>{t('Resident guide')}</b><span className="small muted">{t('Amenities and hours, the front desk, community and what is nearby')}</span></span>
            <Icon name="arrowRight" size={20} />
          </Link>
        </section>
      )}

      {(dev.payment || dev.finance.downPct !== null || dev.finance.months !== null || dev.finance.banks.length > 0) && (
        <section className="dev" id="financing">
          <h2 className="dev__title">{t('Financing')}</h2>
          {/* «Умови фінансування» як у LUN: що є і чого немає — трьома картками */}
          <ul className="fin-cards">
            {(() => {
              const f = dev.finance;
              const plan = f.months !== null || f.downPct !== null || !!dev.payment;
              const bits = [
                f.months ? t('{n} months', { n: f.months }) : '',
                f.downPct !== null ? t('down payment from {n}%', { n: f.downPct }) : '',
                f.rate === 0 ? t('interest-free') : f.rate ? t('{n}% a year', { n: f.rate }) : '',
              ].filter(Boolean).join(' · ');
              return (
                <>
                  <li className={plan ? 'is-on' : undefined}>
                    <b>{t('Payment plan from the developer')}</b>
                    <span className="small muted">{plan ? bits || t('Available — see the steps below') : t('Not available')}</span>
                  </li>
                  <li className={f.banks.length ? 'is-on' : undefined}>
                    <b>{t('Bank mortgage')}</b>
                    <span className="small muted">{f.banks.length ? f.banks.join(', ') : t('No partner banks named')}</span>
                  </li>
                  {offerLive(dev.offer) && (
                    <li className="is-on">
                      <b>{dev.offer.title}</b>
                      <span className="small muted">{dev.offer.until ? t('Valid until {date}', { date: fmtDay(dev.offer.until, lang) }) : t('Special offer')}</span>
                    </li>
                  )}
                </>
              );
            })()}
          </ul>
          {(dev.payment || dev.finance.downPct !== null || dev.finance.months !== null) && <h3 className="dev__sub">{t('Payment plan')}</h3>}
          {(dev.finance.downPct !== null || dev.finance.months !== null) && (
            <DevPaymentCalc finance={dev.finance}
              prices={units.filter((u) => u.deal === 'sale' && (u.status === 'available' || u.status === 'reserved')).map((u) => u.price)} />
          )}
          {dev.payment && (() => {
            const plan = paymentSteps(dev.payment);
            // кроки з відсотками — таблицею з сумами для найдешевшої квартири; решту — списком як є
            if (plan.pct.length >= 2 && from) {
              return (
                <>
                  <table className="dev__plan">
                    <thead><tr><th>{t('Step')}</th><th>%</th><th>{t('For a unit at {price}', { price: money.amount(from) })}</th></tr></thead>
                    <tbody>
                      {plan.pct.map((st, i) => (
                        <tr key={i}><td>{st.label}</td><td>{st.pct}%</td><td><b>{money.amount(Math.round((from * st.pct) / 100))}</b></td></tr>
                      ))}
                    </tbody>
                  </table>
                  {plan.other.length > 0 && <ul className="dev__pay">{plan.other.map((l, i) => <li key={i}>{l}</li>)}</ul>}
                </>
              );
            }
            return <ol className="dev__pay">{plan.lines.map((l, i) => <li key={i}>{l}</li>)}</ol>;
          })()}
          <p className="tiny muted" style={{ marginTop: 8 }}>{t('Terms come from the developer — confirm the current plan with the agent.')}</p>
        </section>
      )}

      {docs.length > 0 && (
        <section className="dev">
          <div className="dev__head">
            <h2 className="dev__title">{t('Documents')}</h2>
            <Link className="dev__more" href={`${base}/documents`}>{t('All {n}', { n: docs.length })} →</Link>
          </div>
          <ul className="dteaser-list">
            {docs.slice(0, 4).map((d) => (
              <li key={d.id}><Icon name="deed" size={18} /> <span>{d.title}</span>
                {d.verified && <span className="docs__ok tiny"><Icon name="check" size={13} strokeWidth={2.6} /> {t('Checked')}</span>}</li>
            ))}
          </ul>
        </section>
      )}

      {/* підписка на новини — банер «Key updates» унизу сторінки (DevelopmentShell) */}
      {news.length > 0 && (
        <section className="dev">
          <div className="dev__head">
            <h2 className="dev__title">{t('News')}</h2>
            <Link className="dev__more" href={`${base}/news`}>{t('All news')} →</Link>
          </div>
          <ul className="dteaser-list">
            {news.slice(0, 3).map((n) => (
              <li key={n.id}><span className="small muted" style={{ minWidth: 110 }}>{fmtDay(n.publishedOn, lang)}</span>
                <Link href={lp(newsPath(dev.slug, n))}>{n.title}</Link></li>
            ))}
          </ul>
        </section>
      )}

      <DevelopmentSalesOffice ctx={ctx} />

      {dev.text && (
        <>
          <h3 className="prop__h">{t('About {name}', { name: dev.name })}</h3>
          <p className="muted" style={{ marginTop: 8, fontSize: 16, whiteSpace: 'pre-line' }}>{dev.text}</p>
        </>
      )}

      {recommended.length > 0 && (
        <section className="dev">
          <div className="dev__head">
            <h2 className="dev__title">{t('Recommended developments')}</h2>
            <span className="tiny muted">{t('Sponsored')}</span>
          </div>
          <div className="grid grid--3 grid--rail">
            {recommended.map((r) => (
              <Link key={r.id} className="ov ov--wide" href={lp(`/developments/${r.slug}`)}>
                <Photo src={r.photo} alt={r.name} />
                {r.offer && <div className="card__badges"><span className="badge badge--accent"><Icon name="tag" size={12} /> {r.offer}</span></div>}
                <div className="ov__b">
                  {r.developer && <div className="ov__agency">{r.developer}</div>}
                  <div className="ov__title">{r.name}</div>
                  <div className="ov__meta">{[r.neighborhood, r.completion].filter(Boolean).join(' · ')}</div>
                  {r.from && <div className="ov__price">{t('From {price}', { price: r.from })}</div>}
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      <h3 className="prop__h">{t('Location')}</h3>
      <div id="miniMap">
        <MapView items={[{ id: dev.id, lat: dev.lat, lng: dev.lng, price: from ?? 0, deal: 'sale' }]}
          center={[dev.lat, dev.lng]} detail layer />
      </div>
    </DevelopmentShell>
  );
}
