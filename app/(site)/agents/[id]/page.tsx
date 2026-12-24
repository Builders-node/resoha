import { cache } from 'react';
import type { Metadata } from 'next';
import { localized } from '@/lib/seoMeta';
import { agentSnippet } from '@/lib/snippet';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import Icon from '@/components/Icon';
import AgentReviews from '@/components/AgentReviews';
import AgentListings from '@/components/AgentListings';
import { TelegramMark, ViberMark, WhatsAppMark } from '@/components/AgentContact';
import { localizeContent } from '@/lib/content/localize';
import { getAuthorByUser } from '@/lib/content/store';
import { agentAgencies, agentReplyHours, canReviewAgent, getAgent, getFavorites, queryListings } from '@/lib/db';
import { nListings, replyLabel, telegramHref } from '@/lib/format';
import { getSession } from '@/lib/session';
import { getLang, getLp } from '@/lib/i18n/server';
import { makeT } from '@/lib/i18n';
import { SITE_NAME } from '@/lib/site';
import Avatar from '@/components/Avatar';
import JsonLd from '@/components/JsonLd';
import { agentLd, graph } from '@/lib/seo';
import { periodLabel } from '@/lib/agentRanking';
import { agentAward } from '@/lib/rankings';
import { countActive, fromParams, toListingQuery, toQuery } from '@/lib/filters';
import type { SortKey } from '@/lib/types';
import AgentAgencies from '@/components/AgentAgencies';
import { formatPhone, intlDigits, telLink, waLink } from '@/lib/phone';

const loadAgent = cache(getAgent);

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const a = await loadAgent(id);
  if (!a) return { title: `Agent not found — ${SITE_NAME}` };
  const lang = await getLang();
  // той самий сніпет показує превʼю «How you appear on Google» у профілі (lib/snippet.ts)
  const s = agentSnippet(a, lang);
  return localized(s.path, { title: s.title, description: s.description }, lang);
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
  // ріелтор, що ще й пише для блогу (міграція 0124) — посилання на його сторінку автора
  const author = await getAuthorByUser(agent.id).catch(() => undefined);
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
  const tg = agent.telegram ? telegramHref(agent.telegram) : '';
  // Лише те, що відомо: порожні «—» замість років чи рейтингу виглядали як поламана сторінка.
  const facts = [
    { label: t('Listings'), value: listings.length },
    forSale > 0 && forSale < listings.length && { label: t('For sale'), value: forSale },
    forSale < listings.length && forSale > 0 && { label: t('For rent'), value: listings.length - forSale },
    // Райони й «відповідає протягом…» — не тут, а в рядку під іменем: текст у ряду цифр ламав його. Тут лише числа.
  ].filter(Boolean) as { label: string; value: React.ReactNode; note?: string }[];
  // Рейтинг, стаж і «на Hogarli з» — тихим рядком під цифрами, а не в їхньому ряду (рішення Edward 24.12.2026).
  const yearNow = new Date().getFullYear();
  const more = [
    agent.reviews > 0 && {
      key: 'rating', href: '#reviews',
      node: <><Icon name="star" size={16} className="agent-hero__star" /><b>{agent.rating}</b> · {t(agent.reviews === 1 ? '{n} review' : '{n} reviews', { n: agent.reviews })}</>,
    },
    agent.experience > 0 && {
      key: 'exp',
      node: <><Icon name="briefcase" size={16} />{t(agent.experience === 1 ? '{n} year of experience' : '{n} years of experience', { n: agent.experience })}</>,
    },
    // «з 2026» у 2026 році нічого не каже — показуємо, коли ріелтор тут хоча б з минулого року
    since > 2000 && since < yearNow && {
      key: 'since',
      node: <><Icon name="calendar" size={16} />{t('On Hogarli since {year}', { year: since })}</>,
    },
  ].filter(Boolean) as { key: string; node: React.ReactNode; href?: string }[];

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
                ? <AgentAgencies agent={agent.name} items={agencies.map((g) => ({
                  id: g.id, name: g.name, href: lp(`/agency/${g.id}`), logo: g.logo, brand: g.brand,
                  meta: `${t(g.isOwner ? 'Owner' : 'Agent')} · ${nListings(g.listings, lang)}`,
                }))} />
                : <span><Icon name="user" size={16} />{t('Independent agent')}</span>}
              {areas.length > 0 && (
                <span className="agent-hero__areas" title={areas.join(', ')}>
                  <Icon name="pin" size={16} />
                  <span className="agent-hero__areas-t">{areas.slice(0, 2).join(', ')}</span>
                  {areas.length > 2 && <span className="agent-hero__areas-n">+{areas.length - 2}</span>}
                </span>
              )}
              {replyText && <span><Icon name="clock" size={16} />{t('Usually replies {when}', { when: replyText })}</span>}
              {agent.languages.length > 0 && (
                <span><Icon name="chat" size={16} />{t('Speaks {langs}', { langs: agent.languages.join(', ') })}</span>
              )}
            </div>
            {award && (
              <Link className="top-pill" href={lp(`/agents/top/agents/${award.month.slice(0, 7)}`)}>
                <Icon name="star" size={16} /> {t('#{n} agent of {month}', { n: award.rank, month: periodLabel({ from: award.month, to: award.month, month: award.month }, lang) })}
              </Link>
            )}
            {author && (
              <Link className="top-pill top-pill--author" href={lp(`/authors/${author.slug}`)}>
                <Icon name="pencil" size={16} /> {author.role ? t('{role} · Hogarli author', { role: localizeContent(author, t).role }) : t('Also writes for Hogarli')}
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
            {more.length > 0 && (
              <ul className="agent-hero__extra">
                {more.map((m) => <li key={m.key}>{m.href ? <a href={m.href}>{m.node}</a> : m.node}</li>)}
              </ul>
            )}
            {agent.about && <p className="agent-hero__about">{agent.about}</p>}
          </div>
          <aside className="agent-hero__contact">
            <span className="agent-hero__contact-k">{t('Contact {name}', { name: agent.name.split(' ')[0] })}</span>
            <div className="agent-hero__actions">
              {/* Порожній телефон давав живу кнопку WhatsApp, що вела на wa.me без номера. */}
              {agent.phone && (
                <a className="btn btn--primary" href={telLink(agent.phone)}><Icon name="phone" size={18} /> {formatPhone(agent.phone)}</a>
              )}
              {waLink(agent.whatsapp) && (
                <a className="btn btn--wa" href={waLink(agent.whatsapp)} target="_blank" rel="noreferrer">
                  <WhatsAppMark /> WhatsApp
                </a>
              )}
              {agent.viber && intlDigits(agent.viber) && (
                <a className="btn btn--ghost" href={`viber://chat?number=%2B${intlDigits(agent.viber)}`}><ViberMark /> Viber</a>
              )}
              {tg && <a className="btn btn--ghost" href={tg} target="_blank" rel="noreferrer"><TelegramMark /> Telegram</a>}
              {(agent.phone || agent.whatsapp) && (
                <a className="btn btn--ghost" href={`/api/agents/${agent.id}/vcard?lang=${lang}`}><Icon name="userPlus" size={18} /> {t('Save contact')}</a>
              )}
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
