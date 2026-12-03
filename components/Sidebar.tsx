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
import { useT } from './LangProvider';
import { useLp } from './useLp';
import { stripLang } from '@/lib/i18n/paths';
import { goCabinetTab, lastCabinet, type CabinetState } from '@/lib/cabinetBus';
import type { Tab } from '@/lib/agentTabs';

/** Нижня панель кабінету на телефоні: те, з чим ріелтор працює щодня. Решта — у хабі «Profile» (/menu). */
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
type Match = (path: string, deal: string, type: string) => boolean;

const NAV: { href: string; ico: string; cap: string; deskOnly?: boolean; mobOnly?: boolean; match: Match }[] = [
  // «home» вже зайнятий продажем, тож головна їде під островом — і в ряду іконок її ні з чим не сплутати.
  // mobOnly: у рейці на ПК на головну веде логотип, пункт «Home» дублював його; на телефоні логотипа немає
  { href: '/', ico: 'island', cap: 'Home', mobOnly: true, match: (p) => p === '/' },
  { href: '/listings?deal=sale', ico: 'home', cap: 'Buy', match: (p, deal, type) => p === '/listings' && deal === 'sale' && type !== 'land' },
  { href: '/listings?deal=rent', ico: 'key', cap: 'Rent', match: (p, deal) => p === '/listings' && deal === 'rent' },
  // deskOnly — пункт лишається у вертикальній рейці, а на телефоні — рядком у хабі «Profile» (/menu)
  { href: '/listings?type=land', ico: 'land', cap: 'Land', deskOnly: true, match: (p, _deal, type) => p === '/listings' && type === 'land' },
  { href: '/developments', ico: 'building', cap: 'New builds', deskOnly: true, match: (p) => p.startsWith('/developments') },
  // /saved показує збережене гостем у браузері, а залогіненого веде у вкладку кабінету
  { href: '/saved', ico: 'heart', cap: 'Saved', match: (p) => p === '/account' || p === '/saved' },
  { href: '/agents', ico: 'building', cap: 'Agents', deskOnly: true, match: (p) => p.startsWith('/agents') },
];

export default function Sidebar({ session }: { session: Session | null }) {
  const router = useRouter();
  // на /es/... активний пункт рахуємо за шляхом без префікса мови
  const pathname = stripLang(usePathname()).path;
  const lp = useLp();
  const [menu, setMenu] = useState(false);   // меню «More» на десктопі: налаштування, акаунти, вихід
  const t = useT();
  const params = useSearchParams();
  const deal = params.get('deal') ?? '';
  const type = params.get('type') ?? '';
  const inCabinet = session?.role === 'agent' && pathname === '/agent';
  const [cab, setCab] = useState<CabinetState | null>(null);
  const isAgent = session?.role === 'agent';
  // профіль один для всіх ролей
  const onProfile = pathname === '/profile';

  useEffect(() => {
    if (!inCabinet) return;
    const on = (e: Event) => setCab((e as CustomEvent<CabinetState>).detail);
    window.addEventListener('cabinet:state', on);
    // кабінет міг оголосити вкладку раніше, ніж ми підписались
    const id = requestAnimationFrame(() => setCab(lastCabinet()));
    return () => { window.removeEventListener('cabinet:state', on); cancelAnimationFrame(id); };
  }, [inCabinet]);

  const goTab = (tab: Tab) => goCabinetTab(tab);

  // після переходу лист має закриватись сам
  useEffect(() => { setMenu(false); }, [pathname]);

  async function logout() {
    setMenu(false);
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


        {NAV.filter((n) => !(n.mobOnly && inCabinet)).map((n) => (
          <Link key={n.cap} href={lp(n.href)}
            className={`${n.match(pathname, deal, type) ? 'is-active' : ''} ${n.deskOnly || inCabinet ? 'desk-only' : ''} ${n.mobOnly ? 'mob-only' : ''}`}>
            <span className="sidebar__ico"><Icon name={n.ico} size={22} /></span>
            <span className="sidebar__cap">{t(n.cap)}</span>
          </Link>
        ))}

        {/* кабінет ріелтора, агенції й забудовника: на ПК — окремий пункт рейки (профіль більше не вкладка кабінету);
            на телефоні розділи кабінету — у хабі «Profile» (/menu) */}
        {isAgent && (
          <Link href="/agent" className={`desk-only ${pathname === '/agent' ? 'is-active' : ''}`}>
            <span className="sidebar__ico"><Icon name="briefcase" size={22} /></span>
            <span className="sidebar__cap">{t('Dashboard')}</span>
          </Link>
        )}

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
            // аватар — одразу в профіль (як в Instagram); акаунти й вихід — у «More» нижче
            <Link href={lp('/profile')} className={`desk-only ${onProfile ? 'is-active' : ''}`}>
              <span className="sidebar__ico"><Avatar className="sidebar__avatar" src={session.avatar} name={session.name} /></span>
              <span className="sidebar__cap">{t('Profile')}</span>
            </Link>
          ) : (
            <AuthLink className="desk-only">
              <span className="sidebar__ico"><Icon name="user" size={22} /></span>
              <span className="sidebar__cap">{t('Sign in')}</span>
            </AuthLink>
          )}
          {session && (
            <button className={`sidelink desk-only ${menu ? 'is-open' : ''}`} onClick={() => setMenu(!menu)}
              aria-expanded={menu} aria-haspopup="menu">
              <span className="sidebar__ico"><Icon name="menu" size={22} /></span>
              <span className="sidebar__cap">{t('More')}</span>
            </button>
          )}
          {/* хаб «Profile» замість листа «Other»: звичайна сторінка з усіма розділами (як у Airbnb) */}
          <Link href="/menu" className={`sidelink mob-only ${pathname === '/menu' ? 'is-active' : ''}`}>
            <span className="sidebar__ico">
              {session ? <Avatar className="sidebar__avatar" src={session.avatar} name={session.name} /> : <Icon name="user" size={22} />}
            </span>
            <span className="sidebar__cap">{t('Profile')}</span>
          </Link>
        </div>
      </aside>

      {menu && session && (
        <div className="me-menu-wrap" onClick={(e) => e.target === e.currentTarget && setMenu(false)}>
          <div className="me-menu" role="menu">
            {isAgent && (
              <Link className="sheet__item" href="/agent" onClick={() => setMenu(false)}>
                <Icon name="briefcase" size={19} /> {t('Dashboard')}
              </Link>
            )}
            <Link className="sheet__item" href={lp('/profile')} onClick={() => setMenu(false)}>
              <Icon name="sliders" size={19} /> {t('Settings')}
            </Link>
            <Link className="sheet__item" href="/saved" onClick={() => setMenu(false)}>
              <Icon name="heart" size={19} /> {t('Saved')}
            </Link>
            {isAgent && (
              <Link className="sheet__item" href="/agent?tab=plan" onClick={() => setMenu(false)}>
                <Icon name="wallet" size={19} /> {t('Plan & billing')}
              </Link>
            )}
            {session.isAdmin && (
              <Link className="sheet__item" href="/admin" onClick={() => setMenu(false)}>
                <Icon name="deed" size={19} /> {t('Admin panel')}
              </Link>
            )}
            <hr className="me-menu__sep" />
            <span className="acc-list__cap">{t('Switch accounts')}</span>
            <AccountSwitcher onDone={() => setMenu(false)} />
            <button className="sheet__item" onClick={logout}>
              <Icon name="logout" size={19} /> {t('Sign out')}
            </button>
          </div>
        </div>
      )}

    </>
  );
}
