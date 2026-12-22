import Link from 'next/link';
import PopularSearches from '@/components/PopularSearches';
import SocialLinks from '@/components/SocialLinks';
import Logo from '@/components/Logo';
import Icon from '@/components/Icon';
import LangSwitch from '@/components/LangSwitch';
import CurrencySwitch from '@/components/CurrencySwitch';
import LandingMenu from '@/components/LandingMenu';
import { getT, getLp } from '@/lib/i18n/server';
import { CONTACT_EMAIL, CONTACT_WHATSAPP, OPERATOR } from '@/lib/site';

/**
 * Контентна частина (FAQ, гайди, блог, райони, ринок, паспорт ділянки, про нас) живе без рейки каталогу:
 * власна легка шапка над теплим градієнтом, світлі великі заголовки, пастельні картки й чорний футер.
 * Так сторінка читається як окремий сайт-журнал, а не як розділ кабінету. Стилі — у блоці `.lp` globals.css.
 */
export default async function LandingLayout({ children }: { children: React.ReactNode }) {
  const lp = await getLp();
  const t = await getT();
  // шапка компактная, как у референса: два выпадающих меню и «About»; в бургере — все ссылки списком
  const explore: [string, string][] = [
    ['/guides', 'Guides'], ['/blog', 'Blog'], ['/areas', 'Areas'], ['/market', 'Market'],
    ['/tools', 'Free tools'], ['/land-passport', 'Land passport'], ['/faq', 'FAQ'], ['/vs', 'Compare property sites'],
  ];
  const business: [string, string][] = [
    ['/for-agents', 'For agents'], ['/for-developers', 'For developers'], ['/for-owners', 'For owners'], ['/press', 'For press'],
    ['/docs/api', 'API & integrations'],
  ];
  const groups: [string, [string, string][]][] = [['Explore', explore], ['For business', business]];
  const nav: [string, string][] = [...explore, ...business, ['/about', 'About']];
  return (
    <div className="lp">
      <header className="lp-head">
        <div className="lp-wrap lp-head__in">
          <Link className="logo" href={lp('/')}>
            <span className="logo__mark"><Logo size={28} /></span>
            <span>Hogarli</span>
          </Link>
          <nav className="lp-head__nav">
            {groups.map(([name, links]) => (
              <div key={name} className="lp-dd">
                <button type="button" className="lp-dd__btn" aria-haspopup="true">{t(name)} <Icon name="caretDown" size={16} /></button>
                <div className="lp-dd__pop">
                  {links.map(([href, n]) => <Link key={href} href={lp(href)}>{t(n)}</Link>)}
                </div>
              </div>
            ))}
            <Link href={lp('/about')}>{t('About')}</Link>
          </nav>
          <Link className="btn btn--primary lp-head__btn" href={lp('/for-sale')} aria-label={t('Browse listings')}>
            <span className="lp-head__cta">{t('Browse listings')}</span> <Icon name="arrowRight" size={16} />
          </Link>
          <LandingMenu items={nav.map(([href, name]) => ({ href: lp(href), name: t(name) }))} label={t('Menu')} closeLabel={t('Close menu')} />
        </div>
      </header>

      <main>{children}</main>

      <footer className="lp-foot">
        <div className="lp-wrap">
          <div className="lp-foot__grid">
            <div className="lp-foot__brand">
              <Link className="logo" href={lp('/')}>
                <span className="logo__mark"><Logo size={26} /></span>
                <span>Hogarli</span>
              </Link>
              <p className="small">
                {t('Property in Honduras: Roatán and the Bay Islands, San Pedro Sula and Tegucigalpa. Every listing links back to the agency that holds it.')}
              </p>
              <SocialLinks />
            </div>
            <nav className="lp-foot__col small" aria-label={t('Learn')}>
              <b>{t('Learn')}</b>
              <Link href={lp('/guides')}>{t('Buying guides')}</Link>
              <Link href={lp('/blog')}>{t('Blog')}</Link>
              <Link href={lp('/authors')}>{t('Authors')}</Link>
              <Link href={lp('/areas')}>{t('Areas and cities')}</Link>
              <Link href={lp('/market')}>{t('Market report')}</Link>
              <Link href={lp('/tools')}>{t('Free tools')}</Link>
              <Link href={lp('/rental-yield-calculator')}>{t('Rental yield calculator')}</Link>
              <Link href={lp('/market/price-index')}>{t('Price index')}</Link>
              <Link href={lp('/faq')}>{t('FAQ')}</Link>
              <Link href={lp('/vs')}>{t('Compare property sites')}</Link>
            </nav>
            <nav className="lp-foot__col small" aria-label={t('Hogarli for business')}>
              <b>{t('Hogarli for business')}</b>
              <Link href={lp('/for-agents')}>{t('For agents')}</Link>
              <Link href={lp('/for-developers')}>{t('For developers')}</Link>
              <Link href={lp('/for-owners')}>{t('For owners')}</Link>
              <Link href={lp('/press')}>{t('For press')}</Link>
              <Link href={lp('/docs/api')}>{t('API & integrations')}</Link>
              {CONTACT_WHATSAPP && <a href={`https://wa.me/${CONTACT_WHATSAPP}`} target="_blank" rel="noreferrer">{t('Support on WhatsApp')}</a>}
            </nav>
            <nav className="lp-foot__col small" aria-label={t('Property')}>
              <b>{t('Property')}</b>
              <Link href={lp('/for-sale')}>{t('Homes & condos for sale')}</Link>
              <Link href={lp('/for-rent')}>{t('Long-term rentals')}</Link>
              <Link href={lp('/land-for-sale')}>{t('Land & lots')}</Link>
              <Link href={lp('/developments')}>{t('New developments')}</Link>
              <Link href={lp('/land-passport')}>{t('Land passport')}</Link>
            </nav>
            <div className="lp-foot__card">
              {/* не заголовок: картка повторюється в футері кожної сторінки і не повинна ламати структуру h1–h2 */}
              <p className="lp-foot__title">{t('Find your place in Honduras')}</p>
              <p className="small">{t('Search homes, condos, rentals and land on one map and contact the agent directly. Free for buyers.')}</p>
              <Link className="btn btn--block lp-foot__btn" href={lp('/for-sale')}>{t('Browse listings')} <Icon name="arrowRight" size={16} /></Link>
              <Link className="btn btn--block lp-foot__ghost" href={lp('/for-agents')}>{t('List your properties')}</Link>
            </div>
          </div>
          <PopularSearches t={t} lp={lp} />
          <div className="lp-foot__bottom tiny">
            <span>© 2026 {OPERATOR}. {t('A listing platform, not a broker.')}</span>
            <nav className="lp-foot__links">
              <Link href={lp('/about')}>{t('About')}</Link>
              <Link href="/privacy">{t('Privacy')}</Link>
              <Link href="/terms">{t('Terms')}</Link>
              <Link href={lp('/status')}>{t('Status')}</Link>
              {CONTACT_EMAIL && <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>}
            </nav>
            <span className="prefs lp-foot__lang"><LangSwitch /><CurrencySwitch /></span>
          </div>
        </div>
      </footer>
    </div>
  );
}
