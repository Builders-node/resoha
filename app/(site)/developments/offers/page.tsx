import type { Metadata } from 'next';
import Link from 'next/link';
import { localized } from '@/lib/seoMeta';
import EmptyState from '@/components/EmptyState';
import Icon from '@/components/Icon';
import Photo from '@/components/Photo';
import { loadOffers } from '@/lib/devHub';
import { getLang, getLp, getT } from '@/lib/i18n/server';
import { fmtDay } from '@/lib/units';
import { SITE_NAME } from '@/lib/site';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return localized('/developments/offers', {
    title: `${t('Developer offers in Honduras')} | ${SITE_NAME}`,
    description: t('Discounts, payment plans and bonuses from developers of new projects in Roatán, San Pedro Sula and Tegucigalpa, in one place.'),
  });
}

/**
 * Вітрина спецпропозицій забудовників (0084). Пропозицію забудовник пише сам у редакторі ЖК —
 * вона тут безкоштовно; оплачений «Special offer» ставить її першою з позначкою Sponsored.
 */
export default async function DeveloperOffersPage() {
  const [items, t, lp, lang] = await Promise.all([loadOffers(), getT(), getLp(), getLang()]);
  return (
    <div className="wrap page">
      <h1 className="page-title">{t('Developer offers')}</h1>
      <p className="list-sub">
        {t('Discounts, payment plans and bonuses straight from the developers. Ask the sales team before the offer ends.')}{' '}
        <Link className="link-accent" href={lp('/developments')}>{t('All new developments')}</Link>
      </p>
      {items.length === 0 ? (
        <EmptyState icon={<Icon name="tag" size={28} />} title={t('No offers right now')}
          text={t('Developers add offers to their projects from time to time. Browse the projects in the meantime.')}>
          <Link className="btn" href={lp('/developments')}>{t('Browse developments')}</Link>
        </EmptyState>
      ) : (
        <div className="grid grid--3 offers">
          {items.map((d) => (
            <Link key={d.id} className="offer-card" href={lp(`/developments/${d.slug}`)}>
              <div className="offer-card__ph">
                <Photo src={d.photo} alt={d.name} />
                {d.offerPromo && <span className="badge card__badges">{t('Sponsored')}</span>}
              </div>
              <div className="offer-card__b">
                <span className="pill pill--warn with-ico"><Icon name="tag" size={16} /> {d.offer}</span>
                {d.offerText && <p className="small muted">{d.offerText}</p>}
                <b>{d.name}</b>
                <span className="small muted">{[d.developer, d.neighborhood, d.city].filter(Boolean).join(' · ')}</span>
                <span className="offer-card__foot small">
                  {d.from ? t('From {price}', { price: d.from }) : ''}
                  {d.offerUntil && <span className="muted">{t('Until {date}', { date: fmtDay(d.offerUntil, lang) })}</span>}
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
