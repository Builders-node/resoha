import Link from 'next/link';
import { catalogLink } from '@/lib/catalogPaths';

/**
 * «Popular searches» у футері, як мега-посилання Papermark і «Популярні запити» LUN:
 * головні добірки каталогу чистими адресами з кожної сторінки сайту. Список статичний —
 * лише міста й типи, де оголошень завжди достатньо, щоб сторінка була в індексі.
 */
const SALE_CITIES = ['Roatán', 'Utila', 'La Ceiba', 'San Pedro Sula', 'Tegucigalpa'];
const RENT_CITIES = ['Roatán', 'San Pedro Sula', 'Tegucigalpa', 'La Ceiba'];
const ROATAN_AREAS = ['West Bay', 'West End', 'Sandy Bay', 'French Harbour'];
const TYPES: [string, string][] = [['condo', 'Condos'], ['house', 'Houses'], ['land', 'Land']];

export default function PopularSearches({ t, lp }: { t: (s: string, v?: Record<string, string | number>) => string; lp: (h: string) => string }) {
  const groups: { title: string; links: { href: string; label: string }[] }[] = [
    { title: t('Homes for sale by city'), links: SALE_CITIES.map((c) => ({ href: catalogLink({ deal: 'sale', island: c }), label: c })) },
    { title: t('Rentals by city'), links: RENT_CITIES.map((c) => ({ href: catalogLink({ deal: 'rent', island: c }), label: c })) },
    { title: t('Roatán by area'), links: ROATAN_AREAS.map((a) => ({ href: catalogLink({ deal: 'sale', island: 'Roatán', neighborhoods: a }), label: a })) },
    { title: t('Roatán by type'), links: [
      ...TYPES.map(([type, label]) => ({ href: catalogLink({ deal: 'sale', type, island: 'Roatán' }), label: t(label) })),
      { href: `${catalogLink({ deal: 'sale', island: 'Roatán' })}?oceanfront=1`, label: t('Oceanfront') },
    ] },
  ];
  return (
    <nav className="pop-search" aria-label={t('Popular searches')}>
      {groups.map((g) => (
        <div key={g.title}>
          <p className="pop-search__t">{g.title}</p>
          <ul>{g.links.map((l) => <li key={l.href}><Link href={lp(l.href)}>{l.label}</Link></li>)}</ul>
        </div>
      ))}
    </nav>
  );
}
