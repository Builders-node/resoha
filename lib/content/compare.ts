/**
 * Сравнения «Hogarli vs …» (/vs и /vs/<slug>). Только проверяемые факты о конкурентах:
 * каждое число и утверждение — с датой проверки и источником. Чего не нашли на их сайте —
 * клетка `none` («Not found on their public site»), а не «нет». Перевод — lib/i18n/es/compare.ts,
 * ключ — английская строка (localizeContent). Меняя текст, правим и словарь.
 */

/** yes / no — проверено; part — частично; none — не нашли на публичном сайте на дату проверки. */
export type Cell = { v: 'yes' | 'no' | 'part' | 'none' | 'text'; text?: string };

/** Строки таблицы. Колонку Hogarli задаёт HOGARLI, конкурент заполняет только то, что проверено. */
export const ROWS = [
  { key: 'what', label: 'What it is' },
  { key: 'listings', label: 'Homes for sale in Honduras' },
  { key: 'mainland', label: 'Mainland cities (Tegucigalpa, San Pedro Sula, La Ceiba)' },
  { key: 'rentals', label: 'Long-term rentals' },
  { key: 'newBuilds', label: 'New developments with price lists' },
  { key: 'languages', label: 'English and Spanish' },
  { key: 'currency', label: 'Prices in US dollars and lempiras' },
  { key: 'priceHistory', label: 'Price history on each listing' },
  { key: 'market', label: 'Market data: price index and reports' },
  { key: 'land', label: 'Land passport: title, road, power, water' },
  { key: 'verified', label: 'Verified agent profiles' },
  { key: 'alerts', label: 'Saved-search alerts by email and WhatsApp' },
  { key: 'buyerCost', label: 'Cost for buyers' },
  { key: 'ownerCost', label: 'Cost to list for owners' },
  { key: 'agentCost', label: 'Cost for agents' },
] as const;
export type RowKey = typeof ROWS[number]['key'];

/** {live} в listings подставляет страница: живое число объявлений на продажу. */
export const HOGARLI: Record<RowKey, Cell> = {
  what: { v: 'text', text: 'Property portal for Honduras only: homes, condos, land, rentals and new developments' },
  listings: { v: 'text', text: '{live} live now' },
  mainland: { v: 'yes', text: 'Roatán and the Bay Islands plus the mainland' },
  rentals: { v: 'yes' },
  newBuilds: { v: 'yes', text: 'Price lists, construction progress and delivery track record' },
  languages: { v: 'yes', text: 'Every page in both languages' },
  currency: { v: 'yes', text: 'USD, HNL, CAD and EUR' },
  priceHistory: { v: 'yes' },
  market: { v: 'yes', text: 'Monthly price index and market report' },
  land: { v: 'yes' },
  verified: { v: 'yes' },
  alerts: { v: 'yes' },
  buyerCost: { v: 'text', text: 'Free' },
  ownerCost: { v: 'text', text: 'Free, no commission' },
  agentCost: { v: 'text', text: 'Free plan; paid plans for more listings' },
};

/** «Best for» Hogarli в подборке /best и на страницах /alternatives */
export const HOGARLI_BEST_FOR = 'Searching the whole Honduran market: homes, land, rentals and new developments';

export type Competitor = {
  slug: string;
  name: string;
  /** короткая подпись под названием на хабе */
  kind: string;
  /** «Best for …» в подборке /best и на страницах /alternatives — одна строка без глагола */
  bestFor: string;
  site: string;
  checked: string;
  /** лид под H1, без пересказа H1 */
  lead: string;
  /** ответ в одном абзаце (.answer) — то, что Google берёт в сниппет */
  answer: string;
  /** Description для сниппета, до 155 знаков */
  description: string;
  cells: Partial<Record<RowKey, Cell>>;
  chooseHogarli: string[];
  chooseThem: string[];
  /** что Hogarli делает иначе — карточки с иконкой */
  diffs: { icon: string; title: string; text: string }[];
  faq: { q: string; a: string }[];
  sources: { name: string; url: string }[];
};

export const COMPETITORS: Competitor[] = [
  {
    slug: 'omni-mls',
    name: 'Omni MLS',
    kind: 'Subscription MLS for agents in Latin America',
    bestFor: 'Agents who want an MLS membership and syndication to US portals',
    site: 'https://omnimls.com',
    checked: '2026-11-22',
    lead: 'Omni MLS is a listing service for agents across Latin America. Hogarli is a property portal built only for Honduras, for buyers, owners, agents and developers.',
    answer: 'Use Hogarli to search Honduras: it lists homes, land, rentals and new developments on Roatán and the mainland, in English and Spanish, free for buyers and owners. Omni MLS suits agents who want an MLS subscription with transaction tools and syndication to US portals; when we checked, it had 43 Honduras listings, all on the Bay Islands.',
    description: 'Hogarli vs Omni MLS for property in Honduras: listings, rentals, new developments, languages and costs compared side by side, with sources.',
    cells: {
      what: { v: 'text', text: 'MLS for agents in 18 countries, with a public search' },
      listings: { v: 'text', text: '43, all on the Bay Islands (22 Nov 2026)' },
      mainland: { v: 'no', text: 'No mainland listings found (22 Nov 2026)' },
      rentals: { v: 'no', text: 'No Honduras rentals found (22 Nov 2026)' },
      newBuilds: { v: 'none' },
      languages: { v: 'yes', text: 'Spanish, English and Portuguese' },
      priceHistory: { v: 'none' },
      market: { v: 'none' },
      land: { v: 'none' },
      verified: { v: 'part', text: 'Members are subscribing agents' },
      buyerCost: { v: 'text', text: 'Free to search' },
      ownerCost: { v: 'no', text: 'Owners cannot list; agents only' },
      agentCost: { v: 'text', text: 'From about US$18–29 a month in Latin America' },
    },
    chooseHogarli: [
      'You are buying, renting or selling in Honduras and want every type of property in one place.',
      'You need the mainland too: Tegucigalpa, San Pedro Sula, La Ceiba.',
      'You want new developments with price lists and construction progress.',
      'You are an owner and want to list for free without an agent.',
    ],
    chooseThem: [
      'You are an agent who wants an MLS membership with cooperation between agencies.',
      'You want your listings syndicated to Realtor.com, Properstar and JamesEdition.',
      'You use transaction tools: e-signatures, CMA reports, electronic lockboxes.',
    ],
    diffs: [
      { icon: 'pin', title: 'Built for Honduras', text: 'Areas, neighbourhoods, local prices and guides for Roatán, Utila, Guanaja and the mainland, not one country among eighteen.' },
      { icon: 'building', title: 'New developments', text: 'Projects with price lists by unit, payment plans, construction photos and a public record of whether developers deliver on time.' },
      { icon: 'key', title: 'Rentals and owners', text: 'Long-term rentals and listings from private owners sit next to agency listings, so buyers and tenants see the whole market.' },
      { icon: 'chart', title: 'Market data', text: 'A monthly price index, a market report with sources and price history on every listing.' },
    ],
    faq: [
      { q: 'Is Omni MLS a property portal for buyers?', a: 'Mostly no. Omni MLS is a multiple listing service that agents subscribe to; it has a public search, but its core is tools for agents. Hogarli is a portal for buyers, tenants, owners, agents and developers in Honduras.' },
      { q: 'How many Honduras listings does Omni MLS have?', a: 'When we checked on 22 November 2026, Omni MLS showed 43 listings in Honduras, all for sale and all on the Bay Islands (41 on Roatán, one each on Utila and Guanaja). Live numbers on Hogarli are on the [market report](/market).' },
      { q: 'Can an owner list on Omni MLS?', a: 'Omni MLS is sold as a subscription for real estate professionals. On Hogarli owners list their own property for free and take enquiries on their own WhatsApp; see [for owners](/for-owners).' },
      { q: 'Can I use both?', a: 'Yes. Many agents keep an MLS membership for cooperation and syndication abroad and publish the same listings on Hogarli to reach buyers searching Honduras. Hogarli imports listings from a file or a feed; see [for agents](/for-agents).' },
      { q: 'What does Omni MLS do better?', a: 'Its links with US MLSs and syndication to Realtor.com, Properstar and JamesEdition put listings in front of American buyers, and its subscription bundles transaction tools such as e-signatures and CMA reports. Hogarli does not offer US MLS syndication.' },
    ],
    sources: [
      { name: 'Omni MLS: search results for Honduras', url: 'https://omnimls.com/v/resultados/en-pais_honduras/' },
      { name: 'Omni MLS: subscription plans', url: 'https://omnimls.com/suscribete-a-omni-mls/' },
      { name: 'RESO: Omni MLS brings RESO to Latin America', url: 'https://www.reso.org/blog/omni-mls-brings-reso-latin-america/' },
    ],
  },
  {
    slug: 'encuentra24',
    name: 'Encuentra24',
    kind: 'Classifieds for Central America',
    bestFor: 'The largest number of listings, especially in Tegucigalpa and San Pedro Sula',
    site: 'https://www.encuentra24.com/honduras-es',
    checked: '2026-12-13',
    lead: 'Encuentra24 is a general classifieds site for Central America, with property next to cars, jobs and everything else. Hogarli is a portal only for property in Honduras.',
    answer: 'Encuentra24 has the bigger catalogue: 2,459 properties for sale in Honduras when we checked, most of them on the mainland, next to cars, jobs and other classifieds. Hogarli is built only for property: new developments with price lists, price history, a land passport, a monthly price index and verified agents, free for buyers and owners, in English and Spanish.',
    description: 'Hogarli vs Encuentra24 for property in Honduras: catalogue, rentals, new developments, market data and costs compared, with sources and dates.',
    cells: {
      what: { v: 'text', text: 'Classifieds for property, cars, jobs and more in Central America' },
      listings: { v: 'text', text: '2,459 for sale (13 Dec 2026)' },
      mainland: { v: 'yes' },
      rentals: { v: 'yes', text: 'Plus vacation rentals' },
      newBuilds: { v: 'part', text: 'A “New properties” section' },
      languages: { v: 'yes' },
      priceHistory: { v: 'none' },
      market: { v: 'none' },
      land: { v: 'none' },
      verified: { v: 'none' },
      buyerCost: { v: 'text', text: 'Free to search' },
      ownerCost: { v: 'text', text: 'See their pricing guide' },
      agentCost: { v: 'text', text: 'See their pricing guide' },
    },
    chooseHogarli: [
      'You want a site that is only about property, with filters and pages made for it.',
      'You are looking at a new development and want the price list, payment plan and construction progress.',
      'You are buying land and want to check title, road access, power and water before a visit.',
      'You want to know whether a price is fair: price history and a monthly price index.',
    ],
    chooseThem: [
      'You want the biggest number of listings, especially in Tegucigalpa and San Pedro Sula.',
      'You are also selling a car or furniture and want one account for everything.',
      'You are looking for vacation rentals.',
    ],
    diffs: [
      { icon: 'building', title: 'Projects, not just ads', text: 'Each development has its own page: units and prices, payment plans, construction updates by month and the developer’s delivery record.' },
      { icon: 'land', title: 'Land passport', text: 'Lots show title, road, power, water and permits in one checklist, so you know what to ask before driving out.' },
      { icon: 'chart', title: 'Is the price fair?', text: 'Price history on every listing, a monthly price index by city and a market report with sources.' },
      { icon: 'verified', title: 'Verified agents', text: 'Agents and agencies can verify their profile; buyers see the badge on cards and pages.' },
    ],
    faq: [
      { q: 'Is Hogarli an alternative to Encuentra24?', a: 'For property, yes. Encuentra24 is a general classifieds site; Hogarli is only about property in Honduras, with new developments, land checks, price history and market data. Many sellers publish on both.' },
      { q: 'Which has more listings in Honduras?', a: 'Encuentra24: on 13 December 2026 it showed 2,459 properties for sale in Honduras, including 1,115 houses, 709 plots of land and 378 apartments. Hogarli is younger and smaller; its live numbers are on the [market report](/market).' },
      { q: 'Is it free to publish?', a: 'On Hogarli owners list for free with no commission, and agents have a free plan. Encuentra24 publishes its prices in its own pricing guide; check it before you publish.' },
      { q: 'Does Encuentra24 have rentals?', a: 'Yes, long-term and vacation rentals. Hogarli has long-term rentals; for holiday rentals, check the numbers with the [rental yield calculator](/rental-yield-calculator).' },
      { q: 'Which is better for buying on Roatán?', a: 'Hogarli has area guides for Roatán, Utila and Guanaja, a price index and listings from local agencies in English and Spanish. Start with [areas](/areas) and the [buying guides](/guides).' },
    ],
    sources: [
      { name: 'Encuentra24: real estate for sale in Honduras', url: 'https://www.encuentra24.com/honduras-en/real-estate-for-sale' },
      { name: 'Encuentra24: map search', url: 'https://www.encuentra24.com/honduras-en/real-estate-for-sale/map' },
    ],
  },
  {
    slug: 'facebook-marketplace',
    name: 'Facebook Marketplace',
    kind: 'Free classifieds and groups inside Facebook',
    bestFor: 'Free, fast reach to a large local audience',
    site: 'https://www.facebook.com/marketplace/',
    checked: '2026-12-13',
    lead: 'In Honduras a lot of property is still sold through Facebook Marketplace and local groups. Here is how a search on Hogarli differs from a search on Facebook.',
    answer: 'Facebook Marketplace and local groups have the biggest audience in Honduras and cost nothing, but posts are not built for property: no map of areas, no price history, no project pages and posts slide out of the feed. Hogarli is free for buyers and owners too, and every listing stays searchable by area, price and type, with the agent or owner one tap away on WhatsApp.',
    description: 'Hogarli vs Facebook Marketplace for property in Honduras: search, listing quality, rentals, new developments and cost compared, plus when to use each.',
    cells: {
      what: { v: 'text', text: 'Free classifieds and groups inside Facebook' },
      listings: { v: 'text', text: 'No public count' },
      mainland: { v: 'yes' },
      rentals: { v: 'yes' },
      newBuilds: { v: 'none' },
      languages: { v: 'part', text: 'Posts are in whatever language the seller writes' },
      priceHistory: { v: 'none' },
      market: { v: 'none' },
      land: { v: 'none' },
      verified: { v: 'none' },
      alerts: { v: 'part', text: 'Facebook notifications' },
      buyerCost: { v: 'text', text: 'Free' },
      ownerCost: { v: 'text', text: 'Free' },
      agentCost: { v: 'text', text: 'Free; ads are paid' },
    },
    chooseHogarli: [
      'You want to search by area, price, bedrooms and type, on a map.',
      'You need the listing to stay findable for months, not slide out of a feed.',
      'You want to know who you are dealing with: agent profiles, agencies and reviews.',
      'You are buying from abroad and want every listing in English and Spanish.',
    ],
    chooseThem: [
      'You want the largest local audience for free and fast replies.',
      'You are selling something small or quick, or renting a room.',
      'You already belong to active groups for your town or neighbourhood.',
    ],
    diffs: [
      { icon: 'search', title: 'Search made for property', text: 'Filters for price, bedrooms, type and area, a map, and saved searches that alert you by email or WhatsApp.' },
      { icon: 'clock', title: 'Listings that stay', text: 'A listing keeps its own page and address, with price history, until the owner takes it down.' },
      { icon: 'users', title: 'Know who is selling', text: 'Agent and agency profiles with all their listings, reviews and a verification badge.' },
      { icon: 'globe', title: 'Two languages', text: 'The whole site in English and Spanish, with prices in dollars, lempiras, Canadian dollars or euros.' },
    ],
    faq: [
      { q: 'Is it safe to buy property from a Facebook post?', a: 'It can be, but check everything yourself: who the seller is, the registered title and the cadastral key, with a local attorney before any deposit. Read our [guide to buying in Honduras](/guides) and [what to check on land](/land-passport).' },
      { q: 'Why list on Hogarli if Facebook is free?', a: 'Hogarli is free too. A listing gets its own page that search engines index, shows on the map and in saved-search alerts, and does not disappear from a feed after a few days.' },
      { q: 'Can I post on both?', a: 'Yes, and many owners do. Share your Hogarli link in Facebook groups: buyers see the photos, the map and the price history in one place.' },
      { q: 'Does Hogarli have rentals like Marketplace?', a: 'Yes, long-term rentals of homes and condos. Owners list them for free; see [for owners](/for-owners).' },
      { q: 'How do I contact a seller on Hogarli?', a: 'Every listing has WhatsApp, a phone number or an enquiry form that goes straight to the agent or owner. Hogarli does not stand between you and the seller.' },
    ],
    sources: [
      { name: 'Facebook Marketplace', url: 'https://www.facebook.com/marketplace/' },
    ],
  },
  {
    slug: 'jamesedition',
    name: 'JamesEdition',
    kind: 'Global marketplace for luxury homes',
    bestFor: 'Luxury homes and wealthy buyers abroad',
    site: 'https://www.jamesedition.com',
    checked: '2026-12-13',
    lead: 'JamesEdition shows luxury homes, cars and yachts to buyers worldwide. Hogarli covers the whole Honduran market, from city apartments to beachfront villas.',
    answer: 'JamesEdition reaches wealthy buyers worldwide but shows only the top of the market in Honduras: 36 homes for sale when we checked, from about $487,000, all for sale. Hogarli covers the whole Honduran market at every price, with rentals, land, new developments and market data, in English and Spanish.',
    description: 'Hogarli vs JamesEdition for property in Honduras: price range, rentals, land, new developments and market data compared, with sources and dates.',
    cells: {
      what: { v: 'text', text: 'Global marketplace for luxury homes, cars and yachts' },
      listings: { v: 'text', text: '36, from about $487,000 (13 Dec 2026)' },
      rentals: { v: 'no', text: 'No Honduras rentals found (13 Dec 2026)' },
      newBuilds: { v: 'none' },
      languages: { v: 'yes', text: 'Plus German, French and Italian' },
      priceHistory: { v: 'none' },
      market: { v: 'none' },
      land: { v: 'none' },
      buyerCost: { v: 'text', text: 'Free to search' },
    },
    chooseHogarli: [
      'Your budget is under half a million dollars, or you are looking at land.',
      'You want rentals, new developments or the mainland as well as the islands.',
      'You want local market data: prices by area and a monthly price index.',
    ],
    chooseThem: [
      'You are selling or buying at the very top of the market.',
      'You want to reach wealthy buyers in Europe, North America and beyond.',
      'You are also shopping for a yacht or a car.',
    ],
    diffs: [
      { icon: 'wallet', title: 'Every price', text: 'From city apartments and lots to beachfront villas, so you can compare the whole market, not only the top of it.' },
      { icon: 'map', title: 'Local depth', text: 'Area guides for Roatán, the Bay Islands and the mainland, with typical prices and what to check.' },
      { icon: 'chart', title: 'Market data', text: 'A monthly price index, price history on every listing and a market report with sources.' },
      { icon: 'building', title: 'New developments', text: 'Projects with price lists, payment plans, construction updates and the developer’s delivery record.' },
    ],
    faq: [
      { q: 'Does JamesEdition list property in Honduras?', a: 'Yes, at the luxury end: on 13 December 2026 it showed 36 homes for sale in Honduras, priced from about $487,000 to $9.8 million, mostly on Roatán.' },
      { q: 'Is Hogarli only for cheaper property?', a: 'No. Hogarli lists property at every price, including beachfront villas on Roatán. See [West Bay](/areas/west-bay) and other [areas](/areas).' },
      { q: 'Can I find rentals on JamesEdition?', a: 'We found no rentals in Honduras there. Hogarli has long-term rentals of homes and condos.' },
      { q: 'Should a luxury seller use both?', a: 'Often yes: JamesEdition for an international luxury audience, Hogarli for buyers who search Honduras specifically and compare areas and prices.' },
    ],
    sources: [
      { name: 'JamesEdition: luxury homes for sale in Honduras', url: 'https://www.jamesedition.com/real_estate/honduras' },
    ],
  },
];

export const competitorBySlug = (slug: string) => COMPETITORS.find((c) => c.slug === slug);

/** Вопросы на хабе /vs. */
export const HUB_FAQ = [
  { q: 'What is the best property website in Honduras?', a: 'It depends on what you need. Facebook and Encuentra24 have the biggest audiences; Omni MLS and JamesEdition serve agents and the luxury end. Hogarli is built only for Honduras property, with rentals, land, new developments and market data, free for buyers and owners.' },
  { q: 'Is Hogarli free?', a: 'For buyers and owners, yes, with no commission. Agents have a free plan and paid plans for more listings; see [for agents](/for-agents).' },
  { q: 'How do you check the facts about other sites?', a: 'We read each site’s public pages and write down the date. Where we did not find a feature, the table says “Not found”, not “No”. If something has changed, write to us and we will correct it.' },
  { q: 'Can I publish on Hogarli and other sites at the same time?', a: 'Yes. Agents import listings from a file or a feed, and owners share their Hogarli link anywhere.' },
];
