/**
 * Міста й острови, на яких працює сайт. `name` — те саме значення, що лежить у колонці
 * `island` оголошень і ЖК (історично там був лише «Roatán», тепер це «місто або острів»).
 * Назви районів унікальні між регіонами, тож регіон завжди виводиться з району.
 *
 * Центри районів Роатана перевірені на суші за береговою лінією OSM. Центри районів
 * Сан-Педро-Сули, Тегусігальпи й Ла-Сейби — орієнтовні центри колоній (до ~500 м): міста на материку,
 * пін у морі там не загрожує, а точне місце ріелтор однаково ставить на карті.
 */
export type Region = {
  slug: string;
  /** значення колонки `island` */
  name: string;
  /** департамент Гондурасу — для адреси й schema.org */
  department: string;
  /** як департамент звучить англійською, якщо інакше, ніж іспанською */
  departmentEn?: string;
  centre: [number, number];
  zoom: number;
  /** межі, за якими пін вважаємо «не тут»: south, west, north, east */
  bbox: [number, number, number, number];
  areas: Record<string, [number, number]>;
};

export const REGIONS: Region[] = [
  {
    slug: 'roatan',
    name: 'Roatán',
    department: 'Islas de la Bahía',
    departmentEn: 'Bay Islands',
    centre: [16.36, -86.45],
    zoom: 11,
    bbox: [16.2, -86.7, 16.6, -86.2],
    areas: {
      'West Bay': [16.2752, -86.5977],
      'West End': [16.3047, -86.5929],
      'Gibson Bight': [16.3190, -86.5808],
      'Sandy Bay': [16.3323, -86.5633],
      'Flowers Bay': [16.2950, -86.5699],
      'Coxen Hole': [16.3211, -86.5383],
      'French Harbour': [16.3518, -86.4570],
      'Parrot Tree': [16.3641, -86.4131],
      'Palmetto Bay': [16.3640, -86.4878],
      'Pristine Bay': [16.366945, -86.471605],
      'Crawfish Rock': [16.3699, -86.4747],
      'Oak Ridge': [16.3890, -86.3591],
      'Punta Gorda': [16.4145, -86.3674],
      'Punta Blanca': [16.4180, -86.3527],
      'Diamond Rock': [16.4186, -86.3263],
      'Camp Bay': [16.4302, -86.2819],
    },
  },
  {
    slug: 'san-pedro-sula',
    name: 'San Pedro Sula',
    department: 'Cortés',
    centre: [15.515, -88.02],
    zoom: 12,
    bbox: [15.35, -88.15, 15.65, -87.85],
    areas: {
      'Barrio Río de Piedras': [15.5005, -88.0375],
      'Colonia Trejo': [15.5130, -88.0410],
      'Barrio Los Andes': [15.5165, -88.0300],
      'Colonia Moderna': [15.5045, -88.0465],
      'Colonia Juan Lindo': [15.5200, -88.0115],
      'Colonia Jardines del Valle': [15.5520, -88.0100],
      'Barrio Guamilito': [15.5095, -88.0270],
      'Colonia Los Álamos': [15.5290, -88.0420],
      'Colonia Figueroa': [15.5085, -88.0150],
      'Sector Mackay': [15.5370, -88.0400],
      'Boulevard Mario Catarino Rivas': [15.5335, -88.0160],
      'Ciudad Maya': [15.5600, -88.0350],
      'Ciudad Jaraguá': [15.5550, -88.0600],
      'El Zapotal': [15.4750, -87.9900],
    },
  },
  {
    slug: 'tegucigalpa',
    name: 'Tegucigalpa',
    department: 'Francisco Morazán',
    centre: [14.09, -87.19],
    zoom: 12,
    bbox: [13.95, -87.35, 14.25, -87.0],
    areas: {
      'Lomas del Guijarro': [14.0960, -87.1830],
      'Lomas del Mayab': [14.0870, -87.1870],
      'Colonia Palmira': [14.0990, -87.1960],
      'Los Próceres': [14.0930, -87.1850],
      'Colonia Tepeyac': [14.0830, -87.1990],
      'Colonia Rubén Darío': [14.0920, -87.2040],
      'Altos de Las Lomas': [14.1010, -87.1760],
      'El Hatillo': [14.1350, -87.1700],
      'Santa Lucía': [14.1110, -87.1170],
      'Valle de Ángeles': [14.1550, -87.0380],
      'Comayagüela': [14.0950, -87.2150],
      'Boulevard Morazán': [14.0935, -87.1865],
      'Colonia Miraflores': [14.0870, -87.1700],
      'Residencial La Cumbre': [14.1080, -87.1750],
      'Anillo Periférico': [14.0600, -87.1850],
    },
  },
  {
    slug: 'la-ceiba',
    name: 'La Ceiba',
    department: 'Atlántida',
    centre: [15.775, -86.78],
    zoom: 13,
    bbox: [15.65, -87.0, 15.9, -86.55],
    areas: {
      'Barrio La Isla': [15.7928, -86.7867],
      'Barrio El Imán': [15.7836, -86.7877],
      'Barrio Independencia': [15.7790, -86.7941],
      'Barrio Mejía': [15.7713, -86.7995],
      'Colonia El Sauce': [15.7689, -86.7858],
      'El Perú': [15.7718, -86.7380],
      'Sambo Creek': [15.7918, -86.6306],
    },
  },
  // Інші міста й містечка (з оголошень RE/MAX Honduras, 12.12.2026), за абеткою. Поки що без
  // поділу на райони: єдиний «район» — саме місто, щоб форма оголошення мала що вибрати.
  town('ajuterique', 'Ajuterique', 'Comayagua', [14.383, -87.7]),
  town('alubaren', 'Alubarén', 'Francisco Morazán', [13.783, -87.467]),
  town('amapala', 'Amapala', 'Valle', [13.292, -87.654]),
  town('apacilagua', 'Apacilagua', 'Choluteca', [13.467, -87.017]),
  town('arizona', 'Arizona', 'Atlántida', [15.65, -87.33]),
  town('catacamas', 'Catacamas', 'Olancho', [14.9, -85.9]),
  town('choloma', 'Choloma', 'Cortés', [15.614, -87.953]),
  town('choluteca', 'Choluteca', 'Choluteca', [13.301, -87.191]),
  town('comayagua', 'Comayagua', 'Comayagua', [14.452, -87.637]),
  town('copan-ruinas', 'Copán Ruinas', 'Copán', [14.837, -89.156]),
  town('el-porvenir', 'El Porvenir', 'Atlántida', [15.73, -86.93]),
  town('el-progreso', 'El Progreso', 'Yoro', [15.4, -87.8]),
  town('el-triunfo', 'El Triunfo', 'Choluteca', [13.1, -87.0]),
  town('la-esperanza', 'La Esperanza', 'Intibucá', [14.311, -88.177]),
  town('la-libertad', 'La Libertad', 'Comayagua', [14.72, -87.6]),
  town('la-lima', 'La Lima', 'Cortés', [15.433, -87.917]),
  town('la-masica', 'La Masica', 'Atlántida', [15.633, -87.1]),
  town('las-vegas', 'Las Vegas', 'Santa Bárbara', [14.867, -88.067]),
  town('nueva-arcadia', 'Nueva Arcadia', 'Copán', [15.155, -88.65]),
  town('olanchito', 'Olanchito', 'Yoro', [15.483, -86.567]),
  town('omoa', 'Omoa', 'Cortés', [15.776, -88.038]),
  town('petoa', 'Petoa', 'Santa Bárbara', [15.267, -88.283]),
  town('potrerillos', 'Potrerillos', 'Cortés', [15.233, -87.967]),
  town('puerto-cortes', 'Puerto Cortés', 'Cortés', [15.849, -87.94]),
  town('san-jose-de-las-colinas', 'San José de las Colinas', 'Santa Bárbara', [15.033, -88.3]),
  town('san-lorenzo', 'San Lorenzo', 'Valle', [13.424, -87.447]),
  town('san-luis', 'San Luis', 'Santa Bárbara', [15.08, -88.39]),
  town('santa-cruz-de-yojoa', 'Santa Cruz de Yojoa', 'Cortés', [14.983, -87.9]),
  town('santa-fe', 'Santa Fe', 'Colón', [15.98, -86.03]),
  town('santa-rita', 'Santa Rita', 'Yoro', [15.2, -87.88]),
  town('santa-rosa-de-copan', 'Santa Rosa de Copán', 'Copán', [14.767, -88.778]),
  town('siguatepeque', 'Siguatepeque', 'Comayagua', [14.598, -87.835]),
  town('talanga', 'Talanga', 'Francisco Morazán', [14.4, -87.083]),
  town('tatumbla', 'Tatumbla', 'Francisco Morazán', [13.997, -87.09]),
  town('tela', 'Tela', 'Atlántida', [15.776, -87.461]),
  town('tocoa', 'Tocoa', 'Colón', [15.683, -86.0]),
  town('trujillo', 'Trujillo', 'Colón', [15.916, -85.954]),
  town('utila', 'Utila', 'Islas de la Bahía', [16.097, -86.904], { departmentEn: 'Bay Islands' }),
  town('villanueva', 'Villanueva', 'Cortés', [15.316, -88.0]),
  town('yamaranguila', 'Yamaranguila', 'Intibucá', [14.283, -88.233]),
];

/** Місто без районів: центр, межі ±0.15° для перевірки піна, єдиний район — саме місто */
function town(slug: string, name: string, department: string, centre: [number, number], extra: { departmentEn?: string } = {}): Region {
  const [lat, lng] = centre;
  return { slug, name, department, ...extra, centre, zoom: 13, bbox: [lat - 0.15, lng - 0.15, lat + 0.15, lng + 0.15], areas: { [name]: centre } };
}

export const DEFAULT_REGION = REGIONS[0];

/** «Roatán» / «roatan» / «San Pedro Sula» → регіон */
export const regionByName = (name: string | null | undefined) => {
  const k = fold(name ?? '');
  return REGIONS.find((r) => fold(r.name) === k || r.slug === k);
};

export const regionBySlug = (slug: string) => REGIONS.find((r) => r.slug === slug);

/** Регіон району; невідомий район — undefined */
export const regionOfArea = (neighborhood: string | null | undefined) =>
  neighborhood ? REGIONS.find((r) => neighborhood in r.areas) : undefined;

/** Назва для колонки `island`: з району, інакше передане значення, інакше Роатан */
export const islandFor = (neighborhood?: string | null, given?: string | null) =>
  regionOfArea(neighborhood)?.name ?? regionByName(given)?.name ?? (given?.trim() || DEFAULT_REGION.name);

/** Точка всередині якогось із регіонів */
export const inAnyRegion = (lat: number, lng: number) =>
  REGIONS.some(({ bbox: [s, w, n, e] }) => lat >= s && lat <= n && lng >= w && lng <= e);

/** Департамент англійською для t(): «Bay Islands» перекладається, материкові назви — власні й лишаються */
export const departmentLabel = (island: string | null | undefined) => {
  const r = regionByName(island) ?? DEFAULT_REGION;
  return r.departmentEn ?? r.department;
};

function fold(s: string) {
  return s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}

/** Cookie з обраним на головній містом (slug); порожнє — усі міста */
export const CITY_COOKIE = 'city';
