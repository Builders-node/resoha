import { cache } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import Icon from '@/components/Icon';
import Avatar from '@/components/Avatar';
import ListingCard from '@/components/ListingCard';
import CardShare from '@/components/CardShare';
import JsonLd from '@/components/JsonLd';
import { TelegramMark, ViberMark, WhatsAppMark } from '@/components/AgentContact';
import { agentAgencies, agentReplyHours, getAgent, queryListings } from '@/lib/db';
import { photoUrl, replyLabel, telegramHref } from '@/lib/format';
import { formatPhone, intlDigits, telLink, waLink } from '@/lib/phone';
import { getLang, getLp } from '@/lib/i18n/server';
import { makeT } from '@/lib/i18n';
import { localized } from '@/lib/seoMeta';
import { SITE_NAME } from '@/lib/site';
import { agentLd, graph } from '@/lib/seo';
import { agentAward } from '@/lib/rankings';
import { periodLabel } from '@/lib/agentRanking';
import { cardPath, cardUrl } from '@/lib/agentCard';
import { LOGO_PATHS, LOGO_TONES, LOGO_VIEWBOX } from '@/lib/logo';

const loadAgent = cache(getAgent);

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const a = await loadAgent(id).catch(() => null);
  if (!a || a.role !== 'agent') return { title: `Agent not found — ${SITE_NAME}`, robots: { index: false } };
  const t = makeT(await getLang());
  const role = a.agencyId && a.agency ? `${t('Real estate agent')} · ${a.agency}` : t('Real estate agent');
  const avatar = photoUrl(a.avatar);
  return {
    ...(await localized(cardPath(a.id), {
      title: `${a.name} — ${role} | ${SITE_NAME}`,
      description: t('Save {name}’s contact, message on WhatsApp and see their listings on Hogarli.', { name: a.name }),
      ...(avatar.startsWith('http') ? { openGraph: { title: a.name, images: [{ url: avatar }] } } : {}),
    })),
    // візитка повторює профіль агента — у пошуку має бути профіль, а не вона
    robots: { index: false, follow: true },
  };
}

function Mark({ size = 20, tone = 'orange' }: { size?: number; tone?: keyof typeof LOGO_TONES }) {
  return (
    <svg width={size * 0.87} height={size} viewBox={LOGO_VIEWBOX} aria-hidden="true">
      {LOGO_PATHS.map((d, i) => <path key={i} d={d} fill={LOGO_TONES[tone][i]} />)}
    </svg>
  );
}

/**
 * Електронна візитка агента — сюди веде QR з друкованої візитки, підпису в листі чи сторіс.
 * Головне — за секунду зберегти контакт і написати: «Save contact» (.vcf), дзвінок, WhatsApp, Telegram, Viber;
 * нижче — цифри довіри, «про себе» й свіжі об'єкти. На ПК поруч QR, щоб відкрити візитку на телефоні.
 */
export default async function AgentCardPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const agent = await loadAgent(id).catch(() => null);
  if (!agent || agent.role !== 'agent') notFound();

  const [lang, lp, listings, replies, award] = await Promise.all([
    getLang(), getLp(),
    queryListings({ agentId: agent.id, sort: 'new' }),
    agentReplyHours(id),
    agentAward(id).catch(() => null),
  ]);
  const t = makeT(lang);
  const agencies = (await agentAgencies([agent], listings)).get(agent.id) ?? [];
  const agency = agencies[0] ?? null;
  const url = cardUrl(agent.id, lang);
  const first = agent.name.trim().split(/\s+/)[0];

  const reply = replies.get(agent.id);
  const replyText = reply !== undefined ? (() => { const r = replyLabel(reply); return t(r.en, { n: r.n ?? 0 }); })() : '';
  const facts = [
    listings.length > 0 && { label: t('Listings'), value: listings.length },
    agent.reviews > 0 && { label: t(agent.reviews === 1 ? '{n} review' : '{n} reviews', { n: agent.reviews }), value: <>{agent.rating}<Icon name="star" size={16} className="vc__star" /></> },
    agent.experience > 0 && { label: t('Years of experience'), value: agent.experience },
    replyText && { label: t('Usually replies'), value: <span className="vc__fact-txt">{replyText}</span> },
  ].filter(Boolean).slice(0, 3) as { label: string; value: React.ReactNode }[];

  const tg = agent.telegram ? telegramHref(agent.telegram) : '';
  const viber = intlDigits(agent.viber);
  const actions = [
    agent.phone && telLink(agent.phone) && { key: 'call', href: telLink(agent.phone), label: t('Call'), icon: <Icon name="phone" size={22} />, sub: formatPhone(agent.phone) },
    waLink(agent.whatsapp) && { key: 'wa', href: waLink(agent.whatsapp, t('Hi {name}, I found you on Hogarli.', { name: first })), label: 'WhatsApp', icon: <WhatsAppMark />, ext: true },
    tg && { key: 'tg', href: tg, label: 'Telegram', icon: <TelegramMark />, ext: true },
    viber && { key: 'viber', href: `viber://chat?number=%2B${viber}`, label: 'Viber', icon: <ViberMark /> },
  ].filter(Boolean) as { key: string; href: string; label: string; icon: React.ReactNode; sub?: string; ext?: boolean }[];

  const shown = listings.slice(0, 6);

  return (
    <div className="vc-wrap">
      <JsonLd data={graph(agentLd(agent, agency, []))} />
      <article className="vc">
        <header className="vc__cover">
          <Link className="vc__brand" href={lp('/')} aria-label="Hogarli">
            <Mark size={22} /> <span>Hogarli</span>
          </Link>
          <CardShare url={url} title={agent.name} variant="icon" />
        </header>

        <div className="vc__id">
          <div className="vc__ava">
            <Avatar src={agent.avatar} name={agent.name} />
            {agent.verified && <span className="vc__verified" title={t('Verified')}><Icon name="verified" size={20} /></span>}
          </div>
          <h1 className="vc__name">{agent.name}</h1>
          <p className="vc__role">
            {t((agency ? agency.isOwner : agent.isOwner) ? 'Owner' : 'Real estate agent')}
            {agency && <> · <Link href={lp(`/agency/${agency.id}`)}>{agency.name}</Link></>}
          </p>
          {(award || agent.languages.length > 0) && (
            <div className="vc__tags">
              {award && (
                <Link className="top-pill" href={lp(`/agents/top/agents/${award.month.slice(0, 7)}`)}>
                  <Icon name="star" size={16} /> {t('#{n} agent of {month}', { n: award.rank, month: periodLabel({ from: award.month, to: award.month, month: award.month }, lang) })}
                </Link>
              )}
              {agent.languages.length > 0 && (
                <span className="pill pill--off"><Icon name="chat" size={16} /> {agent.languages.join(' · ')}</span>
              )}
            </div>
          )}
        </div>

        <div className="vc__main">
          <a className="btn btn--orange btn--lg btn--block" href={`/api/agents/${agent.id}/vcard?lang=${lang}`}>
            <Icon name="userPlus" size={18} /> {t('Save contact')}
          </a>

          {actions.length > 0 && (
            <nav className={`vc__acts vc__acts--${Math.min(actions.length, 4)}`} aria-label={t('Contact {name}', { name: first })}>
              {actions.map((a) => (
                <a key={a.key} className={`vc__act vc__act--${a.key}`} href={a.href}
                  {...(a.ext ? { target: '_blank', rel: 'noreferrer' } : {})}>
                  <span className="vc__act-ico">{a.icon}</span>
                  <span>{a.label}</span>
                </a>
              ))}
            </nav>
          )}
          {agent.phone && <a className="vc__phone" href={telLink(agent.phone)}>{formatPhone(agent.phone)}</a>}

          {facts.length > 0 && (
            <dl className={`vc__facts vc__facts--${facts.length}`}>
              {facts.map((f) => (
                <div key={f.label} className="vc__fact"><dd>{f.value}</dd><dt>{f.label}</dt></div>
              ))}
            </dl>
          )}

          {agent.about && <p className="vc__about">{agent.about}</p>}
        </div>

        {shown.length > 0 && (
          <section className="vc__sec">
            <div className="vc__sec-head">
              <h2>{t('My listings')}</h2>
              <Link className="link-under" href={lp(`/agents/${agent.id}`)}>{t('See all {n}', { n: listings.length })}</Link>
            </div>
            <div className="vc__rail">
              {shown.map((l) => <ListingCard key={l.id} listing={l} ratio="wide" />)}
            </div>
          </section>
        )}

        <footer className="vc__foot">
          <Link className="btn btn--ghost btn--block" href={lp(`/agents/${agent.id}`)}>{t('Open full profile')}</Link>
          <CardShare url={url} title={agent.name} className="btn--block" />
          <p className="vc__made">
            <Mark size={14} /> {t('Digital business card on Hogarli')} · <Link className="link-under" href={lp('/for-agents')}>{t('Get yours')}</Link>
          </p>
        </footer>
      </article>

      <aside className="vc-qr" aria-label={t('Open on your phone')}>
        <img src={`/api/agents/${agent.id}/qr?lang=${lang}`} alt={t('QR code for {name}’s card', { name: agent.name })} width={220} height={220} />
        <b>{t('Open on your phone')}</b>
        <span>{t('Point your camera at the code to save the contact.')}</span>
      </aside>
    </div>
  );
}
