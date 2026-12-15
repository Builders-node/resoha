import { cache } from 'react';
import type { Metadata } from 'next';
import { localized, metaDescription } from '@/lib/seoMeta';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import Icon from '@/components/Icon';
import AgentReviews from '@/components/AgentReviews';
import AgentListings from '@/components/AgentListings';
import { TelegramMark, ViberMark, WhatsAppMark } from '@/components/AgentContact';
import { agentAgencies, type AgentAgency, agentReplyHours, canReviewAgent, getAgent, getFavorites, queryListings } from '@/lib/db';
import { nListings, replyLabel, telegramHref } from '@/lib/format';
import { getSession } from '@/lib/session';
import { getLang, getLp, getT } from '@/lib/i18n/server';
import { makeT } from '@/lib/i18n';
import { SITE_NAME } from '@/lib/site';
import Avatar from '@/components/Avatar';
import JsonLd from '@/components/JsonLd';
import { agentLd, graph } from '@/lib/seo';
import { periodLabel } from '@/lib/agentRanking';
import { agentAward } from '@/lib/rankings';
import { countActive, fromParams, toListingQuery, toQuery } from '@/lib/filters';
import type { Agency, SortKey } from '@/lib/types';
import { TeamLogo } from '@/components/TeamSwitcher';

/** Скільки агенцій видно одразу; решта — під «Show all N agencies». */
const ORGS_SHOWN = 6;

const loadAgent = cache(getAgent);

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const a = await loadAgent(id);
  if (!a) return { title: `Agent not found — ${SITE_NAME}` };
  const [t, lang] = await Promise.all([getT(), getLang()]);
  // «про себе» ріелтор пише англійською — на /es шаблон, а не англійський текст
  const about = lang === 'en' ? (a.about ?? '').trim() : '';
  return localized(`/agents/${a.id}`, {
    title: `${a.name} — ${a.agency || t('realtor')} | ${SITE_NAME}`,
    description: metaDescription(about.length >= 70 ? about : t('{name}, realtor in Honduras: listings and contact details.', { name: a.name })),
  });
}

export default async function AgentPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const lp = await getLp();
  const { id } = await params;
  const agent = await loadAgent(id);
  if (!agent) notFound();

  const [listings, session, lang, replies, award] = await Promise.all([
    queryListings({ agentId: agent.id, sort: 'new' }),
    getSession(),
    getLang(),
    agentReplyHours(id),
    agentAward(id).catch(() => null),
  ]);
  const t = makeT(lang);
  // усі агенції ріелтора (людина може працювати в кількох); основна — перша, з неї крихти й JSON-LD
  const agencies = (await agentAgencies([agent], listings)).get(agent.id) ?? [];
  const agency = agencies[0] ?? null;
  const reply = replies.get(agent.id);
  const replyText = reply !== undefined ? (() => { const r = replyLabel(reply); return t(r.en, { n: r.n ?? 0 }); })() : '';
  // фільтри каталогу з адреси — лише по об'єктах цього ріелтора; угоду й тип перемикає сам список
  const filters = { ...fromParams(await searchParams), deal: '', agencyId: '', agentId: '', bbox: '' };
  const filtered = countActive(filters) > 0;
  const [favIds, canReview, matched] = await Promise.all([
    session ? getFavorites(session.id) : Promise.resolve([]),
    canReviewAgent(agent.id, session?.id ?? null),
    filtered || filters.sort
      ? queryListings({ ...toListingQuery(new URLSearchParams(toQuery(filters))), agentId: agent.id, sort: (filters.sort || 'new') as SortKey })
      : Promise.resolve(listings),
  ]);

  const areas = [...new Set(listings.map((l) => l.neighborhood).filter(Boolean))];
  const forSale = listings.filter((l) => l.deal === 'sale').length;
  const since = agent.createdAt ? new Date(agent.createdAt).getFullYear() : 0;
  const digits = (v: string) => v.replace(/[^\d]/g, '');
  const tg = agent.telegram ? telegramHref(agent.telegram) : '';
  // Лише те, що відомо: порожні «—» замість років чи рейтингу виглядали як поламана сторінка.
  const facts = [
    { label: t('Listings'), value: listings.length },
    forSale > 0 && forSale < listings.length && { label: t('For sale'), value: forSale },
    forSale < listings.length && forSale > 0 && { label: t('For rent'), value: listings.length - forSale },
    agent.reviews > 0 && {
      label: t('Rating'),
      value: <>{agent.rating}<Icon name="star" size={18} className="agent-hero__star" /></>,
      note: t(agent.reviews === 1 ? '{n} review' : '{n} reviews', { n: agent.reviews }),
    },
    replyText && { label: t('Usually replies'), value: <span className="agent-hero__place">{replyText}</span> },
    agent.experience > 0 && { label: t('Years of experience'), value: agent.experience },
    areas.length > 0 && (areas.length <= 2
      ? { label: t('Areas'), value: <span className="agent-hero__place">{areas.join(', ')}</span> }
      : { label: t('Areas'), value: areas.length }),
    // «з 2026» у 2026 році нічого не каже — показуємо, коли ріелтор тут хоча б з минулого року
    since > 2000 && since < new Date().getFullYear() && { label: t('On Hogarli since'), value: since },
  ].filter(Boolean) as { label: string; value: React.ReactNode; note?: string }[];

  // плитка агенції: лого (або ініціали її кольором), назва, «роль · N listings»
  const AgencyTile = ({ g }: { g: AgentAgency }) => (
    <Link className="agent-org" href={lp(`/agency/${g.id}`)}>
      <TeamLogo agency={{ name: g.name, logo: g.logo ?? undefined, brand: g.brand ?? undefined } as Agency} />
      <span className="agent-org__txt">
        <span className="agent-org__name" title={g.name}>{g.name}</span>
        <span className="agent-org__meta">{t(g.isOwner ? 'Owner' : 'Agent')} · {nListings(g.listings, lang)}</span>
      </span>
      <Icon name="chevron" size={16} className="agent-org__chev" />
    </Link>
  );

  return (
    <div className="wrap">
      <JsonLd data={graph(agentLd(agent, agency, areas))} />

      <header className="agent-hero">
        <div className="agent-hero__main">
          <div className="agent-hero__ava">
            <Avatar className="org__avatar" src={agent.avatar} name={agent.name} />
            {agent.verified && <span className="agent-hero__badge" title={t('Verified')}><Icon name="verified" size={18} /></span>}
          </div>
          <div className="agent-hero__info">
            <div className="agent-hero__title">
              <h1>{agent.name}</h1>
              <span className="agent-hero__kicker">{t((agency ? agency.isOwner : agent.isOwner) ? 'Owner' : 'Agent')}</span>
            </div>
            <div className="agent-hero__meta">
              {agency
                ? (
                  <span className="agent-hero__agencies">
                    <Link className="agent-hero__agency" href={lp(`/agency/${agency.id}`)}>
                      <Icon name="building" size={16} />{agency.name}
                    </Link>
                    {/* решта агенцій — плитками нижче, а не довгим рядком (DESIGN.md §14) */}
                    {agencies.length > 1 && (
                      <a className="agent-hero__more" href="#agencies">
                        {t(agencies.length === 2 ? '+{n} agency' : '+{n} agencies', { n: agencies.length - 1 })}
                      </a>
                    )}
                  </span>
                )
                : <span><Icon name="user" size={16} />{t('Independent agent')}</span>}
              {agent.languages.length > 0 && (
                <span><Icon name="chat" size={16} />{t('Speaks {langs}', { langs: agent.languages.join(', ') })}</span>
              )}
            </div>
            {award && (
              <Link className="top-pill" href={lp(`/agents/top/agents/${award.month.slice(0, 7)}`)}>
                <Icon name="star" size={16} /> {t('#{n} agent of {month}', { n: award.rank, month: periodLabel({ from: award.month, to: award.month, month: award.month }, lang) })}
              </Link>
            )}
            <dl className="agent-hero__facts">
              {facts.map((f) => (
                <div key={f.label} className="agent-hero__fact">
                  <dd>{f.value}{f.note && <small>{f.note}</small>}</dd>
                  <dt>{f.label}</dt>
                </div>
              ))}
            </dl>
            {agent.about && <p className="agent-hero__about">{agent.about}</p>}
            {agencies.length > 1 && (
              <section id="agencies" className="agent-orgs" aria-labelledby="agent-orgs-t">
                <h2 id="agent-orgs-t" className="agent-orgs__t">{t('Works with {n} agencies', { n: agencies.length })}</h2>
                <div className="agent-orgs__grid">
                  {agencies.slice(0, ORGS_SHOWN).map((g) => <AgencyTile key={g.id} g={g} />)}
                </div>
                {agencies.length > ORGS_SHOWN && (
                  <details className="agent-orgs__rest">
                    <summary className="link-under">{t('Show all {n} agencies', { n: agencies.length })}</summary>
                    <div className="agent-orgs__grid">
                      {agencies.slice(ORGS_SHOWN).map((g) => <AgencyTile key={g.id} g={g} />)}
                    </div>
                  </details>
                )}
              </section>
            )}
          </div>
          <aside className="agent-hero__contact">
            <span className="agent-hero__contact-k">{t('Contact {name}', { name: agent.name.split(' ')[0] })}</span>
            <div className="agent-hero__actions">
              {/* Порожній телефон давав живу кнопку WhatsApp, що вела на wa.me без номера. */}
              {agent.phone && (
                <a className="btn btn--primary" href={`tel:+${digits(agent.phone)}`}><Icon name="phone" size={18} /> {agent.phone}</a>
              )}
              {agent.whatsapp && digits(agent.whatsapp) && (
                <a className="btn btn--wa" href={`https://wa.me/${digits(agent.whatsapp)}`} target="_blank" rel="noreferrer">
                  <WhatsAppMark /> WhatsApp
                </a>
              )}
              {agent.viber && digits(agent.viber) && (
                <a className="btn btn--ghost" href={`viber://chat?number=%2B${digits(agent.viber)}`}><ViberMark /> Viber</a>
              )}
              {tg && <a className="btn btn--ghost" href={tg} target="_blank" rel="noreferrer"><TelegramMark /> Telegram</a>}
              {!agent.phone && !agent.whatsapp && !agent.viber && !tg && (
                <span className="muted small">{t('No phone on file — use the enquiry form on a listing')}</span>
              )}
            </div>
          </aside>
        </div>

      </header>

      <AgentListings listings={matched} favIds={favIds} agentId={agent.id} total={listings.length} filtered={filtered} />

      <AgentReviews agentId={agent.id} canReview={canReview} signedIn={!!session}
        isSelf={session?.id === agent.id} />

      <div className="crumbs crumbs--foot small muted">
        <Link href={lp('/')}>{t('Home')}</Link> ·{' '}
        {agency ? <Link href={lp(`/agency/${agency.id}`)}>{agency.name}</Link> : t('Independent agent')} · {agent.name}
      </div>
    </div>
  );
}
