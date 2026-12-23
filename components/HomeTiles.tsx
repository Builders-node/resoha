'use client';
import { useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Icon from './Icon';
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

/** Підпис під назвою плитки: «248 listings · from $95,000». Ключ — «sale-condo», «rent-house»; «sale» / «rent» — усього. */
export type TileStats = Record<string, { count: string; from?: string }>;

/**
 * Плитки категорій на головній з вибором міста зверху, як у ЛУН. Місто перемикає всю
 * головну: сторінка перечитується з ?city=, а вибір лишається в cookie для наступних візитів.
 */
export default function HomeTiles({ city, stats = {} }: { city: string; stats?: TileStats }) {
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
    const st = stats[`${deal}-${x.type}`];
    return (
      <Link key={x.type} className={`tile${wide ? ' tile--wide' : ''}`} href={href(deal, x.type)}>
        <span className="tile__ico"><Icon name={x.icon} size={22} /></span>
        <span className="tile__txt">
          <span className="tile__t">{t(x.label)}</span>
          {st && <span className="tile__m">{st.count}</span>}
          {st?.from && <span className="tile__m tile__from">{st.from}</span>}
        </span>
      </Link>
    );
  };

  const head = (deal: string, title: string) => (
    <div className="tiles-head">
      <h3>{t(title)}</h3>
      {stats[deal] && <Link className="tiles-head__all" href={href(deal)}>{stats[deal].count} <Icon name="chevron" size={16} /></Link>}
    </div>
  );

  return (
    <div className="tiles-block">
      <Select className="input tiles-city" value={city} onChange={(e) => pick(e.target.value)} aria-label={t('City')}
        disabled={pending} aria-busy={pending}>
        <option value="">{t('All cities')}</option>
        {REGIONS.map((r) => <option key={r.slug} value={r.name}>{r.name}</option>)}
      </Select>

      {head('sale', 'For sale')}
      <div className="tiles">{SALE_TILES.map((x) => tile('sale', x))}</div>

      {head('rent', 'For rent')}
      <div className="tiles">{RENT_TILES.map((x) => tile('rent', x, true))}</div>
    </div>
  );
}
