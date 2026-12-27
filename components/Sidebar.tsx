'use client';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import Icon from './Icon';
import Logo from './Logo';
import { seasonFor } from '@/lib/season';
import type { Session } from '@/lib/types';
import Avatar from './Avatar';
import AuthLink from './AuthLink';
import AccountSwitcher from './AccountSwitcher';
import LangSwitch from './LangSwitch';
import CurrencySwitch from './CurrencySwitch';
import { useT } from './LangProvider';
import { useLp } from './useLp';
import { stripLang } from '@/lib/i18n/paths';
import { catalogParams, parseCatalogPath } from '@/lib/catalogPaths';

/** Нижня панель кабінету на телефоні: те, з чим ріелтор працює щодня. Решта — у хабі «Profile» (/menu). */
type Match = (path: string, deal: string, type: string) => boolean;

const NAV: { href: string; ico: string; cap: string; deskOnly?: boolean; mobOnly?: boolean; match: Match }[] = [
  // «home» вже зайнятий продажем, тож головна їде під островом — і в ряду іконок її ні з чим не сплутати.
  // mobOnly: у рейці на ПК на головну веде логотип, пункт «Home» дублював його; на телефоні логотипа немає
  { href: '/', ico: 'island', cap: 'Home', mobOnly: true, match: (p) => p === '/' },
  { href: '/for-sale', ico: 'home', cap: 'Buy', match: (p, deal, type) => p === '/listings' && deal === 'sale' && type !== 'land' },
  { href: '/for-rent', ico: 'key', cap: 'Rent', match: (p, deal) => p === '/listings' && deal === 'rent' },
  // deskOnly — пункт лишається у вертикальній рейці, а на телефоні — рядком у хабі «Profile» (/menu)
  { href: '/land-for-sale', ico: 'land', cap: 'Land', deskOnly: true, match: (p, _deal, type) => p === '/listings' && type === 'land' },
  { href: '/developments', ico: 'building', cap: 'New builds', deskOnly: true, match: (p) => p.startsWith('/developments') },
  // /saved показує збережене гостем у браузері, а залогіненого веде у вкладку кабінету
  { href: '/saved', ico: 'heart', cap: 'Saved', match: (p) => p === '/account' || p === '/saved' },
  { href: '/agents', ico: 'building', cap: 'Agents', deskOnly: true, match: (p) => p.startsWith('/agents') },
];

export default function Sidebar({ session }: { session: Session | null }) {
  const router = useRouter();
  // на /es/... активний пункт рахуємо за шляхом без префікса мови
  const rawPath = stripLang(usePathname()).path;
  // чиста адреса каталогу (/for-sale/roatan) — той самий каталог /listings
  const pathname = parseCatalogPath(rawPath) ? '/listings' : rawPath;
  const lp = useLp();
  const [menu, setMenu] = useState(false);   // меню «More» на десктопі: налаштування, акаунти, вихід
  const t = useT();
  const params = catalogParams(rawPath, useSearchParams());
  const deal = params.get('deal') ?? '';
  const type = params.get('type') ?? '';
  const isAgent = session?.role === 'agent';
  // профіль один для всіх ролей
  const onProfile = pathname === '/profile';

  // у кабінеті на телефоні та сама нижня панель, що й на всьому сайті: розділи кабінету — стрічкою вкладок угорі й у хабі /menu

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
          <span className="sidebar__mark"><Logo size={38} hat={seasonFor() ? 'light' : undefined} /></span>
          <span className="sidebar__word">Hogarli</span>
        </Link>


        {NAV.map((n) => (
          <Link key={n.cap} href={lp(n.href)}
            className={`${n.match(pathname, deal, type) ? 'is-active' : ''} ${n.deskOnly ? 'desk-only' : ''} ${n.mobOnly ? 'mob-only' : ''}`}>
            <span className="sidebar__ico"><Icon name={n.ico} size={22} /></span>
            <span className="sidebar__cap">{t(n.cap)}</span>
          </Link>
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
            {/* кабінет ріелтора, агенції й забудовника — у «More»; «Saved» і «Settings» тут немає: вони вже є в рейці (Saved і аватар-профіль) */}
            {isAgent && (
              <Link className="sheet__item" href="/agent" onClick={() => setMenu(false)}>
                <Icon name="briefcase" size={19} /> {t('Dashboard')}
              </Link>
            )}
            {isAgent && (
              <Link className="sheet__item" href="/agent?tab=plan" onClick={() => setMenu(false)}>
                <Icon name="wallet" size={19} /> {t('Plan & billing')}
              </Link>
            )}
            {/* електронна візитка з QR — панель у профілі (components/AgentCardPanel.tsx) */}
            {isAgent && (
              <Link className="sheet__item" href="/profile#business-card" onClick={() => setMenu(false)}>
                <Icon name="qr" size={19} /> {t('Business card')}
              </Link>
            )}
            {/* тур по кабінету — повернутись до нього можна будь-коли (lib/cabinetTour.ts) */}
            {isAgent && (
              <Link className="sheet__item" href="/agent?tour=1" onClick={() => setMenu(false)}>
                <Icon name="compass" size={19} /> {t('Dashboard tour')}
              </Link>
            )}
            {/* автор блогу й гайдів пише свої тексти тут (міграція 0124); адмін — у Admin → Blog */}
            {session.isAuthor && (
              <Link className="sheet__item" href="/write" onClick={() => setMenu(false)}>
                <Icon name="pencil" size={19} /> {t('Write')}
              </Link>
            )}
            {session.isAdmin && (
              <Link className="sheet__item" href="/admin" onClick={() => setMenu(false)}>
                <Icon name="deed" size={19} /> {t('Admin panel')}
              </Link>
            )}
            {/* які листи й повідомлення отримувати — блок у профілі (components/NotifySettings.tsx, 0132) */}
            <Link className="sheet__item" href="/profile#notifications" onClick={() => setMenu(false)}>
              <Icon name="bell" size={19} /> {t('Notifications')}
            </Link>
            <hr className="me-menu__sep" />
            {/* мова й валюта — ті самі перемикачі, що у футері та хабі /menu */}
            <div className="me-menu__pref">
              <Icon name="globe" size={19} /> <span>{t('Language')}</span>
              <LangSwitch />
            </div>
            <div className="me-menu__pref">
              <Icon name="currency" size={19} /> <span>{t('Currency')}</span>
              <CurrencySwitch />
            </div>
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
