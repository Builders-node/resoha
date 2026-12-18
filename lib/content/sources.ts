/**
 * Зовнішні джерела цифр, на які посилаються гайди, сторінки районів і звіт по ринку.
 * Цифра без джерела на сайт не потрапляє: і Google, і AI-пошук цитують те, що можна перевірити.
 */
export type Source = { name: string; title: string; url: string };

export const SOURCES = {
  buyingRoatan: {
    name: 'Buying Roatan',
    title: 'Buying a home in Roatán: June 2026 market summary',
    url: 'https://buyingroatan.com/blog/buying-a-home-in-roatan-june-2026-market-summary/',
  },
  latMarket: {
    name: 'The LatInvestor',
    title: 'Roatán Island real-estate market analysis, 2026',
    url: 'https://thelatinvestor.com/blogs/news/roatan-island-real-estate-market',
  },
  latRisks: {
    name: 'The LatInvestor',
    title: 'Risks and pitfalls of buying on Roatán',
    url: 'https://thelatinvestor.com/blogs/news/roatan-island-risks-pitfalls',
  },
  latTaxes: {
    name: 'The LatInvestor',
    title: 'Roatán property taxes and fees',
    url: 'https://thelatinvestor.com/blogs/news/roatan-island-property-taxes-fees',
  },
  gpg: {
    name: 'Global Property Guide',
    title: 'Honduras buying guide: transaction costs and restrictions',
    url: 'https://www.globalpropertyguide.com/Latin-America/Honduras/Buying-Guide',
  },
  decree9090: {
    name: 'Tribunal Superior de Cuentas (Honduras)',
    title: 'Decreto 90-90: Ley para la Adquisición de Bienes Urbanos en las Áreas que delimita el Artículo 107 de la Constitución',
    url: 'https://www.tsc.gob.hn/web/leyes/Ley%20para%20la%20Adquisicion%20de%20Bienes%20Urbanos%20en%20las%20Areas%20que...%20%28Decreto%2090-90%29%20%2808%29.pdf',
  },
  figueroa: {
    name: 'Tomas Figueroa',
    title: 'Roatán real-estate market 2026',
    url: 'https://www.tomasfigueroa.com/roatan-market',
  },
  airdna: {
    name: 'AirDNA',
    title: 'Short-term rental data: Roatán, Islas de la Bahía',
    url: 'https://www.airdna.co/vacation-rental-data/app/hn/roatan/islas-de-la-bahia/overview',
  },
  cruise: {
    name: 'Revista E&N',
    title: 'Two of the world’s largest cruise ships arrive in Roatán (March 2025)',
    url: 'https://www.revistaeyn.com/centroamericaymundo/dos-de-los-cruceros-mas-grandes-del-mundo-llegan-a-roatan-honduras-GC25148952',
  },
  flights: {
    name: 'FlightConnections',
    title: 'Direct flights to Roatán (RTB)',
    url: 'https://www.flightconnections.com/flights-to-coxen-hole-rtb',
  },
  encuentra: {
    name: 'Encuentra24',
    title: 'Property for sale in Roatán, Islas de la Bahía',
    url: 'https://www.encuentra24.com/honduras-es/bienes-raices-venta-de-propiedades-en-islas/islas-de-la-bahia-roatan',
  },
  nhcClimo: {
    name: 'National Hurricane Center (NOAA)',
    title: 'Tropical cyclone climatology: the Atlantic hurricane season',
    url: 'https://www.nhc.noaa.gov/climo/',
  },
  nhcMitch: {
    name: 'National Hurricane Center (NOAA)',
    title: 'Tropical cyclone report: Hurricane Mitch, 22 October – 5 November 1998',
    url: 'https://www.nhc.noaa.gov/data/tcr/AL131998_Mitch.pdf',
  },
  nhcEta: {
    name: 'National Hurricane Center (NOAA)',
    title: 'Tropical cyclone report: Hurricane Eta, 31 October – 13 November 2020',
    url: 'https://www.nhc.noaa.gov/data/tcr/AL292020_Eta.pdf',
  },
  nhcIota: {
    name: 'National Hurricane Center (NOAA)',
    title: 'Tropical cyclone report: Hurricane Iota, 13–18 November 2020',
    url: 'https://www.nhc.noaa.gov/data/tcr/AL312020_Iota.pdf',
  },
  westBayBeach: {
    name: 'West Bay Tours',
    title: 'The best beach in Roatán: West Bay Beach',
    url: 'https://roatan.westbaytours.com/the-best-beach-in-roatan-west-bay-beach/',
  },
  snorkelWestEnd: {
    name: 'Snorkeling Report',
    title: 'Snorkeling at West End and Half Moon Bay, Roatán',
    url: 'https://www.snorkeling-report.com/spot/snorkeling-west-end-roatan/',
  },
  fodorsSights: {
    name: 'Fodor’s Travel',
    title: 'Best sights in Roatán and the Bay Islands',
    url: 'https://www.fodors.com/world/mexico-and-central-america/honduras/roatan-and-the-bay-islands/things-to-do/sights',
  },
  fodorsFood: {
    name: 'Fodor’s Travel',
    title: 'Best restaurants in Roatán',
    url: 'https://www.fodors.com/world/mexico-and-central-america/honduras/roatan-and-the-bay-islands/places/roatan/restaurants',
  },
  westEndFood: {
    name: 'Sally Sees',
    title: 'Restaurants in West End, Roatán (2025)',
    url: 'https://sallysees.com/restaurants-in-west-end-roatan/',
  },
  blackPearl: {
    name: 'Top 100 Golf Courses',
    title: 'Black Pearl at Pristine Bay',
    url: 'https://www.top100golfcourses.com/golf-course/black-pearl-at-pristine-bay',
  },
  canadaHonduras: {
    name: 'Government of Canada',
    title: 'Travel advice and advisories for Honduras',
    url: 'https://travel.gc.ca/destinations/honduras',
  },
  nhcSeason: {
    name: 'U.S. National Hurricane Center',
    title: 'Tropical cyclone climatology: Atlantic hurricane season',
    url: 'https://www.nhc.noaa.gov/climo/',
  },
  cemesa: {
    name: 'CEMESA Roatán',
    title: 'Hospital CEMESA Roatán, Brick Bay',
    url: 'https://cemesaroatan.com/',
  },
  woodMedical: {
    name: 'Hospital Wood Medical Center',
    title: 'Hospital Wood Medical Center, Coxen Hole',
    url: 'https://www.hospitalwoodmedicalcenter.com/',
  },
  creeRoatan: {
    name: 'CREE (Comisión Reguladora de Energía Eléctrica)',
    title: 'Tarifas vigentes Roatán (RECO), September–November 2026',
    url: 'https://www.cree.gob.hn/tarifas-vigentes-roatan/',
  },
  creeRecoSummary: {
    name: 'CREE (Comisión Reguladora de Energía Eléctrica)',
    title: 'Resumen informe trimestral de tarifas RECO',
    url: 'https://www.cree.gob.hn/resumen-informe-trimestral-de-tarifas-reco/',
  },
  maxcom: {
    name: 'MAXCOM',
    title: 'Residential internet plans, Roatán',
    url: 'https://www.maxcom.hn/',
  },
  hogarliWestEnd: {
    name: 'Hogarli',
    title: 'West End area page and listings, checked November 12, 2026',
    url: 'https://www.hogarli.com/areas/west-end',
  },
  hogarliWestBay: {
    name: 'Hogarli',
    title: 'West Bay area page and listings, checked November 12, 2026',
    url: 'https://www.hogarli.com/areas/west-bay',
  },
  hogarliSandyBay: {
    name: 'Hogarli',
    title: 'Sandy Bay area page and listings, checked November 30, 2026',
    url: 'https://www.hogarli.com/areas/sandy-bay',
  },
  hogarliFrenchHarbour: {
    name: 'Hogarli',
    title: 'French Harbour and central-coast area page, checked November 30, 2026',
    url: 'https://www.hogarli.com/areas/french-harbour',
  },
  anthonysKeyRims: {
    name: "Anthony's Key Resort",
    title: 'RIMS marine-science facility in Sandy Bay, checked November 30, 2026',
    url: 'https://anthonyskey.com/rims/',
  },
  roatanYachtClub: {
    name: 'Roatan Yacht Club',
    title: 'Marina, hotel and restaurant in French Harbor, checked November 30, 2026',
    url: 'https://www.roatanyachtclub.com/',
  },
  hcchApostille: {
    name: 'HCCH',
    title: 'Apostille Convention status table: Honduras, in force since 30 September 2004',
    url: 'https://www.hcch.net/en/instruments/conventions/status-table/?cid=41',
  },
  banhproviUs: {
    name: 'La Prensa',
    title: 'BANHPROVI housing credit requirements for Hondurans in the United States (November 2024)',
    url: 'https://www.laprensa.hn/economia/requisitos-fondos-banhprovi-vivienda-estados-unidos-honduras-migrantes-DH22619219',
  },
  latTguSqm: {
    name: 'The LatInvestor',
    title: 'Price per square metre in Tegucigalpa, 2026',
    url: 'https://thelatinvestor.com/blogs/news/square-meter-tegucigalpa',
  },
  tguWaterRationing: {
    name: 'El Heraldo',
    title: 'Tegucigalpa faces a water crisis and tightens rationing (August 2026)',
    url: 'https://www.elheraldo.hn/tegucigalpa/tegucigalpa-afronta-crisis-agua-endurecen-racionamiento-JE31712597',
  },
  tguWaterTrucks: {
    name: 'La Tribuna',
    title: 'Dams fall to critical levels and the cost of water in the colonias soars (August 2026)',
    url: 'https://www.latribuna.hn/2026/08/26/represas-caen-a-niveles-criticos-y-se-dispara-el-costo-del-agua-en-las-colonias/',
  },
  tguLandslideRisk: {
    name: 'El Heraldo',
    title: 'About 600 colonias in the capital at risk from rain and landslides (May 2026)',
    url: 'https://www.elheraldo.hn/tegucigalpa/600-colonias-capital-riesgo-lluvias-derrumbes-MM30873870',
  },
  rapBanhprovi: {
    name: 'El Heraldo',
    title: 'RAP vs. Banhprovi: rates, terms and requirements for housing loans in Honduras (April 2026)',
    url: 'https://www.elheraldo.hn/elheraldoplus/fondos-rap-banhprovi-tasas-plazos-requisitos-prestamo-vivienda-BI30387314',
  },
  laprensaSpsPrices: { name: 'La Prensa (Honduras)', title: 'Crisis inmobiliaria: altos precios y poca oferta de casas y terrenos en San Pedro Sula (September 2025)', url: 'https://www.laprensa.hn/honduras/crisis-inmobiliaria-san-pedro-sula-precios-viviendas-OE27234857' },
  laprensaSpsTowers: { name: 'La Prensa (Honduras)', title: 'San Pedro Sula crece para arriba: precios de las nuevas torres residenciales (March 2026)', url: 'https://www.laprensa.hn/fotogalerias/honduras/san-pedro-sula-torres-residenciales-precios-vivienda-vertical-EG29589836' },
  laprensaSpsRents: { name: 'La Prensa (Honduras)', title: 'Casas en San Pedro Sula desde $1,000: alquileres en dólares y altos precios (November 2025)', url: 'https://www.laprensa.hn/fotogalerias/honduras/honduras-alquileres-dolares-altos-precios-sector-inmobiliario-MN28161937' },
  heraldoIotaSula: { name: 'El Heraldo (Honduras)', title: 'Pesadilla sufren en el valle de Sula tras el paso de Iota y Eta (November 2020)', url: 'https://www.elheraldo.hn/pais/1423688-468/pesadilla-sufren-en-el-valle-de-sula-tras-el-paso-de-iota' },
  finBanhproviFunds: { name: 'El Heraldo', title: 'Banhprovi housing funds in 2026 and how to apply (1 July 2026)', url: 'https://www.elheraldo.hn/fotogalerias/honduras/hay-fondos-en-banhprovi-para-comprar-vivienda-2026-asi-puede-aplicar-KI31280864' },
  finBanhproviShortage: { name: 'La Prensa', title: 'Banhprovi faces a funding shortfall for housing loans (20 July 2026)', url: 'https://www.laprensa.hn/honduras/banhprovi-sin-fondos-creditos-vivienda-honduras-IC31445591' },
  finBanhproviCaf: { name: 'El Heraldo', title: 'When Banhprovi funds will reach private banks for housing loans (25 July 2026)', url: 'https://www.elheraldo.hn/fotogalerias/honduras/cuando-estaran-disponibles-fondos-de-banhprovi-en-la-banca-privada-para-prestamos-vivienda-2026-MG31514282' },
  finRapVsBanhprovi: { name: 'El Heraldo', title: 'RAP vs. Banhprovi: rates, terms and requirements for a housing loan (28 April 2026)', url: 'https://www.elheraldo.hn/elheraldoplus/fondos-rap-banhprovi-tasas-plazos-requisitos-prestamo-vivienda-BI30387314' },
  finRapRates: { name: 'Tu Nota', title: 'RAP lowers housing loan rates (8 April 2026)', url: 'https://www.tunota.com/economia/interes-vivienda-social-rap-porcentajes-2026-04-08' },
  finSeviahPlan: { name: 'La Prensa', title: 'Secretaría de Vivienda proposes subsidies of up to L82,500 (21 July 2026)', url: 'https://www.laprensa.hn/honduras/seviah-subsidios-vivienda-social-plan-inclusion-financiera-2026-2030-NA31469985' },
  finSeviahBono: { name: 'La Prensa', title: 'Francis Argeñal (Seviah) on the 100% housing bonus (24 June 2026)', url: 'https://www.laprensa.hn/premium/francis-argenal-familias-medio-salario-bono-vivienda-terreno-pobreza-HB31211987' },
  finBankRates: { name: 'El Heraldo', title: 'Average lending rate falls in Honduras (27 July 2026)', url: 'https://www.elheraldo.hn/economia/dineroynegocios/tasa-interes-activa-baja-honduras-quienes-favorece-caida-OE31531609' },
  finIncome: { name: 'La Prensa', title: 'A L50,000 salary is not enough to buy a house in Honduras (8 September 2025)', url: 'https://www.laprensa.hn/honduras/comprar-casa-honduras-ingresos-2025-GC27258970' },
  finLatMortgage: { name: 'The LatInvestor', title: 'Getting a mortgage in Honduras as a foreigner', url: 'https://thelatinvestor.com/blogs/news/honduras-mortgage' },
  nrcHlp: { name: 'Norwegian Refugee Council', title: 'Nowhere is safe: housing, land and property rights in Honduras', url: 'https://www.nrc.no/globalassets/pdf/reports/nowhere-is-safe/nowhere-is-safe---hlp-rights-for-persons-affected-by-displacement-in-honduras.pdf' },
  heraldoLots: { name: 'El Heraldo', title: 'Alcaldía de Choluteca tras urbanizaciones ilegales (July 2017)', url: 'https://www.elheraldo.hn/pais/1094280-468/alcald%C3%ADa-de-choluteca-tras-urbanizaciones-ilegales' },
  latForeigners: { name: 'The LatInvestor', title: 'Buying real estate in Honduras as a foreigner', url: 'https://thelatinvestor.com/blogs/news/honduras-foreigner-rights' },
  numbeoRoatan: { name: 'Numbeo', title: 'Cost of living in Roatán, Honduras (updated November 2025)', url: 'https://www.numbeo.com/cost-of-living/in/Roatan-Honduras' },
  expatExchangeRoatan: { name: 'Expat Exchange', title: 'Cost of living in Roatán', url: 'https://expatexchange.com/article/8396/Cost-of-Living-in-Roatan-Cost-of-Living-in-Roatan' },
  intLivingRoatan: { name: 'International Living', title: 'Roatán, Honduras: cost of living and retirement (updated January 2026)', url: 'https://internationalliving.com/countries/honduras/roatan-honduras/' },
  lioRoatan: { name: 'Live and Invest Overseas', title: 'Roatán, Honduras country hub: cost of living and residency', url: 'https://www.liveandinvestoverseas.com/country-hub/honduras/roatan/' },
  latExpat: { name: 'The LatInvestor', title: 'Roatán Island expat guide (updated September 2026)', url: 'https://thelatinvestor.com/blogs/news/roatan-island-expat-guide' },
  sgjdPensionado: { name: 'Secretaría de Gobernación, Justicia y Descentralización (Honduras)', title: 'Requisitos para obtener residencia en calidad de pensionado', url: 'https://www.sgjd.gob.hn/servicios-y-gestiones-web/requisitos/servicios-de-atencion-al-ciudadano/extranjeria/requisitos-servicios-extranjerias/1937-requisitos-para-obtener-residencia-en-calidad-de-pensionado-1/file' },
  sgjdRentista: { name: 'Secretaría de Gobernación, Justicia y Descentralización (Honduras)', title: 'Requisitos para obtener residencia como rentista', url: 'https://www.sgjd.gob.hn/servicios-y-gestiones-web/requisitos/servicios-de-atencion-al-ciudadano/extranjeria/1915-requisitos-para-obtener-residencia-como-rentista/file' },
  payaReco: { name: 'Paya Magazine', title: 'Not so eco RECO: Roatán’s power plant expansion (July 2024)', url: 'https://payamag.com/2024/07/08/not-so-eco-reco/' },
  latribunaFx: { name: 'La Tribuna', title: 'BCH: lempira depreciation slows and the dollar could reach L27 in 2026 (August 2026)', url: 'https://www.latribuna.hn/2026/08/26/bch-depreciacion-del-lempira-se-desacelera-y-el-dolar-podria-llegar-a-l27-en-2026/' },
  sarTradicion: {
    name: 'Servicio de Administración de Rentas (SAR)',
    title: 'Impuesto sobre Tradición de Bienes Inmuebles (código 152): guía de declaración',
    url: 'https://www.sar.gob.hn/wp-content/uploads/2024/10/AYUDA-DECLARACION-IMPUESTO-SOBRE-TRADICION-DE-BIENES-INMUEBLES-CODIGO-152.pdf',
  },
  ipFees: {
    name: 'La Prensa',
    title: 'Tasas de registro de inmuebles del Instituto de la Propiedad (2023)',
    url: 'https://www.laprensa.hn/premium/servicios/tramites/honduras-tasas-registro-inmueble-instituto-propiedad-GG13046220',
  },
  consulMiami: {
    name: 'La Prensa',
    title: 'Consulado de Honduras en Miami: trámites y tarifas (2025)',
    url: 'https://www.laprensa.hn/usa/estados-unidos-consulado-honduras-miami-necesitas-saber-tramite-pasaporte-IE25568022',
  },
  poderConsular: {
    name: 'RedHonduras',
    title: 'Requisitos y tarifa consular de un poder especial',
    url: 'https://redhonduras.hn/?p=54568',
  },
  scam2017: {
    name: 'La Prensa',
    title: 'Estafan a clientes con venta de casas ajenas (2017)',
    url: 'https://www.laprensa.hn/honduras/estafadores-honduras-casas-ajenas-venta-casas-instituto-propiedad-vivienda-corrupcion-DFLP1081662',
  },
  atlantidaAbroad: {
    name: 'El Heraldo',
    title: 'Hondureños dentro y fuera del país prefieren Banco Atlántida para ahorrar (2025)',
    url: 'https://www.elheraldo.hn/economia/dineroynegocios/hondurenos-dentro-fuera-prefieren-banco-atlantida-ahorrar-KE26447094',
  },
  banhproviMigrants: {
    name: 'La Prensa',
    title: 'Requisitos de los fondos Banhprovi para vivienda de hondureños en Estados Unidos (2024)',
    url: 'https://www.laprensa.hn/economia/requisitos-fondos-banhprovi-vivienda-estados-unidos-honduras-migrantes-DH22619219',
  },
  banhprovi2023: {
    name: 'El Heraldo',
    title: 'Más de 300 solicitudes de vivienda en Estados Unidos (2024)',
    url: 'https://www.elheraldo.hn/economia/mas-de-300-solicitudes-de-vivienda-se-tuvo-en-estados-unidos-DF17121992',
  },
  banhprovi2026: {
    name: 'La Prensa',
    title: 'Fondos Banhprovi: cuotas por tipo de vivienda en 2026',
    url: 'https://www.laprensa.hn/economia/honduras-fondos-banhprovi-cuotas-tipo-vivienda-2026-PD29199776',
  },
  bankRates2026: {
    name: 'El Heraldo',
    title: 'La tasa de interés para vivienda baja; la banca se ubica en 12% promedio (2026)',
    url: 'https://www.elheraldo.hn/economia/tasa-interes-vivienda-baja-3-24-banca-ubica-12-promedio-OK29893184',
  },
  spsPrices2025: {
    name: 'La Prensa',
    title: 'Crisis inmobiliaria en San Pedro Sula: precios de viviendas (2025)',
    url: 'https://www.laprensa.hn/honduras/crisis-inmobiliaria-san-pedro-sula-precios-viviendas-OE27234857',
  },
  spsLand2019: {
    name: 'La Prensa',
    title: 'Hasta 350 dólares cuesta la vara cuadrada en el noroeste de San Pedro Sula (2019)',
    url: 'https://www.laprensa.hn/sanpedro/hasta-350-dolares-cuesta-la-vara-cuadrada-en-el-noroeste-de-san-EVLP1328509',
  },
  spsBuild2026: {
    name: 'La Prensa',
    title: 'Inversión inmobiliaria en San Pedro Sula rondaría L25,000 millones (2026)',
    url: 'https://www.laprensa.hn/sanpedro/inversion-inmobiliaria-san-pedro-sula-rondaria-l25-000-millones-CE31063771',
  },
  spsGated: {
    name: 'La Prensa',
    title: 'En auge la compra de casas con circuito cerrado en San Pedro Sula (2019)',
    url: 'https://www.laprensa.hn/honduras/trancas-portones-alcaldia-sanpedrosula-empresasdeseguridad-honduras-FBLP1264760',
  },
  spsFloods: {
    name: 'La Prensa',
    title: 'Casas pierden valor tras las inundaciones de Eta e Iota (2021)',
    url: 'https://www.laprensa.hn/premium/casa-pierden-valor-inundaciones-eta-iota-tormentas-honduras-ME3372248',
  },
  tgcLand2019: {
    name: 'El Heraldo',
    title: 'Colonias del noreste y sur de la capital repuntan en plusvalía (2019)',
    url: 'https://www.elheraldo.hn/tegucigalpa/colonias-del-noreste-y-sur-de-la-capital-repuntan-en-plusvalia-GWEH1309294',
  },
  tgcUpscale: {
    name: 'El Heraldo',
    title: 'La clase alta de la capital ocupa unos 10 sectores (2017)',
    url: 'https://www.elheraldo.hn/tegucigalpa/la-clase-alta-de-la-capital-ocupa-unos-10-sectores-JYEH1056780',
  },
  tgcTowers: {
    name: 'Proceso Digital',
    title: 'Torres residenciales, nueva apuesta de la clase urbana (2018)',
    url: 'https://proceso.hn/torres-residenciales-nueva-apuesta-de-la-emergente-clase-urbana/',
  },
  tgcRisk: {
    name: 'El Heraldo',
    title: 'Cerca de 200 mil personas viven en zonas de alto riesgo en la capital (2024)',
    url: 'https://www.elheraldo.hn/tegucigalpa/cerca-200-mil-personas-viven-zonas-alto-desastres-naturales-GC20554376',
  },
  scamSocial: {
    name: 'La Prensa',
    title: 'Se hacen pasar por dueños y estafan con la venta de casas y terrenos',
    url: 'https://www.laprensa.hn/honduras/honduras-ciberdelitos-venta-casas-terrenos-sector-inmobiliario-OG25453287',
  },
  scamFacebook2025: {
    name: 'La Prensa',
    title: 'Ministerio Público acusa a hombre que engañaba con falsos anuncios en Facebook (2025)',
    url: 'https://www.laprensa.hn/sucesos/ministerio-publico-acusado-estafa-enganaba-victimas-falsos-anuncios-facebook-DG27300157',
  },
  ejidoSale: {
    name: 'El Heraldo',
    title: 'Venden la pista de San Lorenzo, terreno ejidal (2022)',
    url: 'https://www.elheraldo.hn/elheraldoplus/investigaciones/venden-pista-san-lorenzo-valle-DD9621041',
  },
  usLand2026: {
    name: 'TuNota',
    title: 'Invertir en Honduras: las trabas que Estados Unidos pone bajo la lupa (2026)',
    url: 'https://www.tunota.com/mundo/invertir-en-honduras-las-trabas-que-estados-unidos-pone-bajo-la-lupa-2026-09-29',
  },
  ipSure: {
    name: 'El Heraldo',
    title: 'Instituto de la Propiedad agiliza la publicación de imágenes registrales (2026)',
    url: 'https://www.elheraldo.hn/honduras/instituto-propiedad-agiliza-publicacion-imagenes-registrales-herramienta-digital-EO31956453',
  },
  freddieMacCondo: {
    name: 'Freddie Mac',
    title: 'What you should know about buying a condo (U.S. resource), checked December 2, 2026',
    url: 'https://myhome.freddiemac.com/blog/homebuying/what-you-should-know-about-buying-a-condo',
  },
  cfpbInsurance: {
    name: 'Consumer Financial Protection Bureau',
    title: 'Shop for homeowner’s insurance (U.S. resource), checked December 2, 2026',
    url: 'https://www.consumerfinance.gov/owning-a-home/close/shop-for-homeowners-insurance/',
  },
  rtCrBuy2026: {
    name: 'The Rio Times',
    title: 'Buying property in Costa Rica as a foreigner (2026)',
    url: 'https://www.riotimesonline.com/buying-property-costa-rica-foreigners-2026/',
  },
  gpgPanamaBuy: {
    name: 'Global Property Guide',
    title: 'Property investment in Panama: foreigner’s guide',
    url: 'https://www.globalpropertyguide.com/latin-america/panama/buying-guide',
  },
  rtBzBuy2026: {
    name: 'The Rio Times',
    title: 'Buying property in Belize as a foreigner (2026)',
    url: 'https://www.riotimesonline.com/buying-property-belize-foreigners-2026/',
  },
  rtMxBuy2026: {
    name: 'The Rio Times',
    title: 'Buying property in Mexico as a foreigner (2026)',
    url: 'https://www.riotimesonline.com/buying-property-mexico-foreigners-2026/',
  },
  crLey6043: {
    name: 'Sistema Nacional de Información Territorial (Costa Rica)',
    title: 'Ley 6043: Ley sobre la Zona Marítimo Terrestre (artículos 9, 10 y 47)',
    url: 'https://www.snitcr.go.cr/pdfs/leyes/Ley-6043.pdf',
  },
  crLey8764: {
    name: 'Refworld (UNHCR)',
    title: 'Costa Rica, Ley General de Migración y Extranjería N.º 8764 (artículo 81: pensionados)',
    url: 'https://www.refworld.org/sites/default/files/2025-07/costa_rica_norma_8764.pdf',
  },
  paJubilado: {
    name: 'Servicio Nacional de Migración (Panamá)',
    title: 'Requisitos: residente permanente como jubilado o pensionado',
    url: 'https://www.migracion.gob.pa/wp-content/uploads/02-JUBILADO-PENSIONADO.pdf',
  },
  bzQrp: {
    name: 'Belize Tourism Board',
    title: 'Qualified Retired Persons (QRP) Program',
    url: 'https://www.belizetourismboard.org/programs-events/retirement-program',
  },
  mxLie: {
    name: 'Orden Jurídico Nacional (México)',
    title: 'Ley de Inversión Extranjera (artículos 2, 10 y 11: zona restringida y fideicomiso)',
    url: 'https://www.ordenjuridico.gob.mx/Documentos/Federal/html/wo14.html',
  },
  mxResidency: {
    name: 'Consulado de México en Orlando (SRE)',
    title: 'Visa de residencia temporal: solvencia económica (2026)',
    url: 'https://consulmex.sre.gob.mx/orlando/images/pdfs/2026/Residencia_Temporal.pdf',
  },
  airCanadaRoatan: {
    name: 'Caribbean Journal',
    title: 'The Caribbean island of Roatán is heating up, with new nonstop flights',
    url: 'https://www.caribjournal.com/2026/10/13/caribbean-island-of-roatan-is-heating-up/',
  },
  quoteAmaya: { name: "El Heraldo", title: "Banhprovi proyecta financiar hasta 15,000 viviendas con nuevos recursos (October 2026)", url: "https://www.elheraldo.hn/economia/banhprovi-proyecta-financiar-hasta-15-mil-viviendas-nuevos-recursos-prestamos-casas-HH32429248" },
  quotePaz: { name: "La Prensa", title: "Salario de 50 mil lempiras no alcanza para comprar casa en Honduras (September 2025)", url: "https://www.laprensa.hn/honduras/comprar-casa-honduras-ingresos-2025-GC27258970" },
  quotePuerto: { name: "La Prensa", title: "El alto costo del suelo limita la vivienda social en Honduras (August 2026)", url: "https://www.laprensa.hn/honduras/alto-costo-suelo-vivienda-social-honduras-DE31603462" },
  quoteNorales: { name: "La Prensa", title: "El mismo terreno, cinco compradores: así operan las estafas inmobiliarias (November 2026)", url: "https://www.laprensa.hn/portada/estafas-compra-venta-terrenos-honduras-HP32683895" },
  quoteMarinakys: { name: "El Heraldo", title: "CNI anuncia cinco proyectos turísticos y prevé inversiones por $2,000 millones (May 2026)", url: "https://www.elheraldo.hn/honduras/epaminondas-marinakys-anuncia-roatan-iniciarse-cinco-proyectos-turismo-CI30832473" },
  quoteCortez: { name: "La Prensa", title: "Auge inmobiliario transforma el desarrollo urbano de Siguatepeque (January 2026)", url: "https://www.laprensa.hn/honduras/auge-inmobiliario-siguatepeque-desarrollo-urbano-II29032785" },
} satisfies Record<string, Source>;
