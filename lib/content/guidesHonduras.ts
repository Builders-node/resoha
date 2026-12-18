import type { Guide } from './guides';
import { SOURCES } from './sources';

/**
 * Гайди для діаспори й материка: купівля зі США, кредити для гондурасців за кордоном,
 * Сан-Педро-Сула, Тегусігальпа і шахрайство. Відповідають на питання, які ставлять
 * ChatGPT/Perplexity англійською й іспанською; кожна цифра — з джерела в `sources`.
 * Іспанський переклад — lib/i18n/es/guidesHonduras.ts.
 */
const DISCLAIMER = 'This guide is general information, not legal, tax or financial advice. Fees, rates and rules change; confirm every step with a Honduran attorney (abogado y notario) or your bank before you pay anything.';

export const HONDURAS_GUIDES: Guide[] = [
  {
    slug: 'honduras-home-loans-for-hondurans-abroad',
    title: 'Home loans for Hondurans living abroad: Banhprovi rates and requirements in 2026',
    seoTitle: 'Home loans for Hondurans abroad: Banhprovi in 2026',
    short: 'Home loans from abroad',
    description: 'How Hondurans in the United States can finance a home in Honduras: Banhprovi rates for 2026, the documents banks ask for and how they compare with RAP and regular mortgages.',
    published: '2026-10-16',
    updated: '2026-10-16',
    answer: 'Hondurans living abroad can finance a home in Honduras with Banhprovi funds, the state housing bank’s money lent through Honduran banks; Banhprovi has also taken applications at mobile consulates in US cities. In 2026 the rate is 4% for social housing up to L1.3 million and 7% for middle-class housing up to L4 million, over up to 30 years. Regular bank mortgages averaged about 12.4% in February 2026.',
    keyFacts: [
      'Banhprovi in 2026: 4% for homes up to L1.3 million and 7% up to L4 million, with terms of up to 30 years.',
      'A L2 million loan at 7% costs about L13,306 a month before insurance, which adds roughly L600 to L1,200.',
      'The average bank housing rate was 12.37% in February 2026, down from 15.61% (Banco Central de Honduras).',
      'RAP housing loans cost 9% to 10.5%, up to L5 million over up to 30 years.',
    ],
    sections: [
      {
        h: 'How do Banhprovi loans work for migrants?',
        body: [
          'Banhprovi does not lend to you directly: its funds reach buyers through Honduran banks and other intermediaries. In November 2024 it offered Hondurans in the United States loans at 4% over 30 years for homes of up to L1.3 million, taking applications at mobile consulates.',
          'An earlier round drew more than 300 applications in the US. Many applicants already owned land in Honduras and wanted to build on it.',
          { quote: { text: "“We will have very competitive interest rates, and bonuses that are applied directly to the loan principal.”", by: "Sergio Amaya", role: "executive president of Banhprovi", via: "El Heraldo, October 24, 2026 · translated from Spanish", url: "https://www.elheraldo.hn/economia/banhprovi-proyecta-financiar-hasta-15-mil-viviendas-nuevos-recursos-prestamos-casas-HH32429248" } },
        ],
      },
      {
        h: 'How do the rates compare?',
        body: [
          { table: { head: ['Option', 'Rate', 'Maximum', 'Term'], rows: [
            ['Banhprovi, social housing', '4%', 'L1.3 million', 'up to 30 years'],
            ['Banhprovi, middle-class housing', '7%', 'L4 million', 'up to 30 years'],
            ['RAP', '9% – 10.5%', 'L5 million', 'up to 30 years'],
            ['Bank mortgage, average', '12.37%', 'set by the bank', 'set by the bank'],
          ] } },
          'Banhprovi and RAP figures are for 2026; the bank average is for February 2026.',
        ],
      },
      {
        h: 'Which documents do banks ask for?',
        body: [
          'The November 2024 programme for Hondurans in the US listed nine requirements. Among them:',
          { list: [
            'The property deed registered at the Instituto de la Propiedad, with a certificate that it is free of liens (libertad de gravamen).',
            'A valuation by an appraiser recognised by the banking regulator (CNBS).',
            'Six months of bank statements or pay stubs.',
            'A power of attorney registered at the Instituto de la Propiedad for the person who will sign for you in Honduras.',
          ] },
          'Requirements change from one programme to the next, so ask the bank for the current list before you gather papers. How to grant the power of attorney: [buying a house in Honduras from the USA](/guides/buying-property-in-honduras-from-the-us).',
          { quote: { text: "“Out of every ten clients, only two qualify with the banks, because of low income or because they appear in the credit bureau.”", by: "Yoselyn Paz", role: "real estate agent at Masscasa", via: "La Prensa, September 8, 2025 · translated from Spanish", url: "https://www.laprensa.hn/honduras/comprar-casa-honduras-ingresos-2025-GC27258970" } },
        ],
      },
      { h: 'Important', body: [{ note: DISCLAIMER }] },
    ],
    faq: [
      { q: 'Can I get a mortgage in Honduras if I live in the United States?', a: 'Yes. Honduran banks lend Banhprovi funds to Hondurans abroad, and Banhprovi has taken applications at mobile consulates in US cities. You usually need a representative in Honduras with a registered power of attorney.' },
      { q: 'What is the Banhprovi interest rate in 2026?', a: '4% for social housing up to L1.3 million and 7% for middle-class housing up to L4 million, with terms of up to 30 years.' },
      { q: 'Do I need a down payment?', a: 'It depends on the programme and the bank. An earlier Banhprovi round for migrants was advertised with no down payment; ask the bank what the current programme requires.' },
      { q: 'How much is the monthly payment on a L2 million loan?', a: 'About L13,306 a month at 7% over 30 years, before insurance, which adds roughly L600 to L1,200 a month.' },
    ],
    sources: [SOURCES.banhprovi2026, SOURCES.banhproviMigrants, SOURCES.banhprovi2023, SOURCES.rapBanhprovi, SOURCES.bankRates2026, SOURCES.quoteAmaya, SOURCES.quotePaz],
    related: ['buying-property-in-honduras-from-the-us', 'buying-property-in-san-pedro-sula', 'buying-property-in-tegucigalpa'],
  },
  {
    slug: 'buying-property-in-san-pedro-sula',
    title: 'Buying property in San Pedro Sula: prices, areas and flood risk in 2026',
    seoTitle: 'Buying property in San Pedro Sula: prices and areas',
    short: 'Buying in San Pedro Sula',
    description: 'What houses and land cost in San Pedro Sula, which areas are most sought after, how gated communities work and how to check flood risk before you buy.',
    published: '2026-10-16',
    updated: '2026-10-16',
    region: 'San Pedro Sula',
    answer: 'In San Pedro Sula the cheapest houses start around L2.5 million, and houses in the southwest and northwest start around L4 million (La Prensa, September 2025). Land averages about US$450 per square vara and costs US$475 to US$600 in El Potosí, Bellavista and El Pedregal. Most new building is in the northwest and southwest. Before buying, check the flood history: low-lying areas lost up to 70% of their value after storms Eta and Iota in 2020.',
    keyFacts: [
      'The cheapest houses cost about L2.5 million; in nearby Choloma and Villanueva, L1.5 to 2 million.',
      'Land averages about US$450 per square vara (1 vara² ≈ 0.7 m²); El Pedregal about US$600.',
      'About 35 projects were under way in mid-2026, including 15 to 20 towers, mostly in the northwest and southwest.',
      'After Eta and Iota, houses in flooded low-lying areas lost up to 70% of their value.',
    ],
    sections: [
      {
        h: 'How much do homes cost in San Pedro Sula?',
        body: [
          { table: { head: ['What', 'Price', 'Date'], rows: [
            ['Cheapest house in the city', 'about L2.5 million', 'Sep 2025'],
            ['House in the southwest or northwest', 'from about L4 million', 'Sep 2025'],
            ['House in Choloma or Villanueva', 'L1.5 – 2 million', 'Sep 2025'],
            ['Land, city average', 'about US$450 per vara²', 'Sep 2025'],
            ['Land in El Potosí / Bellavista / El Pedregal', 'US$475 / 550 / 600 per vara²', 'Sep 2025'],
          ] } },
          'Current asking prices per m² from open listings are in the [Hogarli Price Index](/market/price-index).',
          { quote: { text: "“In San Pedro Sula you can no longer find houses for less than four to five million lempiras.”", by: "Alejandro Puerto", role: "board member of the Colegio de Ingenieros Civiles de Honduras (CICH)", via: "La Prensa, August 4, 2026 · translated from Spanish", url: "https://www.laprensa.hn/honduras/alto-costo-suelo-vivienda-social-honduras-DE31603462" } },
        ],
      },
      {
        h: 'Where do people buy in San Pedro Sula?',
        body: [
          'The northwest, at the foot of the Merendón mountains, has long been the most expensive part of the city: lower Río de Piedras and Colonia Trejo led land prices in 2019. Gated residenciales such as Casa Maya, La Foresta, Bugambilia, El Potosí, El Pedregal, Merendón Hills, Villas Mackey, Ciudad Maya, Portofino, Ciudad Jaraguá and Bosques del Merendón are among the best known.',
          'New towers and projects are concentrated in the northwest and southwest. The Banco Central de Honduras is reported to rank San Pedro Sula first in private construction.',
        ],
      },
      {
        h: 'How do you choose a secure neighbourhood in San Pedro Sula?',
        body: [
          'Buyers in San Pedro Sula treat guards and CCTV as essential. In 2019 about 112 of the city’s 641 neighbourhoods had restricted access with gates or barriers, Jardines del Valle among them. The police said at the time that closing public streets is not legal, so ask who manages the gate, what the monthly fee is and whether the closure has a permit.',
        ],
      },
      {
        h: 'How do you check flood risk in San Pedro Sula?',
        body: [
          'The Sula valley floods. A year after storms Eta and Iota in November 2020, houses in the worst-hit low areas had lost up to 70% of their value. Areas named in reports include lower Chamelecón, Céleo González, Rivera Hernández, La Planeta in La Lima and parts of Choloma.',
          { list: [
            'Ask the seller and the neighbours whether the house flooded in 2020, and how deep the water was.',
            'Look for water marks on walls and new paint low on the walls.',
            'Compare the street level with the nearest river or drainage channel.',
          ] },
        ],
      },
      {
        h: 'What should you check before you sign in San Pedro Sula?',
        body: [
          'Check the title and liens at the Instituto de la Propiedad and use your own notary; see [real-estate scams in Honduras](/guides/honduras-real-estate-scams). Buying from abroad? Read [how to buy from the USA](/guides/buying-property-in-honduras-from-the-us).',
          { note: DISCLAIMER },
        ],
      },
    ],
    faq: [
      { q: 'How much does a house cost in San Pedro Sula?', a: 'The cheapest houses in the city start around L2.5 million, and houses in the southwest and northwest start around L4 million, according to La Prensa in September 2025. Choloma and Villanueva are cheaper, at L1.5 to 2 million.' },
      { q: 'What are the most expensive areas of San Pedro Sula?', a: 'The northwest near the Merendón: Río de Piedras, Colonia Trejo, El Pedregal, Bellavista and El Potosí, plus gated residenciales such as Merendón Hills and Bosques del Merendón.' },
      { q: 'Which areas of San Pedro Sula flooded with Eta and Iota?', a: 'Reports name lower Chamelecón, Céleo González, Rivera Hernández, La Planeta in La Lima and parts of Choloma. Houses in the worst-hit low areas lost up to 70% of their value.' },
    ],
    sources: [SOURCES.spsPrices2025, SOURCES.spsLand2019, SOURCES.spsBuild2026, SOURCES.spsGated, SOURCES.spsFloods, SOURCES.quotePuerto],
    related: ['buying-property-in-tegucigalpa', 'buying-property-in-honduras-from-the-us', 'honduras-real-estate-scams'],
  },
  {
    slug: 'buying-property-in-tegucigalpa',
    title: 'Buying property in Tegucigalpa: best areas, prices and landslide risk',
    seoTitle: 'Buying property in Tegucigalpa: areas, prices, risks',
    short: 'Buying in Tegucigalpa',
    description: 'The most sought-after areas of Tegucigalpa, what apartments and land have cost, where the city sees landslide risk and how to find current prices.',
    published: '2026-10-16',
    updated: '2026-10-16',
    region: 'Tegucigalpa',
    answer: 'Tegucigalpa’s most sought-after areas are in the east and northeast of the capital: Lomas del Guijarro, San Ignacio, El Hatillo, Las Hadas, Las Uvas and Lomas del Mayab, where most apartment towers are going up. Current asking prices per m² from open listings are in the Hogarli Price Index. The key check in the capital is landslide risk: the city counts 17 landslide zones covering 70 colonias, including La Guillén and El Berrinche.',
    keyFacts: [
      'Exclusive areas such as Lomas del Guijarro, Tepeyac and El Hatillo had land at L5,000 to 7,000 per square vara in 2019; the south (Loarque, Guacerique) L2,500 to 3,000.',
      'Apartments in new towers cost US$1,200 to 3,000 per m² in 2018, according to the construction chamber.',
      'About 200,000 people live in the 17 landslide zones mapped by the city.',
      'Towers of 18 to 22 floors are going up as land becomes more expensive.',
    ],
    sections: [
      {
        h: 'Where should you live in Tegucigalpa?',
        body: [
          { table: { head: ['Neighbourhood', 'What to know'], rows: [
            ['Lomas del Guijarro, Tepeyac, El Trapiche, San Ignacio, El Hatillo', 'The most exclusive areas; the highest land prices'],
            ['Las Hadas, Las Uvas, El Sauce', 'Upper-middle and upscale residential areas'],
            ['Lomas del Mayab, Bulevar Morazán, Bulevar Suyapa, Los Próceres, Miraflores', 'Where most apartment towers are built'],
            ['Las Uvas, Roble Oeste', 'Rising in value in 2019'],
            ['Loarque, Guacerique (south)', 'Lower land prices'],
            ['La Alameda, El Prado, the centre', 'Values falling in 2019 because of security and flooding'],
          ] } },
        ],
      },
      {
        h: 'What should you know about apartments and towers in Tegucigalpa?',
        body: [
          'High land prices have pushed developers to build up. In 2018 the construction chamber put new tower apartments at US$1,200 to 3,000 per m², and towers of 18 to 22 floors have since gone up in the Distrito Central. These are older figures: see current asking prices in the [Hogarli Price Index](/market/price-index).',
        ],
      },
      {
        h: 'How do you check landslide risk in Tegucigalpa?',
        body: [
          'Tegucigalpa is built on hills, and the city’s risk management office counts 17 landslide zones that cover 70 colonias, home to about 200,000 people. Areas named include El Berrinche (residents relocated in 1998), La Guillén (more than 700 people affected in 2022), Nueva Santa Rosa, El Reparto, Villa Delmi, Ciudad del Ángel, El Bosque, El Rincón and La Cabaña.',
          { list: [
            'Ask the municipality whether the lot is inside a mapped risk zone before you sign.',
            'Look for cracks in walls and floors, leaning walls and retaining walls that bulge.',
            'Ask the neighbours what happened in heavy rains.',
          ] },
        ],
      },
      {
        h: 'What should you check before you sign in Tegucigalpa?',
        body: [
          'Check the title and liens at the Instituto de la Propiedad and use your own notary; see [real-estate scams in Honduras](/guides/honduras-real-estate-scams).',
          { note: DISCLAIMER },
        ],
      },
    ],
    faq: [
      { q: 'What are the best areas to live in Tegucigalpa?', a: 'The most sought-after areas are in the east and northeast: Lomas del Guijarro, San Ignacio, El Hatillo, Las Hadas, Las Uvas, Tepeyac and Lomas del Mayab.' },
      { q: 'How much does an apartment cost per m² in Tegucigalpa?', a: 'The construction chamber put new tower apartments at US$1,200 to 3,000 per m² in 2018. For current asking prices, see the Hogarli Price Index, calculated monthly from open listings.' },
      { q: 'Which colonias of Tegucigalpa have landslide risk?', a: 'The city maps 17 landslide zones covering 70 colonias, including El Berrinche, La Guillén, Nueva Santa Rosa, El Reparto, Villa Delmi, Ciudad del Ángel, El Bosque, El Rincón and La Cabaña.' },
    ],
    sources: [SOURCES.tgcLand2019, SOURCES.tgcUpscale, SOURCES.tgcTowers, SOURCES.tgcRisk],
    related: ['buying-property-in-san-pedro-sula', 'buying-property-in-honduras-from-the-us', 'honduras-real-estate-scams'],
  },
  {
    slug: 'honduras-real-estate-scams',
    title: 'Real-estate scams in Honduras and how to check a property before you pay',
    seoTitle: 'Real-estate scams in Honduras: how to check a property',
    short: 'Avoiding scams',
    description: 'The property scams reported in Honduras, from fake Facebook listings to lots sold seven times, and the registry checks that protect you.',
    published: '2026-10-16',
    updated: '2026-10-16',
    answer: 'The most common property scams in Honduras are fake listings on social media using photos of other people’s homes, the same lot sold to several buyers, houses of owners living abroad sold with false papers, and lots on ejido or national land sold with a promise of papers later. Protect yourself with a certificación íntegra and a libertad de gravamen from the Instituto de la Propiedad, municipal checks, and a notary you chose yourself, and never pay a deposit before those checks.',
    keyFacts: [
      'One lot was “sold” to seven different people, with deposits of L500,000 to L1.5 million.',
      'In September 2025 prosecutors charged a man who sold land and houses through Facebook ads and collected more than L2 million.',
      'A US government report cited estimates that about 80% of private land in Honduras is untitled or wrongly titled.',
      'A certificación íntegra costs L300 and a libertad de gravamen L200 at the Instituto de la Propiedad.',
    ],
    sections: [
      {
        h: 'What are the most common property scams in Honduras?',
        body: [
          { list: [
            '**Fake listings.** Scammers pose as owners and post homes they do not own on social media, using other people’s photos, then ask for a deposit.',
            '**One lot, many buyers.** The same lot is sold to several people, each paying a deposit.',
            '**Houses of owners abroad.** People move in as tenants, put the utilities in their names, forge ownership papers and sell the house.',
            '**Ejido or national land.** Lots on municipal (ejido) or national land are sold with a promise of “papers later”. Without a municipal document the buyer gets nothing.',
            '**Too-good deals with pressure.** A low price and a demand to pay today so you “do not lose it”.',
          ] },
        ],
      },
      {
        h: 'How do you check a property before you pay?',
        body: [
          { ordered: true, list: [
            'Ask for the deed and the registry number, and the seller’s DNI.',
            'Order a **certificación íntegra** (L300) from the Instituto de la Propiedad and compare the registered owner with the seller’s DNI.',
            'Order a **constancia de libertad de gravamen** (L200) to see mortgages, liens and seizures.',
            'Have your notary check the chain of title (tracto sucesivo): every past sale should be registered in order.',
            'Confirm with the municipality that the land is not ejido or national land, check the cadastre, and ask for the seller’s solvencia municipal.',
            'Sign before a notary you chose yourself and pay only after these checks, to an account in the registered owner’s name.',
          ] },
          'The Instituto de la Propiedad runs an online registry system (SURE), so a notary can usually pull these certificates without a trip to the office.',
          "Attorney Anesa Norales told La Prensa that the seller must show you the cadastral map, the cadastral key and the appraisal, and that these are not issued while the property owes money:",
          { quote: { text: "“If the owner has debts, they will not be given these three things, which means the property is in arrears.”", by: "Anesa Norales", role: "attorney at Bufete Jurídico Norales y Asociados", via: "La Prensa, November 20, 2026 · translated from Spanish", url: "https://www.laprensa.hn/portada/estafas-compra-venta-terrenos-honduras-HP32683895" } },
        ],
      },
      {
        h: 'What are the red flags of a property scam?',
        body: [
          { list: [
            'The seller cannot meet you or will not show the original deed.',
            'The name on the registry certificate is not the seller’s, and there is no registered power of attorney.',
            'You are asked to pay a deposit by transfer to a third person or in cash before any check.',
            'The price is far below similar homes in the area. Compare with the [Hogarli Price Index](/market/price-index).',
          ] },
        ],
      },
      {
        h: 'How Hogarli helps',
        body: [
          'Every listing on Hogarli links to the agency that holds it, so you know who you are dealing with. Land listings carry a [land passport](/land-passport) that shows which facts about the title, access and utilities have been confirmed and when. If a listing looks wrong, use the report button on its page and our team will review it.',
          { note: DISCLAIMER },
        ],
      },
    ],
    faq: [
      { q: 'How do I know a property in Honduras is not sold twice?', a: 'Order a certificación íntegra and a libertad de gravamen from the Instituto de la Propiedad just before you pay, check that the registered owner matches the seller’s DNI, and have your own notary register the deed straight after signing.' },
      { q: 'What is ejido land?', a: 'Ejido land belongs to the municipality. Lots on ejido land are often sold with a promise of papers later; without a municipal title document the buyer acquires nothing.' },
      { q: 'Can I check the property registry online?', a: 'The Instituto de la Propiedad runs an online registry system called SURE. In practice your notary orders the certificación íntegra and libertad de gravamen for you.' },
      { q: 'What should I do if I was scammed?', a: 'File a complaint with the Ministerio Público and keep every message, receipt and transfer record. In 2025 prosecutors charged a man who sold properties through fake Facebook ads.' },
    ],
    sources: [SOURCES.scamSocial, SOURCES.scamFacebook2025, SOURCES.scam2017, SOURCES.ejidoSale, SOURCES.usLand2026, SOURCES.ipFees, SOURCES.ipSure, SOURCES.quoteNorales],
    related: ['buying-property-in-honduras-from-the-us', 'how-to-check-land-title-in-roatan', 'buying-property-in-san-pedro-sula'],
  },
  {
    slug: 'roatan-vs-costa-rica-panama-belize-mexico',
    title: 'Roatán vs Costa Rica, Panama, Belize and Mexico: where to buy by the sea',
    seoTitle: 'Roatán vs Costa Rica, Panama, Belize, Mexico: buying by the sea',
    short: 'Roatán vs other countries',
    description: 'A side-by-side comparison for Americans and Canadians buying a home by the Caribbean or Pacific: who may own beachfront, closing costs, yearly property tax and the income you need for a retiree visa.',
    published: '2026-12-12',
    updated: '2026-12-18',
    checked: '2026-12-18',
    // порівняння країн для тих, хто їде зі США й Канади; правила власності й резидентства — з законів і сайтів міграційних служб, податки — з Rio Times 2026 і Global Property Guide
    answer: 'Roatán has the lowest closing costs and yearly property tax of the five, and a retiree visa from US$1,500 a month, but a foreigner may own only one home on up to 3,000 m² there. Belize lets foreigners own beachfront freehold outright but charges about 8% stamp duty. Costa Rica keeps the first 200 m from the high-tide line out of foreign hands, Mexico requires a bank trust (fideicomiso) within 50 km of the coast, and Panama sits in between with a 2% transfer tax.',
    keyFacts: [
      'Transfer tax: 1.5% in Honduras and Costa Rica, 2% in Panama, 1.5–5.5% (ISAI) in Mexico depending on the state, and 8% stamp duty in Belize above the first BZ$20,000.',
      'Yearly property tax: about 0.35% of cadastral value in Honduras, 0.25% in Costa Rica, 0.05–0.3% in Mexico; in Panama a primary home is exempt on the first US$120,000.',
      'Retiree visa income: US$1,000 a month in Costa Rica and Panama, US$1,500 in Honduras, US$2,000 in Belize, about US$4,500 for temporary residence in Mexico.',
      'From December 2026 Air Canada flies nonstop to Roatán from Montreal and Toronto in the winter season.',
    ],
    sections: [
      {
        h: 'How do Roatán, Costa Rica, Panama, Belize and Mexico compare?',
        body: [
          '**Short answer:** No country wins on every line. Roatán is cheapest to buy into and to hold; Belize is the simplest for owning a beachfront lot outright; Costa Rica and Panama have the lowest income bar for retirees.',
          { table: {
            head: ['', 'Roatán (Honduras)', 'Costa Rica', 'Panama', 'Belize', 'Mexico (coast)'],
            rows: [
              ['Can a foreigner own beachfront?', 'Yes, one home up to 3,000 m² in a tourist zone', 'Not the first 200 m: 50 m are public, 150 m by concession only', 'Yes, except the first 22 m of beach', 'Yes, freehold', 'Only through a bank trust (fideicomiso)'],
              ['Transfer tax', '1.5%', '1.5% + about 0.5% stamp duty', '2%', '8% stamp duty', '1.5–5.5% ISAI'],
              ['Total closing costs', 'about 5%', 'about 3.5–5% with notary', 'about 4%', '8% plus attorney and title insurance', '5–10%'],
              ['Yearly property tax', 'about 0.35%', '0.25%', '0 on a primary home up to US$120,000', 'small land tax, set each year', '0.05–0.3%'],
              ['Retiree visa, income a month', 'US$1,500', 'US$1,000', 'US$1,000', 'US$2,000 (age 40+)', 'about US$4,500'],
            ],
          } },
          { note: 'Figures are the published 2026 rates and typical ranges reported by the sources below. Totals depend on price, notary and bank; confirm them with a local attorney before you sign.' },
        ],
      },
      {
        h: 'Can foreigners own property by the sea?',
        body: [
          '**Short answer:** Check the coastal rule first, because it decides what you will actually own.',
          { list: [
            '**Honduras:** the Constitution reserves coastal and island land for Hondurans by birth, but Decree 90-90 lets a foreigner buy one home on up to 3,000 m² in a declared tourist or urban zone. Read [the 3,000 m² rule](/guides/can-foreigners-buy-property-in-roatan).',
            '**Costa Rica:** the 200 m Maritime Zone is not freehold. A concession in the inner 150 m is refused to foreigners with less than five years of residence and to foreign-controlled companies.',
            '**Panama:** foreigners may own, except within 10 km of a border; the first 22 m of beach cannot be private.',
            '**Belize:** foreigners hold freehold on the same terms as Belizeans.',
            '**Mexico:** within 50 km of the coast you hold the home through a bank trust, with a set-up cost of roughly US$2,000–3,000 and a yearly trustee fee of about US$500–1,000.',
          ] },
        ],
      },
      {
        h: 'What does it cost to buy and keep a property?',
        body: [
          '**Short answer:** On a US$300,000 home, closing costs run from about US$11,000–16,000 in Roatán, Costa Rica or Panama to more than US$24,000 in Belize.',
          'Roatán: transfer tax 1.5% (by law the seller’s, often paid by the buyer), registry about 0.15% and notary 1–3%, about 5.2% in total. Our [closing costs guide](/guides/roatan-closing-costs) breaks it down.',
          'Yearly holding costs are low in all five. In Panama a primary home below US$120,000 pays no property tax; a second home pays 0.6% above US$30,000. Mexico adds the trustee fee on the coast.',
          'For current asking prices in Roatán, see the [Hogarli Price Index](/market/price-index): median price per m², rents and gross rental yields, updated monthly.',
        ],
      },
      {
        h: 'How do you get residency?',
        body: [
          '**Short answer:** A pension of US$1,000–1,500 a month qualifies you in Costa Rica, Panama or Honduras; Belize asks for US$2,000 and Mexico far more.',
          'In Honduras, the pensionado route needs US$1,500 a month from a lifelong pension, and the rentista route US$2,500. Both must arrive through a Honduran bank, and cards are renewed yearly.',
          'Panama asks a pensionado for US$1,000 a month for life, or US$750 if you also own property worth more than US$100,000. Mexican consulates ask for about US$4,500 a month for temporary residence, and each consulate publishes its own figure.',
          'Roatán is reached nonstop from several US hubs, and from December 2026 from Montreal and Toronto with Air Canada in winter. Belize and Cancún are similarly close to the US South.',
        ],
      },
      {
        h: 'Which place suits you best?',
        body: [
          { list: [
            '**Roatán:** buyers who want reef diving, English spoken on the island, low holding costs and one home rather than land.',
            '**Costa Rica:** buyers who want a large expat community and can live a little back from the beach.',
            '**Panama:** retirees who want a low income bar, the US dollar and a big city nearby.',
            '**Belize:** buyers who want beachfront freehold in their own name and accept higher stamp duty.',
            '**Mexico:** buyers who want the most choice and flights, and accept a bank trust on the coast.',
          ] },
          { quote: { text: "“We are also very interested in tourism investment, especially in Roatán, Bay Islands, and we have five projects about to start.”", by: "Epaminondas Marinakys", role: "executive secretary of the National Investment Council (CNI)", via: "El Heraldo, May 27, 2026 · translated from Spanish", url: "https://www.elheraldo.hn/honduras/epaminondas-marinakys-anuncia-roatan-iniciarse-cinco-proyectos-turismo-CI30832473" } },
        ],
      },
    ],
    faq: [
      { q: 'Is Roatán cheaper than Costa Rica?', a: 'To buy into and to hold, usually yes: closing costs are about 5% and the yearly tax about 0.35% of cadastral value. Asking prices vary a lot by area in both, so compare specific homes rather than country averages.' },
      { q: 'Can I own a beachfront lot on Roatán as a foreigner?', a: 'You may own one home on up to 3,000 m² in a declared tourist zone. For a larger plot or a second home, ask a Honduran attorney which route applies to you before you sign anything.' },
      { q: 'Which country has the easiest retiree visa?', a: 'Costa Rica and Panama ask for US$1,000 a month from a pension, Honduras for US$1,500 and Belize for US$2,000. Mexico asks for far more on paper.' },
    ],
    sources: [SOURCES.decree9090, SOURCES.sgjdPensionado, SOURCES.sgjdRentista, SOURCES.crLey6043, SOURCES.crLey8764, SOURCES.rtCrBuy2026,
      SOURCES.paJubilado, SOURCES.gpgPanamaBuy, SOURCES.bzQrp, SOURCES.rtBzBuy2026, SOURCES.mxLie, SOURCES.mxResidency, SOURCES.rtMxBuy2026, SOURCES.airCanadaRoatan, SOURCES.quoteMarinakys],
    related: ['can-foreigners-buy-property-in-roatan', 'roatan-closing-costs', 'buying-property-in-honduras-from-the-us'],
  },
];
