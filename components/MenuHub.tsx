'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import Icon from './Icon';
import Avatar from './Avatar';
import AuthLink from './AuthLink';
import AccountSwitcher from './AccountSwitcher';
import LangSwitch from './LangSwitch';
import CurrencySwitch from './CurrencySwitch';
import { useT } from './LangProvider';
import { useLp } from './useLp';
import { navGroups } from '@/lib/cabinetNav';
import { lastCabinet } from '@/lib/cabinetBus';
import type { Session } from '@/lib/types';
import { CONTACT_WHATSAPP } from '@/lib/site';

/**
 * Хаб «Profile» (як у Airbnb): картка акаунта, розділи кабінету, каталог, налаштування — рядами з іконкою
 * й шевроном. Звичайна сторінка, не модалка: «назад» працює, пунктів може бути скільки завгодно.
 */
function Row({ href, ico, label, count }: { href: string; ico: string; label: string; count?: number }) {
  return (
    <Link className="hub-row" href={href}>
      <Icon name={ico} size={20} />
      <span className="hub-row__label">{label}</span>
      {count ? <span className="sidenav__count is-alert">{count}</span> : null}
      <Icon name="chevron" size={16} className="hub-row__chev" />
    </Link>
  );
}

export default function MenuHub({ session }: { session: Session | null }) {
  const t = useT();
  const lp = useLp();
  const router = useRouter();
  const agent = session?.role === 'agent';
  // забудовника кабінет визначає сам; якщо кабінет уже відкривали — беремо звідти, інакше питаємо API
  const [developer, setDeveloper] = useState(false);
  const [newLeads, setNewLeads] = useState(0);
  useEffect(() => {
    if (!agent) return;
    let on = true;
    const known = lastCabinet();
    // після гідрації: на сервері стану кабінету немає, тож читаємо його лише в браузері
    Promise.resolve(known ?? fetch('/api/developers?mine=1').then((r) => r.json()).then((d) => ({ developer: (d.items ?? []).length > 0, newLeads: 0 })))
      .then((c) => { if (on) { setDeveloper(Boolean(c.developer)); setNewLeads(c.newLeads ?? 0); } })
      .catch(() => {});
    return () => { on = false; };
  }, [agent]);

  async function logout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/');
    router.refresh();
  }

  return (
    <div className="wrap hub">
      <h1 className="page-title hub__title">{t('Profile')}</h1>

      {session ? (
        <Link className="hub-me" href="/profile">
          <Avatar className="hub-me__ava" src={session.avatar} name={session.name} />
          <span className="hub-me__main">
            <b>{session.name}</b>
            <span className="muted small">{t(agent ? (session.isOwner ? 'Agency owner' : 'Realtor') : 'Buyer account')}</span>
          </span>
          <Icon name="chevron" size={16} className="hub-row__chev" />
        </Link>
      ) : (
        <div className="hub-guest">
          <b>{t('Sign in to save listings and get alerts')}</b>
          <span className="muted small">{t('One account for buyers, realtors and developers.')}</span>
          <AuthLink className="btn btn--orange btn--block">{t('Sign in')}</AuthLink>
          <span className="small">{t('No account yet?')} <AuthLink className="link-under" view="signup">{t('Create one')}</AuthLink></span>
        </div>
      )}
      {session && <div className="hub__accounts"><AccountSwitcher /></div>}

      {agent && navGroups({ agency: Boolean(session?.agencyId), total: 0, newLeads, developers: developer }).map((g) => (
        <section key={g.title} className="hub__group">
          <h2 className="hub__h">{t(g.title)}</h2>
          {g.title === 'Work' && <Row href="/agent?tab=new" ico="plus" label={t('Add listing')} />}
          {g.items.map((it) => (
            <Row key={it.tab} href={`/agent?tab=${it.tab}`} ico={it.icon} label={t(it.label)} count={it.alert ? newLeads : undefined} />
          ))}
          {g.title === 'Growth' && <Row href="/profile#business-card" ico="qr" label={t('Business card')} />}
        </section>
      ))}

      <section className="hub__group">
        <h2 className="hub__h">{t('Explore')}</h2>
        {!agent && session && <Row href="/account" ico="user" label={t('My account')} />}
        <Row href="/saved" ico="heart" label={t('Saved listings')} />
        <Row href={lp('/for-sale')} ico="home" label={t('Buy')} />
        <Row href={lp('/for-rent')} ico="key" label={t('Rent')} />
        <Row href={lp('/developments')} ico="building" label={t('New developments')} />
        <Row href={lp('/listings?type=land')} ico="land" label={t('Land & lots')} />
        <Row href={lp('/agents')} ico="users" label={t('Agents & agencies')} />
        {session?.isAuthor && <Row href="/write" ico="pencil" label={t('Write')} />}
        {session?.isAdmin && <Row href="/admin" ico="deed" label={t('Admin panel')} />}
      </section>

      {/* як «Інше» у LUN: окремі входи для бізнесу, преси й підтримки */}
      <section className="hub__group">
        <h2 className="hub__h">{t('Hogarli for business')}</h2>
        {/* покупець стає ріелтором у цьому ж акаунті — екран BecomeRealtor у /agent */}
        {!agent && session && <Row href="/agent" ico="briefcase" label={t('Become a realtor')} />}
        <Row href={lp('/for-agents')} ico="briefcase" label={t('For agents')} />
        <Row href={lp('/for-developers')} ico="building" label={t('For developers')} />
        <Row href={lp('/for-owners')} ico="key" label={t('For owners')} />
        <Row href={lp('/press')} ico="newspaper" label={t('For press')} />
        <Row href={lp('/docs/api')} ico="code" label={t('API & integrations')} />
        <Row href={lp('/developments/offers')} ico="tag" label={t('Developer offers')} />
      </section>

      <section className="hub__group">
        <h2 className="hub__h">{t('Help')}</h2>
        {agent && <Row href="/agent?tour=1" ico="compass" label={t('Dashboard tour')} />}
        <Row href={lp('/faq')} ico="info" label={t('Help and FAQ')} />
        <Row href={lp('/status')} ico="bolt" label={t('System status')} />
        {CONTACT_WHATSAPP && (
          <a className="hub-row" href={`https://wa.me/${CONTACT_WHATSAPP}`} target="_blank" rel="noreferrer">
            <Icon name="lifebuoy" size={20} />
            <span className="hub-row__label">{t('Support on WhatsApp')}</span>
            <Icon name="chevron" size={16} className="hub-row__chev" />
          </a>
        )}
      </section>

      <section className="hub__group">
        <h2 className="hub__h">{t('Settings')}</h2>
        <div className="hub-row hub-row--static">
          <Icon name="globe" size={20} />
          <span className="hub-row__label">{t('Language and currency')}</span>
          <span className="prefs hub__prefs"><LangSwitch /><CurrencySwitch /></span>
        </div>
        {session && <Row href="/profile#notifications" ico="bell" label={t('Notifications')} />}
        <Row href="/privacy" ico="lock" label={t('Privacy')} />
        <Row href="/terms" ico="deed" label={t('Terms')} />
        {session && (
          <button type="button" className="hub-row" onClick={logout}>
            <Icon name="logout" size={20} />
            <span className="hub-row__label">{t('Sign out')}</span>
          </button>
        )}
      </section>
    </div>
  );
}
