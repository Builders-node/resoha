import { REGIONS } from '@/lib/regions';
import { catalogLink } from '@/lib/catalogPaths';
import { AREAS } from '@/lib/content/areas';
import { HELP_SECTIONS } from '@/lib/content/help';
import { TOOLS } from '@/lib/content/tools';
import { getGuides, getPostsSorted } from '@/lib/content/store';
import { MARKET_FACTS, MARKET_UPDATED } from '@/lib/content/market';
import { plain } from '@/components/Rich';
import { ORG_DESCRIPTION } from '@/lib/seo';
import { SITE_NAME, SITE_URL } from '@/lib/site';

/**
 * llms.txt (llmstxt.org): коротка карта сайту для AI-асистентів — хто ми, які сторінки
 * відповідають на які питання і цифри з джерелами. Збирається з того самого контенту, що й сторінки.
 */
export const dynamic = 'force-static';
// статті й гайди живуть у базі: файл перезбирається щогодини
export const revalidate = 3600;

export async function GET() {
  const [GUIDES, POSTS_SORTED] = await Promise.all([getGuides(), getPostsSorted()]);
  const u = (p: string) => `${SITE_URL}${p}`;
  const body = [
    `# ${SITE_NAME}`,
    '',
    `> ${ORG_DESCRIPTION}`,
    '',
    'Hogarli is a listing platform, not a broker. Every listing links back to the agency that holds it. Buyers contact agents directly; Hogarli takes no commission from buyers. Land listings carry a "land passport": title, road access, electricity, water, survey, ZOLITUR permit, zone and slope, each marked confirmed or not with the date of the check.',
    '',
    '## Key pages',
    `- [Property for sale in Honduras](${u('/for-sale')}): homes, condos and land in Roatán, San Pedro Sula and Tegucigalpa, on a map`,
    ...REGIONS.map((r) => `- [Property for sale in ${r.name}](${u(catalogLink({ deal: 'sale', island: r.name }))})`),
    `- [Long-term rentals](${u('/for-rent')})`,
    ...REGIONS.filter((r) => Object.keys(r.areas).length > 1).map((r) => `- [Rentals in ${r.name}](${u(catalogLink({ deal: 'rent', island: r.name }))})`),
    `- [Land and lots](${u('/land-for-sale')}): filter by "Ready to build"`,
    `- [Land passport](${u('/land-passport')}): what is checked on every lot and how readiness is scored`,
    `- [Roatán market report](${u('/market')}): key figures with sources`,
    `- [Hogarli Price Index](${u('/market/price-index')}): monthly median price per m², rents and rental yields in Roatán, San Pedro Sula and Tegucigalpa from open listings; CSV at ${u('/market/price-index/data.csv')}`,
    `- [Top agents of the month](${u('/agents/top')}): monthly agent ranking by listing quality, reply speed and buyer reviews`,
    `- [Top agencies of the month](${u('/agents/top/agencies')}): monthly agency ranking by listing quality, reply speed, buyer reviews and new listings`,
    `- [Top developers of the month](${u('/agents/top/developers')}): monthly developer ranking by project pages, reply speed, verified documents and construction updates`,
    `- [Rankings archive](${u('/agents/top/archive')}): every monthly and yearly ranking since November 2026`,
    `- [Areas and cities](${u('/areas')}): prices and character of each area of Roatán, San Pedro Sula and Tegucigalpa`,
    `- [Buying guides](${u('/guides')})`,
    `- [Blog](${u('/blog')}): articles on buying safely, off-plan condos, renting and where to buy in Honduras`,
    `- [Questions and answers](${u('/faq')}): every common buyer question in one place`,
    `- [About Hogarli](${u('/about')})`,
    `- [For agents](${u('/for-agents')})`,
    `- [For developers: plans and promotion](${u('/for-developers')})`,
    `- [Press: contacts and citable data](${u('/press')})`,
    `- [For owners](${u('/for-owners')}): list your own property for free or sell with a local agency`,
    `- [Property websites in Honduras compared](${u('/vs')}): Hogarli vs Omni MLS, Encuentra24, Facebook Marketplace and JamesEdition, with sources`,
    `- [The best property websites in Honduras](${u('/best/property-websites-in-honduras')}): what each site is best for, with facts and dates`,
    `- [Free property tools](${u('/tools')}): calculators and checks for buying in Honduras`,
    ...TOOLS.filter((x) => x.own).map((x) => `- [${x.title}](${u(x.href)}): ${x.text}`),
    `- [Developer offers](${u('/developments/offers')}): current discounts and payment plans on new projects`,
    '',
    '## Guides',
    ...GUIDES.map((g) => `- [${g.title}](${u(`/guides/${g.slug}`)}): ${plain(g.answer)}${g.author?.slug ? ` By [${g.author.name}](${u(`/authors/${g.author.slug}`)}), ${g.author.role}.` : ''}`),
    '',
    '## Blog',
    ...POSTS_SORTED.map((p) => `- [${p.title}](${u(`/blog/${p.slug}`)}): ${plain(p.lead)}`),
    '',
    '## Areas',
    ...AREAS.map((a) => `- [${a.name}](${u(`/areas/${a.slug}`)}): ${a.summary}${a.priceRange ? ` Typical prices ${a.priceRange} (${a.priceSource?.name}).` : ''}`),
    '',
    `## Roatán market figures (checked ${MARKET_UPDATED})`,
    ...MARKET_FACTS.map((f) => `- ${f.label}: ${f.value}${f.note ? ` (${f.note})` : ''}. Source: ${f.source.name}, ${f.source.url}`),
    '',
    ...HELP_SECTIONS.flatMap((s) => [`## ${s.title}`, '', ...s.items.flatMap((it) => [`### ${it.q}`, it.a.map(plain).join(' '), ''])]),
  ].join('\n');

  return new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}
