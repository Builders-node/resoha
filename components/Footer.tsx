import Link from 'next/link';
import Logo from './Logo';
import LangSwitch from './LangSwitch';
import CurrencySwitch from './CurrencySwitch';
import SocialLinks from './SocialLinks';
import PopularSearches from './PopularSearches';
import { CONTACT_EMAIL, CONTACT_WHATSAPP, OPERATOR } from '@/lib/site';
import { getT, getLp } from '@/lib/i18n/server';

export default async function Footer() {
  const lp = await getLp();
  const t = await getT();
  return (
    <footer className="footer">
      <div className="wrap footer__in">
        <div style={{ maxWidth: 280 }}>
          <Link className="logo" href={lp('/')}>
            <span className="logo__mark"><Logo size={28} /></span>
            <span>Hogarli</span>
          </Link>
          <p className="small" style={{ marginTop: 10 }}>
            {t('Property in Honduras: Roatán and the Bay Islands, San Pedro Sula and Tegucigalpa. Every listing links back to the agency that holds it.')}
          </p>
          <SocialLinks />
        </div>
        <div className="footer__cols">
          <div>
            <h4>{t('Property')}</h4>
            <ul>
              <li><Link href={lp('/for-sale')}>{t('Homes & condos for sale')}</Link></li>
              <li><Link href={lp('/for-rent')}>{t('Long-term rentals')}</Link></li>
              <li><Link href={lp('/land-for-sale')}>{t('Land & lots')}</Link></li>
              <li><Link href={lp('/for-sale?oceanfront=1')}>{t('Oceanfront')}</Link></li>
            </ul>
          </div>
          <div>
            <h4>{t('Buying on Roatán')}</h4>
            <ul>
              <li><Link href={lp('/guides')}>{t('Buying guides')}</Link></li>
              <li><Link href={lp('/blog')}>{t('Blog')}</Link></li>
              <li><Link href={lp('/authors')}>{t('Authors')}</Link></li>
              <li><Link href={lp('/areas')}>{t('Areas and cities')}</Link></li>
              <li><Link href={lp('/market')}>{t('Market report')}</Link></li>
              <li><Link href={lp('/market/price-index')}>{t('Price index')}</Link></li>
              <li><Link href={lp('/tools')}>{t('Free tools')}</Link></li>
              <li><Link href={lp('/land-passport')}>{t('Land passport')}</Link></li>
              <li><Link href={lp('/faq')}>{t('FAQ')}</Link></li>
            </ul>
          </div>
          <div>
            <h4>{t('Hogarli for business')}</h4>
            <ul>
              <li><Link href={lp('/for-agents')}>{t('For agents')}</Link></li>
              <li><Link href={lp('/for-developers')}>{t('For developers')}</Link></li>
              <li><Link href={lp('/for-owners')}>{t('For owners')}</Link></li>
              <li><Link href={lp('/press')}>{t('For press')}</Link></li>
              <li><Link href={lp('/docs/api')}>{t('API & integrations')}</Link></li>
              <li><Link href="/agent">{t('Agent dashboard')}</Link></li>
            </ul>
          </div>
          <div>
            <h4>Hogarli</h4>
            <ul>
              <li><Link href={lp('/about')}>{t('About Hogarli')}</Link></li>
              <li><Link href={lp('/faq')}>{t('Help and FAQ')}</Link></li>
              <li><Link href={lp('/status')}>{t('System status')}</Link></li>
              {CONTACT_WHATSAPP && <li><a href={`https://wa.me/${CONTACT_WHATSAPP}`} target="_blank" rel="noreferrer">{t('Support on WhatsApp')}</a></li>}
              <li><Link href="/privacy">{t('Privacy policy')}</Link></li>
              <li><Link href="/terms">{t('Terms of use')}</Link></li>
              {CONTACT_EMAIL && <li><a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a></li>}
            </ul>
          </div>
        </div>
      </div>
      <div className="wrap"><PopularSearches t={t} lp={lp} /></div>
      <div className="wrap footer__bottom">
        <div className="tiny muted">
          © 2026 {OPERATOR}. {t('Hogarli is a listing platform, not a broker — listing details are as published by the agency holding each property.')}
        </div>
        <span className="prefs"><LangSwitch /><CurrencySwitch /></span>
      </div>
    </footer>
  );
}
