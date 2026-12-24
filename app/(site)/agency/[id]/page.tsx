import { cache } from 'react';
import type { Metadata } from 'next';
import { localized } from '@/lib/seoMeta';
import { agencySnippet } from '@/lib/snippet';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import Icon from '@/components/Icon';
import VerifiedBadge from '@/components/VerifiedBadge';
import ListingCard from '@/components/ListingCard';
import EmptyState from '@/components/EmptyState';
import { ScopedFilterChips, ScopedFiltersButton, ScopedFiltersClear } from '@/components/ScopedFilters';
import type { SortKey } from '@/lib/types';
import { EMPTY_FILTERS, countActive, fromParams, toListingQuery, toQuery } from '@/lib/filters';
import { ALL_LISTINGS, agencyMembers, getAgency, getFavorites, queryListings } from '@/lib/db';
import { trackPromo } from '@/lib/promo';
import { fmtNumber, nListings } from '@/lib/format';
import { getSession } from '@/lib/session';
import { getLang, getLp } from '@/lib/i18n/server';
import { makeT } from '@/lib/i18n';
import { SITE_NAME } from '@/lib/site';
import Avatar from '@/components/Avatar';
import { getMoney } from '@/lib/currencyServer';
import JsonLd from '@/components/JsonLd';
import { agencyLd, breadcrumbLd, graph } from '@/lib/seo';
import { listingCity } from '@/lib/listingSeo';
import ClaimListings from '@/components/ClaimListings';
import { claimInfo } from '@/lib/listingClaims';
import { formatPhone, telLink, waLink } from '@/lib/phone';
import { siteLabel } from '@/lib/listingContact';

const loadAgency = cache(getAgency);

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const a = await loadAgency(id);
  if (!a) return { title: `Agency not found — ${SITE_NAME}` };
  const lang = await getLang();
  // той самий сніпет показує превʼю Google у профілі агенції (lib/snippet.ts)
  const s = agencySnippet(a, lang);
  return localized(s.path, { title: s.title, description: s.description }, lang);
}

const PER_PAGE = 24;

export default async function AgencyPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const lp = await getLp();
  const { id } = await params;
  const sp = await searchParams;
  const agency = await loadAgency(id);
  if (!agency) notFound();

  const [team, listings, session, lang, claim] = await Promise.all([
    agencyMembers(agency.id),
    // усі об'єкти агенції, не перші 500: від них лічильники, вкладки й сторінки
    queryListings({ agencyId: agency.id, sort: 'new' }, ALL_LISTINGS),
    getSession(),
    getLang(),
    // импортированная агенция без живого владельца (0116): плашка «Is this your agency?»
    claimInfo(agency.id),
  ]);
  const t = makeT(lang);
  const teamListings = new Map<string, number>();
  listings.forEach((l) => teamListings.set(l.agentId, (teamListings.get(l.agentId) ?? 0) + 1));
  const money = await getMoney();
  // перехід на сторінку просунутої агенції; getAgency позначку не читає, тож фільтрує сама база
  await trackPromo('agency', [{ id: agency.id, featured: true }], 'click');
  const favIds = session ? await getFavorites(session.id) : [];
  // усі об'єкти агенції — тут же, на її сторінці: вкладки «Усі / Продаж / Оренда», фільтри каталогу і сторінки по 24
  const deal = sp.deal === 'sale' || sp.deal === 'rent' ? sp.deal : '';
  // фільтри з адреси (ті самі, що в каталозі); угода — окремо вкладками, тож лічильники вкладок рахуються з фільтрами
  const filters = { ...fromParams(sp), deal: '', agencyId: '', agentId: '', bbox: '' };
  const filtered = countActive(filters) > 0;
  // лише сортування з модалки — теж окремий запит, але «нічого не знайдено» тоді не буває
  const matched = filtered || filters.sort
    ? await queryListings({ ...toListingQuery(new URLSearchParams(toQuery(filters))), agencyId: agency.id, sort: (filters.sort || 'new') as SortKey }, ALL_LISTINGS)
    : listings;
  const filterQs = toQuery({ ...EMPTY_FILTERS, ...filters });
  const shown = deal ? matched.filter((l) => l.deal === deal) : matched;
  const pages = Math.max(1, Math.ceil(shown.length / PER_PAGE));
  const page = Math.min(pages, Math.max(1, Number(sp.page) || 1));
  const pageRows = shown.slice((page - 1) * PER_PAGE, page * PER_PAGE);
  const nSale = matched.filter((l) => l.deal === 'sale').length;
  const nRent = matched.length - nSale;
  const bothDeals = listings.some((l) => l.deal === 'sale') && listings.some((l) => l.deal === 'rent');
  const href = (d: string, p = 1) => {
    const q = new URLSearchParams(filterQs);
    if (d) q.set('deal', d);
    if (p > 1) q.set('page', String(p));
    const qs = q.toString();
    return lp(`/agency/${agency.id}${qs ? `?${qs}` : ''}`) + '#listings';
  };
  const pageNums = Array.from({ length: pages }, (_, i) => i + 1)
    .filter((n) => n === 1 || n === pages || Math.abs(n - page) <= 1);

  const cheapest = listings.filter((l) => l.deal === 'sale').sort((a, b) => a.price - b.price)[0];
  const views = listings.reduce((s, l) => s + l.views, 0);
  // міста, а не райони: у мережі на всю країну районів сотні, і цифра нічого не каже
  const areas = [...new Set(listings.map((l) => listingCity(l)).filter(Boolean))];
  /*
   * Імпортовані оголошення (міграція 0104) знають свого агента й офіс на сайті-джерелі:
   * з них — офіси мережі з агентами й лічильниками. Агентів на Hogarli ще нема, тож
   * це лише імена з кількістю оголошень, без посилань.
   */
  const officeMap = new Map<string, { listings: number; agents: Map<string, number>; cities: Map<string, number> }>();
  for (const l of listings) {
    if (!l.sourceOffice) continue;
    const o = officeMap.get(l.sourceOffice) ?? { listings: 0, agents: new Map(), cities: new Map() };
    o.listings += 1;
    if (l.sourceAgent) o.agents.set(l.sourceAgent, (o.agents.get(l.sourceAgent) ?? 0) + 1);
    const city = listingCity(l);
    if (city) o.cities.set(city, (o.cities.get(city) ?? 0) + 1);
    officeMap.set(l.sourceOffice, o);
  }
  const byCount = <K,>(m: Map<K, number>) => [...m].sort((a, b) => b[1] - a[1]);
  const offices = [...officeMap].map(([name, o]) => ({
    name, listings: o.listings, agents: byCount(o.agents), city: byCount(o.cities)[0]?.[0] ?? '',
  })).sort((a, b) => b.listings - a.listings);
  const about = agency.about || t('Roatán real-estate agency on Hogarli.');
  // крихти як у підвалі сторінки
  const crumbs = [
    { name: t('Home'), path: '/' },
    { name: t('Agencies'), path: '/for-sale' },
    { name: agency.name, path: `/agency/${agency.id}` },
  ];

  return (
    <div className="wrap">
      <JsonLd data={graph(agencyLd(agency, team, areas, about), breadcrumbLd(crumbs))} />

      <header className="org" style={{ background: agency.brand }}>
        <div className="org__mono">{agency.name.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase()}</div>
        <div>
          <h1 className="with-ico">
            {agency.name}
            {agency.verified && <VerifiedBadge label={t('Verified agency: company documents checked by Hogarli')} />}
          </h1>
          <p className="org__about">{about}</p>
          <div className="org__contacts">
            {agency.phone && <a href={telLink(agency.phone)}><Icon name="phone" size={16} /> {formatPhone(agency.phone)}</a>}
            {agency.email && <a href={`mailto:${agency.email}`}><Icon name="inbox" size={16} /> {agency.email}</a>}
            {waLink(agency.whatsapp || agency.phone) && (
              <a href={waLink(agency.whatsapp || agency.phone)} target="_blank" rel="noreferrer">
                <Icon name="chat" size={16} /> WhatsApp
              </a>
            )}
            {agency.website && (
              <a href={agency.website} target="_blank" rel="noopener noreferrer nofollow">
                <Icon name="globe" size={16} /> {siteLabel(agency.website)}
              </a>
            )}
          </div>
        </div>
      </header>

      {claim && <ClaimListings agencyId={agency.id} info={claim} />}

      <div className="stats" style={{ marginTop: 24 }}>
        <div className="stat"><span className="muted small">{t('Listings')}</span><b>{listings.length}</b></div>
        <div className="stat"><span className="muted small">{t('Agents')}</span><b>{team.length}</b></div>
        <div className="stat"><span className="muted small">{areas.length === 1 ? t('City') : t('Cities')}</span><b>{areas.length}</b></div>
        <div className="stat">
          <span className="muted small">{cheapest ? t('From') : t('Views')}</span>
          <b>{cheapest ? money.amount(cheapest.price) : fmtNumber(views)}</b>
        </div>
      </div>

      <section className="section" style={{ paddingTop: 32 }}>
        <div className="section__head"><h2>{t('The team')}</h2></div>
        <div className="grid grid--4 grid--rail">
          {team.map((m) => (
            <Link key={m.id} className="person" href={lp(`/agents/${m.id}`)}>
              <Avatar src={m.avatar} name={m.name} />
              <div>
                <div className="person__name with-ico">
                  {m.name}
                  {m.verified && <Icon name="verified" size={15} className="ico ico--verified" />}
                </div>
                {/* лише оголошення в цій агенції: якщо ріелтор ще й в іншій команді, ті тут не рахуються */}
                <div className="muted small">{m.isOwner ? t('Owner') : t('Agent')} · {nListings(teamListings.get(m.id) ?? 0, lang)}</div>
                {(m.experience > 0 || m.languages.length > 0) && (
                  <div className="tiny muted">
                    {[m.experience > 0 && t('{n} yrs of experience', { n: m.experience }),
                      m.languages.length > 0 && t('Speaks {langs}', { langs: m.languages.join(', ') })].filter(Boolean).join(' · ')}
                  </div>
                )}
              </div>
            </Link>
          ))}
        </div>
      </section>

      {offices.length > 0 && (
        <section className="section" style={{ paddingTop: 0 }}>
          <div className="section__head"><h2>{t('Offices')}</h2></div>
          <div className="org-offices">
            {offices.map((o) => (
              <div key={o.name} className="org-office">
                <b className="org-office__name">{o.name}</b>
                <div className="org-office__meta">
                  {[o.city, nListings(o.listings, lang), o.agents.length === 1 ? t('1 agent') : t('{n} agents', { n: o.agents.length })].filter(Boolean).join(' · ')}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="section" id="listings" style={{ paddingTop: 0 }}>
        <div className="section__head">
          <h2>{nListings(filtered ? matched.length : listings.length, lang)}</h2>
        </div>
        {listings.length > 0 && (
          <div className="agency-bar">
            {bothDeals && (
              <div className="crm-tabs" role="tablist">
                {([['', t('All'), matched.length], ['sale', t('For sale'), nSale], ['rent', t('For rent'), nRent]] as const).map(([k, label, n]) => (
                  <Link key={k || 'all'} href={href(k)} role="tab" aria-selected={deal === k} scroll={false}
                    className={`crm-tab ${deal === k ? 'is-on' : ''}`}>
                    {label} <span className="crm-tab__n">{n}</span>
                  </Link>
                ))}
              </div>
            )}
            <ScopedFiltersButton agencyId={agency.id} />
          </div>
        )}
        {listings.length > 0 && <ScopedFilterChips agencyId={agency.id} />}
        {shown.length === 0 ? (
          filtered && listings.length > 0 ? (
            <EmptyState icon={<Icon name="sliders" size={28} />} title={t('No listings match these filters')}
              text={t('Drop a filter or clear them all.')}>
              <ScopedFiltersClear agencyId={agency.id} />
            </EmptyState>
          ) : (
            <div className="empty"><div className="empty__ico"><Icon name="home" size={40} /></div>{t('Nothing listed right now')}</div>
          )
        ) : (
          <div className="grid grid--4">
            {pageRows.map((l) => (
              <ListingCard key={l.id} listing={l} isFav={favIds.includes(l.id)} />
            ))}
          </div>
        )}
        {pages > 1 && (
          <nav className="pager" aria-label={t('Pages')}>
            {page > 1 && <Link className="pager__btn" href={href(deal, page - 1)} aria-label={t('Previous page')}><Icon name="arrowLeft" size={16} /></Link>}
            {pageNums.map((n, i) => (
              <span key={n} style={{ display: 'contents' }}>
                {i > 0 && n - pageNums[i - 1] > 1 && <span className="pager__gap">…</span>}
                <Link className={`pager__btn ${n === page ? 'is-on' : ''}`} href={href(deal, n)} aria-current={n === page ? 'page' : undefined}>{n}</Link>
              </span>
            ))}
            {page < pages && <Link className="pager__btn" href={href(deal, page + 1)} aria-label={t('Next page')}><Icon name="arrowRight" size={16} /></Link>}
          </nav>
        )}
      </section>

      <div className="crumbs crumbs--foot small muted">
        <Link href={lp('/')}>{t('Home')}</Link> · <Link href={lp('/for-sale')}>{t('Agencies')}</Link> · {agency.name}
      </div>
    </div>
  );
}
