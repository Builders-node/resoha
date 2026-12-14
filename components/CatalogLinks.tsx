import Link from 'next/link';
import { cache } from 'react';
import { supabaseServer } from '@/lib/supabase/server';
import { cleanCatalogHref } from '@/lib/catalogPaths';
import { THIN_LISTINGS } from '@/lib/catalogSeo';
import { regionByName, regionOfArea } from '@/lib/regions';
import { areaForNeighborhood } from '@/lib/content/areas';
import type { Filters } from '@/lib/filters';
import { makeT, type Lang } from '@/lib/i18n';
import { localePath } from '@/lib/i18n/paths';
import { fmtNumber } from '@/lib/format';

/**
 * Перелінковка під каталогом, як у Papermark і LUN: сусідні добірки чистими адресами —
 * райони міста, міста країни, інші типи в тому ж місці, той самий розділ в оренду / на продаж.
 * Посилаємось лише на добірки, де є хоча б THIN_LISTINGS оголошень (тонкі мають noindex).
 */

type Row = { deal: string; type: string | null; island: string | null; neighborhood: string | null };

const MAX_ROWS = 5000;
const BATCH = 1000;

/** Легка вибірка живих оголошень: угода, тип, місто, район. Одна на запит сторінки. */
const liveRows = cache(async (): Promise<Row[]> => {
  const db = await supabaseServer();
  const out: Row[] = [];
  for (let off = 0; off < MAX_ROWS; off += BATCH) {
    const { data, error } = await db.from('listings').select('deal, type, island, neighborhood')
      .eq('active', true).order('id', { ascending: true }).range(off, off + BATCH - 1);
    if (error) break;
    out.push(...((data ?? []) as Row[]));
    if ((data ?? []).length < BATCH) break;
  }
  return out;
});

const TYPES = ['condo', 'house', 'land', 'commercial'] as const;
const TYPE_LABEL: Record<string, string> = { condo: 'Condos', house: 'Houses', land: 'Land', commercial: 'Commercial' };

type Chip = { href: string; label: string; n: number };

function count(rows: Row[], m: { deal: string; type?: string; island?: string; neighborhood?: string }) {
  return rows.filter((r) => r.deal === m.deal
    && (!m.type || r.type === m.type)
    && (!m.island || r.island === m.island)
    && (!m.neighborhood || r.neighborhood === m.neighborhood)).length;
}

function href(q: Record<string, string>) {
  return cleanCatalogHref(new URLSearchParams(Object.entries(q).filter(([, v]) => v)));
}

export default async function CatalogLinks({ filters: f, lang }: { filters: Filters; lang: Lang }) {
  if (f.deal !== 'sale' && f.deal !== 'rent') return null;
  if (f.agentId || f.agencyId || f.neighborhoods.length > 1) return null;
  const rows = await liveRows().catch(() => [] as Row[]);
  if (!rows.length) return null;
  const t = makeT(lang);
  const lp = (h: string) => localePath(lang, h);

  const hood = f.neighborhoods[0] ?? '';
  const region = hood ? regionOfArea(hood) : regionByName(f.island);
  const city = region?.name ?? '';
  const deal = f.deal;
  const type = f.type;
  const groups: { title: string; chips: Chip[] }[] = [];

  // райони міста (на сторінці міста й району)
  if (region) {
    const chips = Object.keys(region.areas).filter((a) => a !== region.name && a !== hood).map((a) => ({
      href: href({ deal, type, island: city, neighborhoods: a }) ?? '', label: a,
      n: count(rows, { deal, type: type || undefined, island: city, neighborhood: a }),
    })).filter((c) => c.href && c.n >= THIN_LISTINGS).sort((a, b) => b.n - a.n);
    if (chips.length) groups.push({ title: t('Areas in {place}', { place: city }), chips });
  }

  // міста країни (без міста — головні; з містом — інші міста)
  {
    const islands = [...new Set(rows.map((r) => r.island).filter((x): x is string => !!x))];
    const chips = islands.filter((c) => c !== city && regionByName(c)).map((c) => ({
      href: href({ deal, type, island: c }) ?? '', label: c,
      n: count(rows, { deal, type: type || undefined, island: c }),
    })).filter((c) => c.href && c.n >= THIN_LISTINGS).sort((a, b) => b.n - a.n).slice(0, 12);
    if (chips.length) groups.push({ title: city ? t('Other cities') : t('Cities'), chips });
  }

  // інші типи в тому ж місці
  {
    const place = { island: city, neighborhoods: hood };
    const chips = TYPES.filter((x) => x !== type).map((x) => ({
      href: href({ deal, type: x, ...place }) ?? '', label: t(TYPE_LABEL[x]),
      n: count(rows, { deal, type: x, island: city || undefined, neighborhood: hood || undefined }),
    })).filter((c) => c.href && c.n >= THIN_LISTINGS);
    // той самий тип і місце, інша угода
    const other = deal === 'sale' ? 'rent' : 'sale';
    const n = count(rows, { deal: other, type: type || undefined, island: city || undefined, neighborhood: hood || undefined });
    const h = href({ deal: other, type, ...place });
    if (h && n >= THIN_LISTINGS) chips.push({ href: h, label: other === 'rent' ? t('For rent') : t('For sale'), n });
    if (chips.length) groups.push({ title: t('More in {place}', { place: hood || city || 'Honduras' }), chips });
  }

  const guide = hood ? areaForNeighborhood(hood) : region ? areaForNeighborhood(region.name) : undefined;
  if (!groups.length && !guide) return null;

  return (
    <nav className="cat-links" aria-label={t('Related searches')}>
      {groups.map((g) => (
        <section key={g.title}>
          <h2>{g.title}</h2>
          <div className="chip-row">
            {g.chips.map((c) => (
              <Link key={c.href} className="chip-btn" href={lp(c.href)}>
                {c.label}<span className="chip-btn__n">{fmtNumber(c.n)}</span>
              </Link>
            ))}
          </div>
        </section>
      ))}
      {guide && (
        <p className="small">
          <Link className="link-under" href={lp(`/areas/${guide.slug}`)}>{t('Living in {place}: prices, pros and cons', { place: hood || city })}</Link>
        </p>
      )}
    </nav>
  );
}
