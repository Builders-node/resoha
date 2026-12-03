'use client';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import Icon from './Icon';
import Logo from './Logo';
import type { Session } from '@/lib/types';
import Avatar from './Avatar';
import AuthLink from './AuthLink';
import AccountSwitcher from './AccountSwitcher';
import LangSwitch from './LangSwitch';
import CurrencySwitch from './CurrencySwitch';
import { useT } from './LangProvider';
import { useLp } from './useLp';
import { stripLang } from '@/lib/i18n/paths';
import { goCabinetTab, lastCabinet, type CabinetState } from '@/lib/cabinetBus';
import type { Tab } from '@/lib/agentTabs';

/** Нижня панель кабінету на телефоні: те, з чим ріелтор працює щодня. Решта — у листі «More». */
const CAB_BAR: { tab: Tab; ico: string; cap: string }[] = [
  { tab: 'leads', ico: 'inbox', cap: 'Leads' },
  { tab: 'listings', ico: 'home', cap: 'Listings' },
  { tab: 'new', ico: 'plus', cap: 'Add' },
  { tab: 'visits', ico: 'calendar', cap: 'Visits' },
];
// забудовнику: проєкти замість «оголошень», компанія замість «developer company»
const CAB_BAR_DEV: { tab: Tab; ico: string; cap: string }[] = [
  { tab: 'leads', ico: 'inbox', cap: 'Leads' },
  { tab: 'developments', ico: 'building', cap: 'Projects' },
  { tab: 'listings', ico: 'home', cap: 'Units' },
  { tab: 'visits', ico: 'calendar', cap: 'Visits' },
];
const CAB_MORE_DEV: { tab: Tab; ico: string; cap: string }[] = [
  { tab: 'new', ico: 'plus', cap: 'Add listing' },
  { tab: 'analytics', ico: 'chart', cap: 'Analytics' },
  { tab: 'import', ico: 'download', cap: 'Import' },
  { tab: 'developer', ico: 'briefcase', cap: 'Company' },
  { tab: 'team', ico: 'users', cap: 'Team' },
  { tab: 'plan', ico: 'wallet', cap: 'Plan' },
  { tab: 'profile', ico: 'user', cap: 'Profile' },
];
const CAB_MORE: { tab: Tab; ico: string; cap: string }[] = [
  { tab: 'analytics', ico: 'chart', cap: 'Analytics' },
  { tab: 'developments', ico: 'building', cap: 'Developments' },
  { tab: 'import', ico: 'download', cap: 'Import' },
  { tab: 'promote', ico: 'sparkle', cap: 'Promote' },
  { tab: 'team', ico: 'users', cap: 'Team' },
  { tab: 'plan', ico: 'wallet', cap: 'Plan' },
  { tab: 'developer', ico: 'briefcase', cap: 'Developer company' },
  { tab: 'profile', ico: 'user', cap: 'Profile' },
];

type Match = (path: string, deal: string, type: string) => boolean;

const NAV: { href: string; ico: string; cap: string; deskOnly?: boolean; match: Match }[] = [
  // «home» вже зайнятий продажем, тож головна їде під островом — і в ряду іконок її ні з чим не сплутати
  { href: '/', ico: 'island', cap: 'Home', match: (p) => p === '/' },
  { href: '/listings?deal=sale', ico: 'home', cap: 'Buy', match: (p, deal, type) => p === '/listings' && deal === 'sale' && type !== 'land' },
  { href: '/listings?deal=rent', ico: 'key', cap: 'Rent', match: (p, deal) => p === '/listings' && deal === 'rent' },
  // deskOnly — пункт лишається у вертикальній рейці, а на телефоні їде в лист «Other»
  { href: '/listings?type=land', ico: 'land', cap: 'Land', deskOnly: true, match: (p, _deal, type) => p === '/listings' && type === 'land' },
  { href: '/developments', ico: 'building', cap: 'New builds', deskOnly: true, match: (p) => p.startsWith('/developments') },
  // /saved показує збережене гостем у браузері, а залогіненого веде у вкладку кабінету
  { href: '/saved', ico: 'heart', cap: 'Saved', deskOnly: true, match: (p) => p === '/account' || p === '/saved' },
  { href: '/agents', ico: 'building', cap: 'Agents', deskOnly: true, match: (p) => p.startsWith('/agents') },
];

export default function Sidebar({ session }: { session: Session | null }) {
  const router = useRouter();
  // на /es/... активний пункт рахуємо за шляхом без префікса мови
  const pathname = stripLang(usePathname()).path;
  const lp = useLp();
  const [more, setMore] = useState(false);   // лист «Other» на телефоні
  const [menu, setMenu] = useState(false);   // меню «Me» на десктопі: акаунти й вихід
  const t = useT();
  const params = useSearchParams();
  const deal = params.get('deal') ?? '';
  const type = params.get('type') ?? '';
  const inCabinet = session?.role === 'agent' && pathname === '/agent';
  const [cab, setCab] = useState<CabinetState | null>(null);

  useEffect(() => {
    if (!inCabinet) return;
    const on = (e: Event) => setCab((e as CustomEvent<CabinetState>).detail);
    window.addEventListener('cabinet:state', on);
    // кабінет міг оголосити вкладку раніше, ніж ми підписались
    const id = requestAnimationFrame(() => setCab(lastCabinet()));
    return () => { window.removeEventListener('cabinet:state', on); cancelAnimationFrame(id); };
  }, [inCabinet]);

  const goTab = (tab: Tab) => { setMore(false); goCabinetTab(tab); };

  // після переходу лист має закриватись сам
  useEffect(() => { setMore(false); setMenu(false); }, [pathname]);

  async function logout() {
    setMenu(false); setMore(false);
    // якщо в браузері відкладено інші акаунти, сервер одразу перемкне на наступний
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/');
    router.refresh();
  }

  return (
    <>
      <aside className="sidebar">
        <Link className="sidebar__logo" href={lp('/')}>
          <span className="sidebar__mark"><Logo size={38} /></span>
          <span className="sidebar__word">Hogarli</span>
        </Link>

        {session?.isAdmin && (
          <Link href="/admin" className={`desk-only ${pathname === '/admin' ? 'is-active' : ''}`}>
            <span className="sidebar__ico"><Icon name="deed" size={22} /></span>
            <span className="sidebar__cap">{t('Admin')}</span>
          </Link>
        )}

        {NAV.map((n) => (
          <Link key={n.cap} href={lp(n.href)}
            className={`${n.match(pathname, deal, type) ? 'is-active' : ''} ${n.deskOnly || inCabinet ? 'desk-only' : ''}`}>
            <span className="sidebar__ico"><Icon name={n.ico} size={22} /></span>
            <span className="sidebar__cap">{t(n.cap)}</span>
          </Link>
        ))}

        {inCabinet && (cab?.developer ? CAB_BAR_DEV : CAB_BAR).map((c) => (
          <button key={c.tab} type="button" onClick={() => goTab(c.tab)}
            className={`sidelink mob-only ${c.tab === 'new' ? 'sidelink--add' : ''} ${cab?.tab === c.tab ? 'is-active' : ''}`}>
            <span className="sidebar__ico">
              <Icon name={c.ico} size={c.tab === 'new' ? 24 : 22} />
              {c.tab === 'leads' && (cab?.newLeads ?? 0) > 0 && <span className="sidebar__dot">{cab!.newLeads}</span>}
            </span>
            <span className="sidebar__cap">{t(c.cap)}</span>
          </button>
        ))}

        <div className="sidebar__foot">
          {session ? (
            // «Me» відкриває меню: кабінет, інші акаунти браузера, вихід
            <button className="sidelink desk-only" onClick={() => setMenu(!menu)} aria-expanded={menu}>
              <Avatar className="sidebar__avatar" src={session.avatar} name={session.name} />
              <span className="sidebar__cap">{t('Me')}</span>
            </button>
          ) : (
            <AuthLink className="desk-only">
              <span className="sidebar__ico"><Icon name="user" size={22} /></span>
              <span className="sidebar__cap">{t('Sign in')}</span>
            </AuthLink>
          )}
          <button className="sidelink mob-only" onClick={() => setMore(true)}>
            <span className="sidebar__ico"><Icon name="more" size={22} /></span>
            <span className="sidebar__cap">{t(inCabinet ? 'More' : 'Other')}</span>
          </button>
        </div>
      </aside>

      {menu && session && (
        <div className="me-menu-wrap" onClick={(e) => e.target === e.currentTarget && setMenu(false)}>
          <div className="me-menu">
            <Link className="sheet__me" href={session.role === 'agent' ? '/agent' : '/account'} onClick={() => setMenu(false)}>
              <Avatar src={session.avatar} name={session.name} />
              <span>
                <b>{session.name}</b>
                <span className="muted small">
                  {t(session.role === 'agent' ? (session.isOwner ? 'Agency owner' : 'Realtor') : 'Buyer account')}
                </span>
              </span>
            </Link>
            <AccountSwitcher onDone={() => setMenu(false)} />
            <button className="sheet__item" onClick={logout}>
              <Icon name="logout" size={19} /> {t('Sign out')}
            </button>
          </div>
        </div>
      )}

      {more && (
        <div className="sheet-wrap" onClick={(e) => e.target === e.currentTarget && setMore(false)}>
          <div className="sheet">
            <div className="sheet__head">
              <span className="sheet__grip" />
              <button type="button" className="modal__close sheet__close" aria-label={t('Close')} title={t('Close')} onClick={() => setMore(false)}>
                <Icon name="close" size={20} />
              </button>
            </div>
            {session && (
              <Link className="sheet__me" href={session.role === 'agent' ? '/agent' : '/account'}>
                <Avatar src={session.avatar} name={session.name} />
                <span>
                  <b>{session.name}</b>
                  <span className="muted small">
                    {t(session.role === 'agent' ? (session.isOwner ? 'Agency owner' : 'Realtor') : 'Buyer account')}
                  </span>
                </span>
              </Link>
            )}
            {session && <AccountSwitcher onDone={() => setMore(false)} />}

            {inCabinet && (cab?.developer ? CAB_MORE_DEV : CAB_MORE).map((c) => (
              <button key={c.tab} type="button" className={`sheet__item ${cab?.tab === c.tab ? 'is-active' : ''}`} onClick={() => goTab(c.tab)}>
                <Icon name={c.ico} size={19} /> {t(c.cap)}
              </button>
            ))}
            {inCabinet && <hr className="sheet__sep" />}
            {inCabinet && (
              <Link className="sheet__item" href={lp('/listings?deal=sale')}>
                <Icon name="search" size={19} /> {t('Browse the site')}
              </Link>
            )}

            {!inCabinet && <>
            <Link className="sheet__item" href="/saved">
              <Icon name="heart" size={19} /> {t('Saved listings')}
            </Link>

            <Link className="sheet__item" href={lp('/agents')}>
              <Icon name="building" size={19} /> {t('Agents & agencies')}
            </Link>

            <Link className="sheet__item" href={lp('/developments')}>
              <Icon name="building" size={19} /> {t('New developments')}
            </Link>
            <Link className="sheet__item" href={lp('/listings?type=land')}>
              <Icon name="land" size={19} /> {t('Land & lots')}
            </Link>

            </>}

            {session?.isAdmin && (
              <Link className="sheet__item" href="/admin">
                <Icon name="deed" size={19} /> {t('Admin panel')}
              </Link>
            )}

            <hr className="sheet__sep" />
            {session ? (
              <button className="sheet__item" onClick={logout}>
                <Icon name="logout" size={19} /> {t('Sign out')}
              </button>
            ) : (
              <>
                <AuthLink className="sheet__item" onOpen={() => setMore(false)}><Icon name="user" size={19} /> {t('Sign in')}</AuthLink>
                <AuthLink className="sheet__item" view="signup" onOpen={() => setMore(false)}><Icon name="plus" size={19} /> {t('Create an account')}</AuthLink>
              </>
            )}

            {/* футер на телефоні схований — правові сторінки мають бути досяжні звідси */}
            <div className="prefs" style={{ display: 'flex', justifyContent: 'center', marginTop: 6 }}><LangSwitch /><CurrencySwitch /></div>
            <p className="tiny muted" style={{ textAlign: 'center', margin: '6px 0 10px' }}>
              <Link href="/privacy">{t('Privacy')}</Link> · <Link href="/terms">{t('Terms')}</Link>
            </p>
          </div>
        </div>
      )}

    </>
  );
}
