import { cache } from 'react';
import type { Metadata } from 'next';
import { localized } from '@/lib/seoMeta';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import BackButton from '@/components/BackButton';
import Icon from '@/components/Icon';
import VerifiedBadge from '@/components/VerifiedBadge';
import ListingCard from '@/components/ListingCard';
import { agencyMembers, getAgency, getFavorites, queryListings } from '@/lib/db';
import { trackPromo } from '@/lib/promo';
import { fmtNumber, nListings } from '@/lib/format';
import { getSession } from '@/lib/session';
import { getLang, getLp, getT } from '@/lib/i18n/server';
import { makeT } from '@/lib/i18n';
import { SITE_NAME } from '@/lib/site';
import Avatar from '@/components/Avatar';
import { getMoney } from '@/lib/currencyServer';
import JsonLd from '@/components/JsonLd';
import { agencyLd, breadcrumbLd, graph } from '@/lib/seo';

const loadAgency = cache(getAgency);

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const a = await loadAgency(id);
  if (!a) return { title: `Agency not found — ${SITE_NAME}` };
  return localized(`/agency/${a.id}`, {
    title: `${a.name} — ${(await getT())('real estate agency on Roatán')} | ${SITE_NAME}`,
  });
}

export default async function AgencyPage({ params }: { params: Promise<{ id: string }> }) {
  const lp = await getLp();
  const { id } = await params;
  const agency = await loadAgency(id);
  if (!agency) notFound();

  const [team, listings, session, lang] = await Promise.all([
    agencyMembers(agency.id),
    queryListings({ agencyId: agency.id, sort: 'new' }),
    getSession(),
    getLang(),
  ]);
  const t = makeT(lang);
  const money = await getMoney();
  // перехід на сторінку просунутої агенції; getAgency позначку не читає, тож фільтрує сама база
  await trackPromo('agency', [{ id: agency.id, featured: true }], 'click');
  const favIds = session ? await getFavorites(session.id) : [];

  const cheapest = listings.filter((l) => l.deal === 'sale').sort((a, b) => a.price - b.price)[0];
  const views = listings.reduce((s, l) => s + l.views, 0);
  const areas = [...new Set(listings.map((l) => l.neighborhood))];
  const about = agency.about || t('Roatán real-estate agency on Hogarli.');
  // крихти як у підвалі сторінки
  const crumbs = [
    { name: t('Home'), path: '/' },
    { name: t('Agencies'), path: '/listings?deal=sale' },
    { name: agency.name, path: `/agency/${agency.id}` },
  ];

  return (
    <div className="wrap">
      <JsonLd data={graph(agencyLd(agency, team, areas, about), breadcrumbLd(crumbs))} />
      <div className="crumbs small muted"><BackButton variant="inline" fallback="/" /></div>

      <header className="org" style={{ background: agency.brand }}>
        <div className="org__mono">{agency.name.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase()}</div>
        <div>
          <h1 className="with-ico">
            {agency.name}
            {agency.verified && <VerifiedBadge label={t('Verified agency: company documents checked by Hogarli')} />}
          </h1>
          <p className="org__about">{about}</p>
          <div className="org__contacts">
            {agency.phone && <a href={`tel:${agency.phone.replace(/[^+\d]/g, '')}`}><Icon name="phone" size={16} /> {agency.phone}</a>}
            {agency.email && <a href={`mailto:${agency.email}`}><Icon name="inbox" size={16} /> {agency.email}</a>}
            {agency.phone && (
              <a href={`https://wa.me/${agency.phone.replace(/[^\d]/g, '')}`} target="_blank" rel="noreferrer">
                <Icon name="chat" size={16} /> WhatsApp
              </a>
            )}
          </div>
        </div>
      </header>

      <div className="stats" style={{ marginTop: 24 }}>
        <div className="stat"><span className="muted small">{t('Listings')}</span><b>{listings.length}</b></div>
        <div className="stat"><span className="muted small">{t('Agents')}</span><b>{team.length}</b></div>
        <div className="stat"><span className="muted small">{t('Areas covered')}</span><b>{areas.length}</b></div>
        <div className="stat">
          <span className="muted small">{cheapest ? t('From') : t('Views')}</span>
          <b>{cheapest ? money.amount(cheapest.price) : fmtNumber(views)}</b>
        </div>
      </div>

      <section className="section" style={{ paddingTop: 32 }}>
        <div className="section__head"><h2>{t('The team')}</h2></div>
        <div className="grid grid--4">
          {team.map((m) => (
            <Link key={m.id} className="person" href={lp(`/agents/${m.id}`)}>
              <Avatar src={m.avatar} name={m.name} />
              <div>
                <div className="person__name with-ico">
                  {m.name}
                  {m.verified && <Icon name="verified" size={15} className="ico ico--verified" />}
                </div>
                <div className="muted small">{m.isOwner ? t('Owner') : t('Agent')}{m.experience ? ` · ${t('{n} yrs of experience', { n: m.experience })}` : ''}</div>
                {m.languages.length > 0 && <div className="tiny muted">{t('Speaks {langs}', { langs: m.languages.join(', ') })}</div>}
              </div>
            </Link>
          ))}
        </div>
      </section>

      <section className="section" style={{ paddingTop: 0 }}>
        <div className="section__head">
          <h2>{nListings(listings.length, lang)}</h2>
          <Link className="btn btn--primary" href={lp(`/listings?agencyId=${agency.id}`)}>
            {t('Open in search')} <Icon name="arrowRight" size={18} />
          </Link>
        </div>
        {listings.length === 0 ? (
          <div className="empty"><div className="empty__ico"><Icon name="home" size={40} /></div>{t('Nothing listed right now')}</div>
        ) : (
          <div className="grid grid--4">
            {listings.slice(0, 8).map((l) => (
              <ListingCard key={l.id} listing={l} isFav={favIds.includes(l.id)} />
            ))}
          </div>
        )}
      </section>

      <div className="crumbs crumbs--foot small muted">
        <Link href={lp('/')}>{t('Home')}</Link> · <Link href={lp('/listings?deal=sale')}>{t('Agencies')}</Link> · {agency.name}
      </div>
    </div>
  );
}
