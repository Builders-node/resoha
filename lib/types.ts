import type { ListingContact } from './listingContact';
import type { WeekSchedule } from './visits';
import type { AgencyRole } from './teamRoles';
import type { ListingDetails } from './details';
import type { NearbyPlace } from './nearby';
import type { PhotoRooms } from './rooms';
import type { PhotoAlts } from './photoAlt';
import type { BuildingStage, DocKind, RentalRule, SalesStatus, UnitStatus } from './units';

export type Deal = 'sale' | 'rent';
export type PropertyType = 'condo' | 'house' | 'land' | 'commercial';
/** 'user' — покупець/орендар, 'agent' — ріелтор (незалежний або в агенції) */
export type Role = 'user' | 'agent';

/** Агенція нерухомості. Власник — user з isOwner=true та цим agencyId. */
export interface Agency {
  id: string;
  name: string;
  brand: string;          // фірмовий колір картки
  phone: string;
  email: string;
  about: string;
  verified: boolean;
  ownerId: string;
  inviteCode: string;     // код, за яким ріелтор приєднується до агенції
  createdAt: string;
  featured?: boolean;     // платне просування (міграція 0046)
  featuredRank?: number;
  // профіль агенції (міграція 0103): логотип, обкладинка, сайт, WhatsApp, головний офіс і всі офіси
  logo?: string;
  cover?: string;
  website?: string;
  whatsapp?: string;
  address?: string;
  offices?: AgencyOffice[];
}

/** Офіс агенції — рядок у agencies.offices */
export interface AgencyOffice {
  name: string;
  city: string;
  address: string;
  phone: string;
  email: string;
  website: string;
}

/**
 * Рядок таблиці `profiles` (паролі живуть у Supabase Auth, не тут).
 * Покупець заповнює лише базові поля, ріелтор — ще й профільні.
 */
export interface Profile {
  id: string;
  role: Role;
  name: string;
  email: string;
  avatar: string;
  phone: string;
  whatsapp: string;
  viber: string;           // номер для viber:// — порожньо, якщо немає
  telegram: string;        // @username або номер
  createdAt: string;
  active: boolean;

  /* профіль ріелтора */
  agencyId: string | null;  // null — незалежний ріелтор
  isOwner: boolean;         // власник агенції
  agencyRole?: AgencyRole | null; // роль в активній команді (0055)
  isAdmin: boolean;         // адміністратор платформи
  isAuthor?: boolean;       // автор блогу й гайдів (0124): пише й публікує свої тексти в /write
  agency: string;           // назва агенції для показу ('Independent agent')
  experience: number;
  rating: number;
  reviews: number;
  verified: boolean;
  languages: string[];
  about: string;
}

/** Профіль ріелтора у публічному контексті — той самий рядок. */
export type Agent = Profile;

/** Паспорт ділянки (таблиця land_facts). Є лише в землі; у решти типів — null. */
export interface LandFacts {
  titleStatus: string;
  survey: string;
  roadAccess: string;
  power: string;
  water: string;
  zolitur: string;
  zone: string;
  slope: string;
  view: string;
  beach: string;
  internet: string;
  flood: string;
  ready: boolean;
  checkedAt: string | null;
  checkedBy: string;     // імʼя того, хто заповнив
}

export interface Listing {
  id: string;
  deal: Deal;
  type: PropertyType;
  title: string;
  island: string;
  neighborhood: string;
  address: string;
  price: number;
  /** Найвища попередня ціна, поки поточна нижча (веде тригер у базі); 0 — не знижували */
  oldPrice: number;
  hoa: number;
  beds: number;
  baths: number;
  sqft: number;
  lotAcres: number;
  year: number;
  oceanfront: boolean;
  titled: boolean;
  ownerFinancing: boolean;
  /** Покупець може записатися на перегляд (міграція 0112); false — лише питання агенту */
  viewings: boolean;
  /** Додатковий контакт і сайт обʼєкта (міграція 0130); {} — немає */
  contact: ListingContact;
  lat: number;
  lng: number;
  agentId: string;          // автор — user.id
  agencyId: string | null;  // від чийого імені опубліковано
  featured: boolean;
  featuredRank: number;      // порядок на головній (менше = вище)
  active: boolean;
  /** Збережено понад ліміт тарифу — приховане, «Чекає тарифу» (міграція 0080) */
  planWait?: boolean;
  views: number;
  createdAt: string;
  tags: string[];
  photos: string[];
  text: string;
  /** Опис іспанською (body_es, міграція 0059); порожньо — іспаномовні бачать англійський */
  textEs?: string;
  /** Відео (YouTube / Vimeo) і 3D-тур (Matterport, Kuula…) — міграція 0069; порожньо — немає */
  video: string;
  tour: string;
  /* Звідки взяті факти. Порожньо — оголошення завів сам ріелтор. */
  sourceName: string;
  sourceRef: string;
  sourceUrl: string;
  /** Агент і офіс на сайті-джерелі (імпорт, міграція 0104): «Listed by …» */
  sourceAgent?: string;
  /** робочі телефон і email агента джерела (міграція 0105) */
  sourceAgentPhone?: string;
  sourceAgentEmail?: string;
  sourceOffice?: string;
  land: LandFacts | null;
  /** Місця поблизости, додані ріелтором вручну */
  nearby: NearbyPlace[];
  /** Квартира в ЖК: посилання на ЖК, номер, поверх. null — окремий обʼєкт */
  developmentId: string | null;
  development: { name: string; slug: string } | null;
  buildingId: string | null;   // дім у ЖК
  unitNo: string;
  floor: number | null;
  /** Звідки оголошення: ключ API або фід (лише власнику й команді в кабінеті) */
  importedVia?: { kind: 'api' | 'feed'; name: string } | null;
  /** вільна / бронь / продана / здана */
  status: UnitStatus;
  /** Характеристики для таблиці на сторінці (lib/details.ts) */
  details: ListingDetails;
  /** Коли оголошення востаннє міняли; до міграції 0036 — дата публікації */
  updatedAt: string;
  /** Фототур: кімната для кожного фото (lib/rooms.ts) */
  photoRooms: PhotoRooms;
  /** Alt-текст фото для Google і читачів екрана (lib/photoAlt.ts, міграція 0126); порожньо — складаємо самі */
  photoAlts: PhotoAlts;
  floorplan: string;         // план квартири; спільний для однакових квартир ЖК
  /** Модерація: чернетка → на перевірці → опубліковано / відхилено (міграція 0049) */
  review: ListingReview;
  reviewNote: string;
  /** Схоже на вже наявне оголошення — модератор бачить посилання */
  duplicateOf: string | null;
  /** Коли перестане показуватись покупцям; null — без строку (квартири ЖК) */
  expiresAt: string | null;
  /** живі види платного просування: top, highlight, homepage, premium_agent… (міграція 0060) */
  promo?: string[];
  /** показано на платному місці «Sponsored» угорі пошуку */
  sponsored?: boolean;
}

export type ListingReview = 'draft' | 'pending' | 'approved' | 'rejected';

export type ReportReason = 'sold' | 'wrong_price' | 'wrong_info' | 'photos' | 'scam' | 'duplicate' | 'other';

/** Скарга покупця на оголошення */
export interface ListingReport {
  id: string;
  listingId: string;
  listingTitle: string;
  listingActive: boolean;
  reason: ReportReason;
  message: string;
  email: string;
  status: 'open' | 'resolved' | 'dismissed';
  createdAt: string;
}

/** Що й куди надсилати користувачу (міграція 0050) */
export interface NotifySettings {
  emailLeads: boolean;
  emailAlerts: boolean;
  /** 0132: окремі перемикачі для кожного виду листа */
  emailListings: boolean;
  emailReports: boolean;
  emailReviews: boolean;
  emailTips: boolean;
  /** 0132: що отримує адмін (пошта й Telegram) */
  adminLeads: boolean;
  adminModeration: boolean;
  adminReports: boolean;
  adminVerification: boolean;
  adminSignups: boolean;
  telegramLinked: boolean;
  telegramToken: string;
  /** WhatsApp (0111): привʼязаний номер і токен для «START <токен>» */
  whatsappLinked: boolean;
  whatsappToken: string;
}

/** Одна точка в історії ціни */
export interface PricePoint {
  price: number;
  deal: Deal;
  at: string;
}

/** ЖК (новобудова): окрема сторінка, а квартири в ньому — звичайні оголошення */
export interface DevFinance {
  downPct: number | null;      // перший внесок, %
  months: number | null;       // строк розстрочки від забудовника, місяців
  rate: number | null;         // річна ставка розстрочки, %; 0 — без відсотків
  banks: string[];             // банки-партнери для іпотеки
}

/** Спецпропозиція ЖК: заголовок, пару речень і до якого числа (YYYY-MM-DD, порожньо — без строку). */
export type DevelopmentOffer = { title: string; text: string; until: string };

/** Пропозиція діє: є заголовок і строк ще не минув. */
export const offerLive = (o: DevelopmentOffer, today = new Date().toISOString().slice(0, 10)) =>
  Boolean(o.title) && (!o.until || o.until >= today);

export interface Development {
  id: string;
  slug: string;
  name: string;
  developer: string;           // назва забудовника (дзеркало developers.name, якщо обрано профіль)
  developerId: string | null;
  completion: string;
  /** Стадія будівництва ЖК цілком і готовність у відсотках, якщо забудовник її називає (0078) */
  stage: BuildingStage;
  progress: number | null;
  sales: SalesStatus;
  website: string;
  island: string;
  neighborhood: string;
  address: string;
  lat: number;
  lng: number;
  photos: string[];
  text: string;
  /* характеристики будинку */
  floors: number | null;
  construction: string;
  parking: string;
  amenities: string[];
  hoa: number | null;          // $ на місяць
  rentals: RentalRule;
  payment: string;             // умови оплати, вільним текстом по рядках
  /** Розстрочка в цифрах для калькулятора (міграція 0068): внесок %, місяців, ставка, банки-партнери */
  finance: DevFinance;
  /* «Характеристики проєкту»: вільний текст, порожнє не показуємо */
  projectClass: string;
  walls: string;
  insulation: string;
  climate: string;
  ceiling: string;
  finish: string;
  territory: string;
  backupPower: string;
  water: string;
  video: string;               // посилання на YouTube / Vimeo
  tour: string;                // тур 360 або облёт дроном: Matterport, Kuula, YouTube 360
  office: string;              // адреса відділу продажів
  hours: string;               // години роботи відділу продажів вільним текстом: примітка до графіка
  salesPhone: string;          // телефон відділу продажів (0091); порожньо — телефон агента з профілю
  salesWhatsapp: string;       // WhatsApp відділу продажів; порожньо — той самий номер, що й телефон
  salesContactId: string | null; // людина з команди як контакт відділу продажів (0092); тоді телефон і WhatsApp — її
  schedule: WeekSchedule;      // графік по днях — з нього слоти запису на візит; [] — не задано
  visitCapacity: number;       // скільки візитів в один слот (0055)
  blackoutDates: string[];     // «YYYY-MM-DD», коли відділ продажів зачинений: свята
  agentId: string;
  agencyId: string | null;
  active: boolean;
  /** Збережено понад ліміт тарифу — приховано, «Чекає тарифу» (міграція 0080) */
  planWait?: boolean;
  createdAt: string;
  featured: boolean;           // відмічено адміном для головної
  featuredRank: number;
  /** живі платні види просування ЖК: offer, recommend, map_logo (0084) */
  promoFlags: string[];
  /** спецпропозиція забудовника на сторінці ЖК і на /developments/offers (0084) */
  offer: DevelopmentOffer;
  /** Вкладка «Resident guide»: що є в будинку, спільнота, здоровʼя (міграція 0086). Немає — вкладку не показуємо. */
  guide?: DevGuide | null;
  /** «Important information» під статусом продажів (0087) */
  notice: string;
}

export type GuideAmenity = { icon: string; name: string; level?: string; hours: string; note?: string };
export type GuideLink = { icon: string; label: string; value: string; href: string };
/** Те, що власник ЖК заповнює сам у редакторі ЖК → «Resident guide» */
export interface DevGuide {
  lead: string;
  amenities: GuideAmenity[];
  community: GuideLink[];
  health: string[];
}

/** Забудовник: окремий профіль зі своєю сторінкою, веде його власник акаунта */
export interface Developer {
  id: string;
  slug: string;
  name: string;
  logo: string;
  about: string;
  website: string;
  phone: string;
  email: string;
  founded: number | null;
  ownerId: string | null;
  verified: boolean;
  createdAt: string;
  /** 0087: обкладинка VIP-шапки, гасло, офіційні сторінки, рівень сторінки (лише адмін) */
  cover: string;
  tagline: string;
  socials: DeveloperSocials;
  pageTier: 'auto' | 'basic' | 'vip';
  /** 0089: керівник компанії у VIP-картці бренду — фото, імʼя, посада */
  leader: DeveloperLeader;
  /** 0090: колір бренду «#rrggbb» (лише VIP) — смуга «Project by» і шапка VIP-сторінки */
  brandColor: string;
}

export type DeveloperLeader = { name: string; role: string; photo: string };

export const SOCIAL_KEYS = ['facebook', 'instagram', 'tiktok', 'youtube', 'linkedin', 'telegram'] as const;
export type SocialKey = (typeof SOCIAL_KEYS)[number];
export type DeveloperSocials = Partial<Record<SocialKey, string>>;

/** Документ ЖК: право на землю, дозвіл, акт введення тощо */
export interface DevelopmentDocument {
  id: string;
  developmentId: string;
  listingId: string | null;  // null — документ усього ЖК, інакше — однієї квартири
  kind: DocKind;
  title: string;
  number: string;          // номер реєстрації / дозволу
  issued: string;          // дата видачі вільним текстом
  file: string;            // PDF або фото скану
  note: string;
  verified: boolean;       // перевірено командою Hogarli
  sort: number;
}

/** Хід будівництва: фото за місяць (для ЖК або дому) */
export interface ProgressEntry {
  id: string;
  developmentId: string;
  buildingId: string | null;
  month: string;           // YYYY-MM-01
  photos: string[];
  note: string;
}

/** Новина ЖК */
export interface DevelopmentNews {
  id: string;
  developmentId: string;
  title: string;
  body: string;
  photo: string;
  publishedOn: string;     // YYYY-MM-DD
}

/** Дім (корпус, секція) у ЖК */
export interface Building {
  id: string;
  developmentId: string;
  name: string;            // «Building A», «Будинок 7»
  photo: string;
  floors: number | null;
  stage: BuildingStage;
  completion: string;      // «Q4 2026», «Delivered 2021»
  address: string;
  sort: number;
  featured: boolean;
  featuredRank: number;
}

export interface Lead {
  id: string;
  listingId: string;
  agentId: string;
  agencyId: string | null;
  userId: string | null;      // акаунт покупця, якщо заявку лишили з-під логіна
  name: string;
  phone: string;
  email: string;
  message: string;
  createdAt: string;
  /** Стадія воронки (lib/leadFunnel.ts); старе «done» мапиться в contacted */
  status: LeadStatus;
  lostReason: string;         // чому програно — лише для стадії lost
  channel: 'form' | 'whatsapp' | 'visit';   // форма на сторінці, перехід у WhatsApp чи запис на візит
  visitAt: string | null;     // запис на візит: коли покупець прийде у відділ продажів
  interests: string[];        // теми візиту
  contactVia: string;         // зручний спосіб звʼязку: phone / whatsapp / email
  developmentName: string;    // ЖК квартири, якщо вона в ЖК, — для списку заявок
  developmentSlug: string;
  listingTitle: string;       // підтягується джойном для списків
  agentName: string;
  source?: string;            // 'widget' — з віджета ЖК на сайті забудовника; '' — з Hogarli
  remindAt?: string | null;   // «перезвонить»: коли нагадати ріелтору (міграція 0068)
  listingPrice?: number;      // для готової відповіді в WhatsApp
  listingDeal?: Deal;
}

export interface SavedSearch {
  id: string;
  userId: string;
  title: string;
  query: string;
  createdAt: string;
  /* рахує /api/saved-searches: скільки збігів зараз і скільки зʼявилось після збереження */
  total?: number;
  fresh?: number;
}

export interface Session {
  id: string;               // user.id
  role: Role;
  name: string;
  avatar: string;
  agencyId: string | null;
  isOwner: boolean;         // власник агенції
  agencyRole?: AgencyRole | null;
  isAdmin: boolean;         // адміністратор платформи
  isAuthor?: boolean;       // автор блогу й гайдів (0124): пише й публікує свої тексти в /write
}

export type SortKey = 'new' | 'price_asc' | 'price_desc' | 'sqft_desc' | 'popular' | 'ppsf_asc' | 'reduced';

export interface ListingQuery {
  deal?: Deal;
  type?: PropertyType;
  island?: string;
  neighborhoods?: string[];
  beds?: number[];
  bathsMin?: number;
  priceMin?: number;
  priceMax?: number;
  sqftMin?: number;
  sqftMax?: number;
  lotMin?: number;
  lotMax?: number;
  hoaMax?: number;
  yearMin?: number;
  oceanfront?: boolean;
  titled?: boolean;
  ownerFinancing?: boolean;
  tags?: string[];
  q?: string;
  agentId?: string;
  agencyId?: string;
  sort?: SortKey;
  /** межі карти: [south, west, north, east] */
  bbox?: [number, number, number, number];
  ids?: string[];
  includeInactive?: boolean;
  /** квартири одного ЖК — разом із проданими */
  developmentId?: string;
  /** лише земля, готова до будівництва (land_facts.ready) */
  ready?: boolean;
  /** характеристики з details (міграція 0036) */
  furnished?: boolean;
  /** лише mid-term оренда (details.term = mid) */
  midTerm?: boolean;
  pets?: boolean;
  parking?: boolean;
  ac?: boolean;
  /** новобудова (квартира ЖК або стан «New build») чи вторинка */
  build?: 'new' | 'resale';
  /** ціну знижували (old_price) */
  reduced?: boolean;
  /** є відео або 3D-тур (міграція 0069) */
  media?: boolean;
  /** додано за останні N днів */
  days?: number;
  /** слова тексту після виправлення опечаток (search_terms) — заповнює сам db.ts */
  terms?: string[];
}

/** Відгук про ріелтора. Рейтинг у профілі перераховує тригер у базі. */
export interface Review {
  id: string;
  agentId: string;
  authorId: string;
  rating: number;
  body: string;
  createdAt: string;
  authorName: string;
  authorAvatar: string;
  agentName?: string;   // заповнюється лише в адмінському списку
}

/** Запис у журналі адмінських дій. */
export interface AdminLogEntry {
  id: string;
  actorName: string;
  action: string;
  targetKind: 'listing' | 'profile' | 'agency' | 'review' | 'development' | 'building' | 'campaign';
  targetId: string | null;
  targetName: string;
  reason: string;
  createdAt: string;
}

/** Житлове оголошення для статистики цін: поточна ціна і ціна рік тому (null — тоді ще не було) */
export interface StatRow {
  deal: Deal;
  type: PropertyType;
  beds: number;
  price: number;
  sqft: number;
  neighborhood: string;
  /** місто або острів (колонка `island`) — для «Індексу Hogarli» по містах */
  island: string;
  priceThen: number | null;
  /** ціна того самого оголошення наприкінці попереднього місяця — для зміни за місяць в «Індексі Hogarli» */
  priceMonth?: number | null;
}

/** Оголошення з історією цін — щоб відновити «Індекс Hogarli» за минулі місяці */
export interface HistoryListing extends Omit<StatRow, 'priceThen' | 'priceMonth'> {
  /** коли оголошення вперше зʼявилось на сайті */
  since: string;
  /** зміни ціни (listing_prices), від найстаршої */
  points: { at: string; price: number }[];
}

/** Перемикачі сайту з адмінки (міграція 0052). */
export type SiteSettings = { showPurchaseCosts: boolean; showFinancing: boolean; /** 0132: види сповіщень, вимкнені для всього сайту */ notifyOff: string[] };

/** Воронка заявки (міграція 0053) */
export type LeadStatus = 'new' | 'contacted' | 'viewing' | 'offer' | 'deal' | 'lost';

/** Подія в історії заявки: зміна стадії, нотатка, перепризначення */
export interface LeadEvent {
  id: number;
  leadId: string;
  kind: 'status' | 'note' | 'assign';
  actorId: string | null;
  actorName: string;
  from: string;
  to: string;
  body: string;
  createdAt: string;
}
