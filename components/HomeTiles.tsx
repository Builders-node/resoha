'use client';
import { useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Icon from './Icon';
import Logo from './Logo';
import { useT } from './LangProvider';
import { useLp } from './useLp';
import { CITY_COOKIE, REGIONS } from '@/lib/regions';
import { catalogLink } from '@/lib/catalogPaths';
import Select from './Select';

const SALE_TILES = [
  { label: 'Condos', type: 'condo', icon: 'building' },
  { label: 'Houses & villas', type: 'house', icon: 'home' },
  { label: 'Land', type: 'land', icon: 'land' },
  { label: 'Commercial', type: 'commercial', icon: 'briefcase' },
];
const RENT_TILES = [
  { label: 'Condos', type: 'condo', icon: 'building' },
  { label: 'Houses', type: 'house', icon: 'key' },
];

/**
 * Плитки категорій на головній з вибором міста зверху, як у ЛУН. Місто перемикає всю
 * головну: сторінка перечитується з ?city=, а вибір лишається в cookie для наступних візитів.
 */
export default function HomeTiles({ city }: { city: string }) {
  const t = useT();
  const lp = useLp();
  const router = useRouter();
  const [pending, start] = useTransition();

  function pick(name: string) {
    const slug = REGIONS.find((r) => r.name === name)?.slug ?? 'all';
    document.cookie = `${CITY_COOKIE}=${slug === 'all' ? '' : slug}; path=/; max-age=31536000; samesite=lax`;
    start(() => router.push(lp(`/?city=${slug}`), { scroll: false }));
  }

  const href = (deal: string, type?: string) => lp(catalogLink({ deal, type, island: city || undefined }));

  const tile = (deal: string, x: (typeof SALE_TILES)[number], wide = false) => {
    return (
      <Link key={x.type} className={`tile${wide ? ' tile--wide' : ''}`} href={href(deal, x.type)}>
        <span className="tile__ico"><Icon name={x.icon} size={22} /></span>
        <span className="tile__t">{t(x.label)}</span>
      </Link>
    );
  };

  return (
    <div className="tiles-block">
      {/* на телефоні рейки з логотипом немає — знак і назва над вибором міста */}
      <div className="home-brand" aria-hidden="true"><Logo size={30} /><span>Hogarli</span></div>
      <Select className="input tiles-city" value={city} onChange={(e) => pick(e.target.value)} aria-label={t('City')}
        disabled={pending} aria-busy={pending}>
        <option value="">{t('All cities')}</option>
        {REGIONS.map((r) => <option key={r.slug} value={r.name}>{r.name}</option>)}
      </Select>

      <h3>{t('For sale')}</h3>
      <div className="tiles">{SALE_TILES.map((x) => tile('sale', x))}</div>

      <h3>{t('For rent')}</h3>
      <div className="tiles">{RENT_TILES.map((x) => tile('rent', x, true))}</div>
    </div>
  );
}
