/**
 * Відкрите API Hogarli (міграція 0100): PMS, CRM чи своя інтеграція шле оголошення й статуси
 * на /api/v1/listings з ключем ріелтора, і сайт оновлюється одразу, без нічного фіда.
 *
 * Ключ — `hog_live_…`, у базі лише sha256. Оголошення шукаємо за externalId (код обʼєкта в PMS),
 * тож повторний запит нічого не дублює. Перевірка й порівняння — ті самі, що в імпорті файлу
 * та фіда (planImport), запис — функціями з секретом від імені власника ключа.
 */
import { createHash, randomBytes } from 'node:crypto';
import { NextResponse } from 'next/server';
import {
  dealOf, matchArea, newListingInput, planImport, typeOf,
  type ImportField, type ImportRow, type ImportedListing,
} from './listingImport';
import { notifySecret } from './notify';
import { SQFT_PER_M2 } from './format';
import {
  MID_TERM_LIMIT, MID_TERM_MAX, MID_TERM_MIN, apiDetails, changedDetails, cleanDetails, detailsPatchOf,
  type ListingDetails,
} from './details';
import { islandFor } from './regions';
import { SITE_URL } from './site';
import { supabaseAnon } from './supabase/anon';

export const API_KEY_PREFIX = 'hog_live_';
/** Скільки оголошень приймаємо одним запитом */
export const API_BATCH_MAX = 100;
/** Запитів на ключ за хвилину */
/** Куди вести, коли тариф без API */
export const API_PLAN_URL = 'https://www.hogarli.com/agent?tab=plan';
export const API_RATE_PER_MIN = 120;
/** Активних ключів на акаунт */
export const API_KEYS_MAX = 10;

export const LISTING_STATUSES = ['available', 'reserved', 'sold', 'rented'] as const;
export type ListingStatus = (typeof LISTING_STATUSES)[number];

/* ---------- ключі ---------- */

export const hashKey = (key: string) => createHash('sha256').update(key).digest('hex');

/** Новий ключ: показуємо людині один раз, зберігаємо відбиток і перші символи для впізнавання */
export function generateKey() {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  const bytes = randomBytes(40);
  let body = '';
  for (const b of bytes) if (b < 248 && body.length < 36) body += alphabet[b % 62];
  while (body.length < 36) body += alphabet[randomBytes(1)[0] % 62];
  const key = API_KEY_PREFIX + body;
  return { key, hash: hashKey(key), prefix: key.slice(0, API_KEY_PREFIX.length + 4) };
}

/* ---------- відповіді ---------- */

export interface ApiCtx {
  keyId: string;
  agentId: string;
  agentName: string;
  /** ключ команди: усі оголошення команди; null — особистий ключ ріелтора */
  agencyId: string | null;
  agencyName: string;
  method: string;
  path: string;
}

type Counts = Record<string, number | string[] | Record<string, number>>;
type ApiError = { ref: string; error: string };

export function apiError(status: number, code: string, message: string, extra?: Record<string, unknown>) {
  return NextResponse.json({ error: { code, message, ...extra } }, { status, headers: { 'cache-control': 'no-store' } });
}

/** Запис у журнал ключа (History у кабінеті). Помилка журналу не ламає відповідь. */
export async function logRequest(ctx: ApiCtx, status: number, counts: Counts = {}, errors: ApiError[] = []) {
  try {
    await supabaseAnon().rpc('api_log', {
      p_secret: notifySecret(), p_key: ctx.keyId, p_method: ctx.method, p_path: ctx.path,
      p_status: status, p_counts: counts, p_errors: errors.slice(0, 100),
    });
  } catch { /* журнал не головне */ }
}

/** Відповідь + запис у журнал */
export async function reply(ctx: ApiCtx, status: number, body: unknown, counts: Counts = {}, errors: ApiError[] = []) {
  await logRequest(ctx, status, counts, errors);
  return NextResponse.json(body, { status, headers: { 'cache-control': 'no-store' } });
}

/**
 * Ключ із `Authorization: Bearer …` або `X-Api-Key`. Повертає контекст або готову відповідь з помилкою:
 * 401 — немає / неправильний ключ, 403 — власник уже не активний ріелтор, 429 — забагато запитів.
 */
export async function authenticate(req: Request): Promise<ApiCtx | NextResponse> {
  const secret = notifySecret();
  if (!secret) return apiError(503, 'not_configured', 'The Hogarli API is not configured on this server.');
  const auth = req.headers.get('authorization') ?? '';
  const key = (auth.match(/^Bearer\s+(.+)$/i)?.[1] ?? req.headers.get('x-api-key') ?? '').trim();
  if (!key.startsWith(API_KEY_PREFIX) || key.length > 80) {
    return apiError(401, 'unauthorized', 'Send your API key as “Authorization: Bearer hog_live_…”. Create one in your dashboard: Import & export → API.');
  }
  const { data, error } = await supabaseAnon().rpc('api_auth', { p_secret: secret, p_hash: hashKey(key) });
  if (error) {
    if (error.code === '42883' || error.code === 'PGRST202') return apiError(503, 'not_configured', 'The Hogarli API is not set up yet: database migration 0100 is missing.');
    return apiError(500, 'server_error', 'Could not check the API key. Try again.');
  }
  if (!data) return apiError(401, 'unauthorized', 'This API key is wrong or was revoked.');
  const url = new URL(req.url);
  const ctx: ApiCtx = {
    keyId: data.keyId, agentId: data.agentId, agentName: data.agentName ?? '',
    agencyId: data.agencyId ?? null, agencyName: data.agencyName ?? '',
    method: req.method.toUpperCase(), path: (url.pathname + url.search).slice(0, 300),
  };
  if (!data.agentOk) {
    await logRequest(ctx, 403);
    return apiError(403, 'forbidden', 'The account that owns this key is no longer an active realtor account.');
  }
  if (data.scopeOk === false) {
    await logRequest(ctx, 403);
    return apiError(403, 'forbidden', 'The person who created this team key no longer manages the team’s listings. Ask a team owner or manager to create a new key.');
  }
  // 0102: API — лише на тарифах з галочкою api (Business, забудовник) або «No limits»
  if (data.planOk === false) {
    await logRequest(ctx, 402);
    return apiError(402, 'plan_required', `The API is included in the Business plan and in developer plans. Your listings stay on Hogarli; upgrade to keep syncing: ${API_PLAN_URL}`);
  }
  if (Number(data.recent) >= API_RATE_PER_MIN) {
    return NextResponse.json({ error: { code: 'rate_limited', message: `Up to ${API_RATE_PER_MIN} requests a minute per key. Send listings in batches of up to ${API_BATCH_MAX}.` } },
      { status: 429, headers: { 'retry-after': '30', 'cache-control': 'no-store' } });
  }
  return ctx;
}

/* ---------- оголошення ---------- */

type Ref = { id: string; slug?: string; name: string };

type Existing = ImportedListing & {
  status: ListingStatus; importOff: boolean; planWait: boolean; developmentId: string | null; createdAt: string;
  agentId?: string; agentName?: string;
  /** 0106: проєкт (ЖК), будинок і квартира */
  development?: Ref | null; building?: Ref | null; unitNo?: string; floor?: number | null;
  /** 0127: термін оренди — long або mid (1–12 місяців) */
  rentTerm?: 'long' | 'mid'; minMonths?: number | null; maxMonths?: number | null;
  /** 0131: характеристики (Features, «In the apartment»), титул і фінансування від власника */
  details?: ListingDetails | null; titled?: boolean; ownerFinancing?: boolean;
};

/** Оголошення так, як його бачить API */
export function publicListing(e: Existing) {
  return {
    id: e.id,
    externalId: e.externalId,
    url: `${SITE_URL}/listings/${e.id}`,
    status: e.status,
    published: e.active,
    review: e.review,
    waitingForPlan: e.planWait,
    title: e.title, deal: e.deal, type: e.type, price: Number(e.price),
    beds: e.beds, baths: Number(e.baths), sqft: e.sqft, lotAcres: Number(e.lotAcres), year: e.year, hoa: Number(e.hoa),
    neighborhood: e.neighborhood, address: e.address, lat: e.lat, lng: e.lng,
    description: e.text, photos: e.photos ?? [], oceanfront: e.oceanfront, tags: e.tags ?? [], sourceUrl: e.sourceUrl,
    titled: e.titled ?? true, ownerFinancing: e.ownerFinancing ?? false,
    details: apiDetails(e.details),
    development: e.development ?? null,
    building: e.building ?? null,
    unitNo: e.unitNo ?? '',
    floor: e.floor ?? null,
    ...(e.deal === 'rent' ? {
      rentTerm: e.rentTerm ?? 'long',
      ...(e.rentTerm === 'mid' ? { minMonths: e.minMonths ?? MID_TERM_MIN, maxMonths: e.maxMonths ?? MID_TERM_MAX } : {}),
    } : {}),
    agent: e.agentId ? { id: e.agentId, name: e.agentName ?? '' } : undefined,
    createdAt: e.createdAt,
  };
}

/** Один externalId — одне оголошення: перше (база ставить квартиру проєкту перед окремим дублікатом, 0106) */
function firstPerRef(list: Existing[]) {
  const seen = new Set<string>();
  return list.filter((e) => (seen.has(e.externalId) ? false : (seen.add(e.externalId), true)));
}

/**
 * Оголошення, які бачить ключ: особистий — свої, ключ команди — усієї команди (0101),
 * і обидва — квартири проєктів, які ключ може вести (0106).
 */
export async function existingListings(ctx: Pick<ApiCtx, 'keyId' | 'agentId'>, refs?: string[]): Promise<Existing[]> {
  const db = supabaseAnon();
  const { data, error } = await db.rpc('api_existing_k', { p_secret: notifySecret(), p_key: ctx.keyId, p_refs: refs ?? null });
  if (!error) return firstPerRef((data ?? []) as Existing[]);
  if (error.code !== 'PGRST202' && error.code !== '42883') throw error;
  // до міграції 0101 — лише особисті ключі
  const old = await db.rpc('api_existing', { p_secret: notifySecret(), p_agent: ctx.agentId, p_refs: refs ?? null });
  if (old.error) throw old.error;
  return (old.data ?? []) as Existing[];
}

export interface ApiMember { id: string; name: string; email: string; role: string; listings: number }

/** Кому ключ може записати оголошення: команда ключа або сам ріелтор */
export async function apiMembers(ctx: Pick<ApiCtx, 'keyId' | 'agentId' | 'agentName'>): Promise<ApiMember[]> {
  const { data, error } = await supabaseAnon().rpc('api_members', { p_secret: notifySecret(), p_key: ctx.keyId });
  if (error) {
    if (error.code === 'PGRST202' || error.code === '42883') return [{ id: ctx.agentId, name: ctx.agentName, email: '', role: 'owner', listings: 0 }];
    throw error;
  }
  return (data ?? []) as ApiMember[];
}

export interface ApiDevelopment {
  id: string; slug: string; name: string; developer: string; neighborhood: string; published: boolean;
  owner: { id: string; name: string | null }; units: number;
  buildings: { id: string; name: string; floors: number | null }[];
}

/** Проєкти (ЖК), у які ключ може публікувати: свої та своєї команди (0106) */
export async function apiDevelopments(ctx: Pick<ApiCtx, 'keyId'>): Promise<ApiDevelopment[]> {
  const { data, error } = await supabaseAnon().rpc('api_developments', { p_secret: notifySecret(), p_key: ctx.keyId });
  if (error) {
    if (error.code === 'PGRST202' || error.code === '42883') return [];
    throw error;
  }
  return (data ?? []) as ApiDevelopment[];
}

const norm = (v: unknown) => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** Проєкт за id, slug або назвою (назва — лише якщо вона однозначна) */
export function findDevelopment(list: ApiDevelopment[], v: unknown): ApiDevelopment | 'ambiguous' | null {
  const s = String(v ?? '').trim();
  if (!s) return null;
  const lower = s.toLowerCase();
  const exact = list.find((d) => d.id === lower || d.slug.toLowerCase() === lower);
  if (exact) return exact;
  const byName = list.filter((d) => norm(d.name) === norm(s));
  if (byName.length > 1) return 'ambiguous';
  return byName[0] ?? null;
}

function findBuilding(dev: ApiDevelopment, v: unknown) {
  const s = String(v ?? '').trim();
  if (!s) return null;
  return dev.buildings.find((b) => b.id === s.toLowerCase()) ?? dev.buildings.find((b) => norm(b.name) === norm(s)) ?? null;
}

/** Поле рядка імпорту → колонка таблиці listings (як у lib/importSync.ts) */
const COLUMN: Record<ImportField, string> = {
  title: 'title', deal: 'deal', type: 'type', price: 'price', beds: 'beds', baths: 'baths', sqft: 'sqft',
  lotAcres: 'lot_acres', year: 'year', hoa: 'hoa', neighborhood: 'neighborhood', address: 'address',
  lat: 'lat', lng: 'lng', text: 'body', photos: 'photos', oceanfront: 'oceanfront', tags: 'tags', sourceUrl: 'source_url',
};
const NEW_FIELDS = Object.keys(COLUMN) as ImportField[];

function columnsOf(row: Partial<ImportRow>, fields: ImportField[]) {
  const out: Record<string, unknown> = {};
  for (const f of fields) if (row[f] !== undefined) out[COLUMN[f]] = row[f];
  if (typeof row.neighborhood === 'string' && fields.includes('neighborhood')) out.island = islandFor(row.neighborhood);
  return out;
}

type TermValue = { term: 'mid'; minMonths: number; maxMonths: number } | null;

/**
 * Термін оренди з тіла запиту (0127): rentTerm / rent_term / term — long або mid,
 * minMonths / maxMonths — від і до скількох місяців (1–12, за замовчуванням 1–3).
 * Нічого не прислали — undefined (не чіпаємо); long — null (звичайна оренда).
 */
export function termOf(b: Record<string, unknown>): { value: TermValue } | 'error' | undefined {
  const raw = [b.rentTerm, b.rent_term, b.term].find((v) => v !== undefined && v !== null);
  const months = (v: unknown) => {
    if (v === undefined || v === null || v === '') return undefined;
    const n = Number(v);
    return Number.isInteger(n) && n >= 1 && n <= MID_TERM_LIMIT ? n : NaN;
  };
  const min = months(b.minMonths ?? b.min_months);
  const max = months(b.maxMonths ?? b.max_months);
  if (raw === undefined) return undefined;
  const kind = String(raw).trim().toLowerCase().replace(/[\s_-]/g, '');
  if (kind === 'long' || kind === 'longterm' || kind === '') return { value: null };
  if (kind !== 'mid' && kind !== 'midterm') return 'error';
  if (Number.isNaN(min) || Number.isNaN(max)) return 'error';
  const d = cleanDetails({ term: 'mid', minMonths: min, maxMonths: max });
  return { value: { term: 'mid', minMonths: d.minMonths!, maxMonths: d.maxMonths! } };
}

const sameTerm = (v: TermValue, cur: Existing) => (v === null
  ? cur.rentTerm !== 'mid'
  : cur.rentTerm === 'mid' && cur.minMonths === v.minMonths && cur.maxMonths === v.maxMonths);

/**
 * Тіло запиту → рядок імпорту. Терпимо до назв полів, які шлють PMS:
 * ref / reference, description / text, city / town як запасний район, areaM2, features.
 */
export function rowFromBody(raw: unknown, line: number, refFromPath?: string) {
  const b = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const pick = (...keys: string[]) => keys.map((k) => b[k]).find((v) => v !== undefined && v !== null);
  const row: Record<string, unknown> = { line };
  row.externalId = refFromPath ?? pick('externalId', 'external_id', 'ref', 'reference');
  const copy = (to: string, ...from: string[]) => { const v = pick(...from); if (v !== undefined) row[to] = v; };
  copy('title', 'title', 'name');
  const deal = pick('deal', 'dealType', 'deal_type');
  if (deal !== undefined) row.deal = dealOf(deal) ?? String(deal);
  const type = pick('type', 'propertyType', 'property_type');
  if (type !== undefined) row.type = typeOf(type) ?? String(type);
  copy('price', 'price');
  copy('beds', 'beds', 'bedrooms');
  copy('baths', 'baths', 'bathrooms');
  copy('sqft', 'sqft', 'areaSqft', 'area_sqft');
  const m2 = Number(pick('areaM2', 'area_m2', 'm2'));
  if (row.sqft === undefined && Number.isFinite(m2) && m2 > 0) row.sqft = Math.round(m2 * SQFT_PER_M2);
  copy('lotAcres', 'lotAcres', 'lot_acres');
  copy('year', 'year', 'yearBuilt');
  copy('hoa', 'hoa');
  const area = pick('neighborhood', 'neighbourhood', 'area');
  const city = pick('city', 'town');
  if (area !== undefined || city !== undefined) {
    row.neighborhood = matchArea(...[area, city].map((v) => (v === undefined ? undefined : String(v)))) ?? '';
  }
  copy('address', 'address');
  copy('lat', 'lat', 'latitude');
  copy('lng', 'lng', 'longitude');
  copy('text', 'description', 'text', 'body');
  copy('photos', 'photos', 'images');
  copy('oceanfront', 'oceanfront', 'beachfront');
  copy('tags', 'tags', 'features', 'amenities');
  copy('sourceUrl', 'sourceUrl', 'source_url', 'url');
  const status = pick('status');
  const agent = pick('agent', 'agentId', 'agent_id', 'agentEmail', 'agent_email');
  // 0106: квартира проєкту
  let development: unknown = pick('development', 'developmentId', 'development_id', 'developmentSlug', 'project', 'projectId', 'project_id');
  if (development && typeof development === 'object') {
    const d = development as Record<string, unknown>;
    development = d.id ?? d.slug ?? d.name;
  }
  let building: unknown = pick('building', 'buildingId', 'building_id');
  if (building && typeof building === 'object') {
    const d = building as Record<string, unknown>;
    building = d.id ?? d.name;
  }
  const unitNo = pick('unitNo', 'unit_no', 'unit', 'unitNumber');
  const floor = pick('floor');
  return {
    raw: row, status, published: pick('published'), agent, development, building, unitNo, floor, term: termOf(b),
    details: detailsPatchOf(b),
    titled: pick('titled', 'freeAndClearTitle', 'free_and_clear_title', 'clearTitle', 'clear_title'),
    ownerFinancing: pick('ownerFinancing', 'owner_financing'),
  };
}

export type ItemResult = {
  externalId: string;
  action: 'created' | 'updated' | 'unchanged' | 'error';
  id?: string;
  url?: string;
  status?: ListingStatus;
  published?: boolean;
  review?: string;
  /** понад ліміт тарифу: збережено, але приховано до оплати */
  waitingForPlan?: boolean;
  changed?: string[];
  agent?: { id: string; name: string };
  error?: string;
};

/**
 * Створити або оновити оголошення за externalId (ідемпотентно). Поле, якого немає в запиті,
 * не чіпаємо. `status` — available / reserved / sold / rented (продане й здане зникає з каталогу).
 * `published: false` — зняти з показу; `true` — повернути те, що зняли API чи фід.
 */
export async function upsertListings(ctx: ApiCtx, items: unknown[], refFromPath?: string): Promise<ItemResult[]> {
  const parsed = items.map((it, i) => rowFromBody(it, i + 1, refFromPath));
  const refs = parsed.map((p) => String(p.raw.externalId ?? '').trim()).filter(Boolean);
  const existing = await existingListings(ctx, refs.length ? [...new Set(refs)] : ['']);

  // проєкт і будинок: id, slug або назва з GET /api/v1/developments
  const wantsDev = parsed.some((p) => (p.development !== undefined && p.development !== '') || (p.building !== undefined && p.building !== ''));
  const devs = wantsDev ? await apiDevelopments(ctx) : [];
  // нова квартира проєкту без району — район проєкту
  for (const p of parsed) {
    if (p.raw.neighborhood !== undefined || !p.development || existing.some((e) => e.externalId === String(p.raw.externalId ?? '').trim())) continue;
    const d = findDevelopment(devs, p.development);
    if (d && d !== 'ambiguous' && d.neighborhood) p.raw.neighborhood = matchArea(...d.neighborhood.split(',').map((x) => x.trim()), d.neighborhood) ?? d.neighborhood;
  }

  // ріелтор оголошення: id або email людини з команди ключа (GET /api/v1/agents)
  const wantsAgent = parsed.some((p) => p.agent !== undefined && p.agent !== '');
  const members = wantsAgent ? await apiMembers(ctx) : [];
  const memberOf = (v: unknown): string | null => {
    const s = String(v ?? '').trim().toLowerCase();
    if (!s) return null;
    const m = members.find((x) => x.id.toLowerCase() === s || (x.email && x.email.toLowerCase() === s));
    return m ? m.id : null;
  };
  const byId = new Map(existing.map((e) => [e.id, e]));
  const plans = planImport(parsed.map((p) => p.raw), existing);

  const results: ItemResult[] = [];
  const newRows: Record<string, unknown>[] = [];
  const updates: { id: string; ref: string; set: Record<string, unknown> }[] = [];
  const off: string[] = [];
  const on: string[] = [];

  plans.forEach((p, i) => {
    const { status, published } = parsed[i];
    const ref = String(p.row.externalId ?? '');
    if (status !== undefined && !LISTING_STATUSES.includes(status as ListingStatus)) {
      results.push({ externalId: ref, action: 'error', error: 'Unknown status — use available, reserved, sold or rented' });
      return;
    }
    if (published !== undefined && typeof published !== 'boolean') {
      results.push({ externalId: ref, action: 'error', error: 'published must be true or false' });
      return;
    }
    if (p.kind === 'error') {
      results.push({ externalId: ref, action: 'error', error: p.message });
      return;
    }
    const wanted = parsed[i].agent;
    let agentId: string | null = null;
    if (wanted !== undefined && wanted !== '') {
      agentId = memberOf(wanted);
      if (!agentId) {
        results.push({ externalId: ref, action: 'error', error: ctx.agencyId
          ? 'agent is not in this team — GET /api/v1/agents lists the people you can use'
          : 'agent works only with a team key; a personal key always publishes as its owner' });
        return;
      }
    }
    // проєкт / будинок / квартира / поверх
    const unit: Record<string, unknown> = {};
    const cur0 = p.kind === 'new' ? undefined : byId.get(p.id);
    const { development, building, unitNo, floor, term, details, titled, ownerFinancing } = parsed[i];
    if (term === 'error') {
      results.push({ externalId: ref, action: 'error', error: 'rentTerm must be long or mid; minMonths and maxMonths are whole months from 1 to 12' });
      return;
    }
    if (details && 'error' in details) {
      results.push({ externalId: ref, action: 'error', error: details.error });
      return;
    }
    if (titled !== undefined && typeof titled !== 'boolean') {
      results.push({ externalId: ref, action: 'error', error: 'titled must be true or false' });
      return;
    }
    if (ownerFinancing !== undefined && typeof ownerFinancing !== 'boolean') {
      results.push({ externalId: ref, action: 'error', error: 'ownerFinancing must be true or false' });
      return;
    }
    const patch = details && 'patch' in details ? details.patch : undefined;
    let dev: ApiDevelopment | null = null;
    if (development !== undefined) {
      if (development === '' || development === null) {
        if (cur0?.developmentId) unit.development_id = '';
      } else {
        const found = findDevelopment(devs, development);
        if (found === 'ambiguous') {
          results.push({ externalId: ref, action: 'error', error: 'Several developments have this name — send its id or slug from GET /api/v1/developments' });
          return;
        }
        if (!found) {
          results.push({ externalId: ref, action: 'error', error: `Unknown development “${String(development).slice(0, 80)}” — GET /api/v1/developments lists the ones this key can publish into` });
          return;
        }
        dev = found;
        if (found.id !== cur0?.developmentId) unit.development_id = found.id;
      }
    }
    if (building !== undefined && building !== '' && building !== null) {
      const inDev = dev ?? devs.find((d) => d.id === cur0?.developmentId) ?? null;
      const b = inDev ? findBuilding(inDev, building) : null;
      if (!b) {
        results.push({ externalId: ref, action: 'error', error: inDev
          ? `Unknown building “${String(building).slice(0, 80)}” in ${inDev.name}`
          : 'building needs a development' });
        return;
      }
      if (b.id !== cur0?.building?.id) unit.building_id = b.id;
    }
    if (unitNo !== undefined && unitNo !== null && String(unitNo).trim() !== (cur0?.unitNo ?? '')) unit.unit_no = String(unitNo).trim().slice(0, 20);
    if (floor !== undefined) {
      const f = floor === null || floor === '' ? null : Math.round(Number(floor));
      if (f !== null && (!Number.isFinite(f) || f < -5 || f > 200)) {
        results.push({ externalId: ref, action: 'error', error: 'floor must be a whole number' });
        return;
      }
      if (f !== (cur0?.floor ?? null)) unit.floor = f ?? '';
    }

    if (p.kind === 'new') {
      const input = newListingInput(p.row);
      const cols = columnsOf(input as Partial<ImportRow>, NEW_FIELDS);
      // квартира проєкту без координат і району — беремо їх у проєкту (у базі)
      if (dev && p.row.lat === undefined) { delete cols.lat; delete cols.lng; }
      newRows.push({ external_id: ref, ...cols, ...(status ? { status } : {}), ...(term ? { term: term.value } : {}),
        ...(patch ? { details: patch } : {}),
        ...(titled !== undefined ? { titled } : {}), ...(ownerFinancing !== undefined ? { owner_financing: ownerFinancing } : {}),
        ...(agentId ? { agent_id: agentId } : {}), ...unit });
      results.push({ externalId: ref, action: 'created' });
      if (published === false) results[results.length - 1].published = false; // знімемо після створення
      return;
    }
    const cur = byId.get(p.id)!;
    const set = p.kind === 'update' ? columnsOf(p.row, p.fields) : {};
    const changed = p.kind === 'update' ? [...p.fields] as string[] : [];
    if (status && status !== cur.status) { set.status = status; changed.push('status'); }
    if (agentId && cur.agentId && agentId !== cur.agentId) { set.agent_id = agentId; changed.push('agent'); }
    const UNIT_NAMES: Record<string, string> = { development_id: 'development', building_id: 'building', unit_no: 'unitNo', floor: 'floor' };
    for (const [col, v] of Object.entries(unit)) { set[col] = v; changed.push(UNIT_NAMES[col]); }
    if (term && !sameTerm(term.value, cur)) { set.term = term.value; changed.push('rentTerm'); }
    if (patch) {
      const diff = changedDetails(patch, cur.details);
      if (Object.keys(diff).length) { set.details = diff; changed.push(...Object.keys(diff).map((k) => `details.${k}`)); }
    }
    if (titled !== undefined && titled !== (cur.titled ?? true)) { set.titled = titled; changed.push('titled'); }
    if (ownerFinancing !== undefined && ownerFinancing !== (cur.ownerFinancing ?? false)) { set.owner_financing = ownerFinancing; changed.push('ownerFinancing'); }
    if (Object.keys(set).length) updates.push({ id: p.id, ref, set });
    if (published === false && cur.active) { off.push(p.id); changed.push('published'); }
    if (published === true && !cur.active && cur.importOff) { on.push(p.id); changed.push('published'); }
    results.push({ externalId: ref, action: changed.length ? 'updated' : 'unchanged', id: p.id, changed });
  });

  if (newRows.length || updates.length || off.length || on.length) {
    const { data, error } = await supabaseAnon().rpc('api_write', {
      p_secret: notifySecret(), p_key: ctx.keyId, p_new: newRows, p_updates: updates, p_off: off, p_on: on,
    });
    if (error) throw error;
    const created = new Map<string, string>((data.created ?? []).map((c: { ref: string; id: string }) => [c.ref, c.id]));
    const failed = new Map<string, string>((data.errors ?? []).map((e: { ref: string; error: string }) => [e.ref, e.error]));
    // нове, яке просили одразу не показувати
    const hideNew = results.filter((r) => r.action === 'created' && r.published === false && created.has(r.externalId))
      .map((r) => created.get(r.externalId)!);
    if (hideNew.length) {
      await supabaseAnon().rpc('api_write', { p_secret: notifySecret(), p_key: ctx.keyId, p_new: [], p_updates: [], p_off: hideNew, p_on: [] });
    }
    for (const r of results) {
      if (r.action === 'error') continue;
      if (failed.has(r.externalId)) { r.action = 'error'; r.error = cleanDbError(failed.get(r.externalId)!); delete r.changed; continue; }
      if (r.action === 'created') {
        const id = created.get(r.externalId);
        if (!id) { r.action = 'error'; r.error = 'Could not create the listing'; continue; }
        r.id = id;
      }
    }
  }

  // пометка «API · ключ» і на тих, що ключ не створював, а оновлює (міграція 0108)
  const touched = results.filter((r) => r.id && (r.action === 'updated' || r.action === 'unchanged')).map((r) => r.id!);
  if (touched.length) {
    try {
      await supabaseAnon().rpc('api_touch', { p_secret: notifySecret(), p_key: ctx.keyId, p_ids: [...new Set(touched)] });
    } catch { /* пометка не головне */ }
  }

  // актуальний стан тих, що вдалися
  const okIds = results.filter((r) => r.id && r.action !== 'error').map((r) => r.externalId);
  if (okIds.length) {
    const fresh = new Map((await existingListings(ctx, [...new Set(okIds)])).map((e) => [e.externalId, e]));
    for (const r of results) {
      const e = r.action !== 'error' ? fresh.get(r.externalId) : undefined;
      if (!e) continue;
      Object.assign(r, { id: e.id, url: `${SITE_URL}/listings/${e.id}`, status: e.status, published: e.active, review: e.review });
      if (e.agentId) r.agent = { id: e.agentId, name: e.agentName ?? '' };
      if (e.planWait) r.waitingForPlan = true;
      if (r.changed && !r.changed.length) delete r.changed;
    }
  }
  return results;
}

/** Текст помилки бази → зрозумілий інтегратору */
function cleanDbError(msg: string) {
  if (/listings_agent_external_idx|duplicate key/i.test(msg)) return 'A listing with this externalId already exists';
  if (/agent is not in this team|agent works only/i.test(msg)) return msg;
  if (/no longer manages/i.test(msg)) return 'The person who created this team key no longer manages the team’s listings';
  if (/plan allows/i.test(msg)) return msg.slice(0, 200);
  if (/development is not one|building is not in|building needs/i.test(msg)) return msg;
  if (/check constraint/i.test(msg)) return 'A value is out of range — check deal, type, status, price and coordinates';
  return msg.slice(0, 200);
}

export const countsOf = (results: ItemResult[]) => ({
  created: results.filter((r) => r.action === 'created').length,
  updated: results.filter((r) => r.action === 'updated').length,
  unchanged: results.filter((r) => r.action === 'unchanged').length,
  errors: results.filter((r) => r.action === 'error').length,
});

/** Для журналу ключа: які поля прислали (з кількістю оголошень) і які з них справді змінились */
export function logCountsOf(results: ItemResult[], items: unknown[]): Counts {
  const sent: Record<string, number> = {};
  for (const it of items) {
    if (!it || typeof it !== 'object' || Array.isArray(it)) continue;
    for (const k of Object.keys(it).slice(0, 80)) {
      const key = k.slice(0, 40);
      sent[key] = (sent[key] ?? 0) + 1;
    }
  }
  const changed: Record<string, number> = {};
  for (const r of results) for (const f of r.changed ?? []) changed[f] = (changed[f] ?? 0) + 1;
  return { ...countsOf(results), sent, changed };
}

export const errorsOf = (results: ItemResult[]) =>
  results.filter((r) => r.action === 'error').map((r) => ({ ref: r.externalId, error: r.error ?? '' }));
