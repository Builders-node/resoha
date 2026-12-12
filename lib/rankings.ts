import { loadRanking, rankingPeriod, TOP_N, type AgentRank, type RankingPeriod } from './agentRanking';
import { agencyBoard, listDevelopers, listDevelopments, queryListings, ALL_LISTINGS } from './db';
import { listingScore } from './listingScore';
import { supabaseServer } from './supabase/server';
import type { Agency, Developer, Development, Listing } from './types';

/**
 * Рейтинги місяця для агентів, агенцій і забудовників і їхній архів (міграція 0085).
 *
 * Живий рейтинг рахується за минулий календарний місяць (як «Агент місяця», lib/agentRanking.ts).
 * 1-го числа cron /api/cron/rankings заморожує його в ranking_snapshots разом з обсягами
 * (перегляди, контакти, заявки, угоди) — так копиться статистика за всі місяці й роки.
 * Сторінка місяця спершу шукає знімок; знімка нема — показує живий розрахунок (лише для минулого місяця).
 */
export type RankKind = 'agent' | 'agency' | 'developer';
export const RANK_KINDS: RankKind[] = ['agent', 'agency', 'developer'];
/** Сегмент адреси: /agents/top/agencies, /agents/top/developers/2026-11 */
export const KIND_SLUG: Record<RankKind, string> = { agent: 'agents', agency: 'agencies', developer: 'developers' };
export const kindFromSlug = (s: string): RankKind | null =>
  (Object.keys(KIND_SLUG) as RankKind[]).find((k) => KIND_SLUG[k] === s) ?? null;
export { rankHref } from './rankHref';

/** Ваги — 100 балів у кожного типу. Затверджено Edward 03.12.2026. */
export const AGENCY_WEIGHTS = { quality: 35, response: 30, reviews: 20, activity: 15 } as const;
export const DEVELOPER_WEIGHTS = { pages: 30, response: 30, docs: 20, progress: 20 } as const;

/** Пороги, з яких пункт дає повний бал або взагалі рахується */
export const AGENCY_RULES = { fullListings: 10, minLeads: 5, fullReviews: 10, fullNew: 10 } as const;
export const DEVELOPER_RULES = { minLeads: 3 } as const;

export type RankRow = {
  id: string;
  name: string;
  /** агенція агента, «Independent agent», кількість ЖК… */
  subtitle: string;
  /** id агента / агенції або slug забудовника — для посилання */
  slug: string;
  avatar: string;
  /** фірмовий колір агенції — для квадрата з ініціалами */
  brand: string;
  verified: boolean;
  rank: number;
  score: number;
  top: boolean;
  parts: Record<string, number>;
  /** публічні показники; null — даних замало («not enough enquiries») */
  metrics: Record<string, number | null>;
  /** обсяги — лише для запису в архів (не показуємо публічно) */
  volume?: Volume;
};
export type Volume = { views: number; contacts: number; leads: number; deals: number };

const round1 = (n: number) => Math.round(n * 10) / 10;
const avg = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : 0);

function finish(rows: RankRow[]): RankRow[] {
  rows.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  rows.forEach((r, i) => { r.rank = i + 1; r.top = i < TOP_N && r.score > 0; });
  return rows;
}

/* ---------- агенти: те саме, що lib/agentRanking, у спільному вигляді ---------- */
export function agentRows(rows: AgentRank[]): RankRow[] {
  return rows.map((r) => ({
    id: r.agent.id, name: r.agent.name, subtitle: r.agent.agency || '', slug: r.agent.id,
    avatar: r.agent.avatar, brand: '', verified: r.agent.verified,
    rank: r.rank, score: r.score, top: r.top, parts: r.parts,
    metrics: {
      listings: r.listings, qualityPct: r.qualityPct,
      replyPct: r.response?.enough ? Math.round(r.response.answeredShare * 100) : null,
      reviews: r.agent.reviews, rating: r.agent.reviews > 0 ? r.agent.rating : null,
    },
  }));
}

/* ---------- агенції ---------- */
export type EntityStat = { kind: string; entityId: string; leads: number; answered: number; reviews: number; rating: number };

export function rankAgencies(agencies: Agency[], listings: Listing[], stats: EntityStat[], period: RankingPeriod): RankRow[] {
  const W = AGENCY_WEIGHTS, R = AGENCY_RULES;
  const byAgency = new Map<string, Listing[]>();
  listings.forEach((l) => { if (l.agencyId) byAgency.set(l.agencyId, [...(byAgency.get(l.agencyId) ?? []), l]); });
  const st = new Map(stats.filter((s) => s.kind === 'agency').map((s) => [s.entityId, s]));
  const from = new Date(period.from).getTime(), to = new Date(period.to).getTime();

  return finish(agencies
    .filter((a) => (byAgency.get(a.id)?.length ?? 0) > 0)
    .map((a) => {
      const own = byAgency.get(a.id)!;
      const qualityPct = Math.round(avg(own.map((l) => listingScore(l).pct)));
      const quality = W.quality * (qualityPct / 100) * Math.min(1, own.length / R.fullListings);
      const s = st.get(a.id);
      const enough = !!s && s.leads >= R.minLeads;
      const response = enough ? W.response * (s!.answered / s!.leads) : 0;
      const reviews = s && s.reviews > 0 ? W.reviews * (s.rating / 5) * Math.min(1, s.reviews / R.fullReviews) : 0;
      const fresh = own.filter((l) => { const t = new Date(l.createdAt).getTime(); return t >= from && t < to; }).length;
      const activity = W.activity * Math.min(1, fresh / R.fullNew);
      return {
        id: a.id, name: a.name, subtitle: '', slug: a.id, avatar: '', brand: a.brand, verified: a.verified,
        rank: 0, top: false, score: Math.round(quality + response + reviews + activity),
        parts: { quality: round1(quality), response: round1(response), reviews: round1(reviews), activity: round1(activity) },
        metrics: {
          listings: own.length, qualityPct, replyPct: enough ? Math.round((s!.answered / s!.leads) * 100) : null,
          reviews: s?.reviews ?? 0, rating: s && s.reviews > 0 ? Number(s.rating) : null, newListings: fresh,
        },
      };
    }));
}

/* ---------- забудовники ---------- */
// типова точка, яку база ставить, коли координат не дали (як у listingScore)
const defaultPin = (d: Development) => !d.lat || !d.lng || (d.lat === 16.3 && d.lng === -86.59);

/** Повнота сторінки ЖК для покупця, %: фото, опис, квартири з цінами, розстрочка, карта, зручності, термін */
export function developmentPagePct(d: Development, units: number): number {
  const checks: [number, boolean][] = [
    [15, d.photos.length > 0],
    [10, d.photos.length >= 10],
    [15, d.text.trim().length >= 300],
    [20, units > 0],
    [10, d.finance.downPct !== null || d.finance.months !== null || Boolean(d.payment.trim())],
    [10, !defaultPin(d)],
    [10, d.amenities.length >= 3],
    [10, Boolean(d.completion.trim()) || d.stage === 'delivered' || d.stage === 'built'],
  ];
  const total = checks.reduce((s, [w]) => s + w, 0);
  return Math.round((checks.reduce((s, [w, ok]) => s + (ok ? w : 0), 0) / total) * 100);
}

/** Стадії, де покупець чекає щомісячних фото стройки */
const BUILDING = new Set(['prep', 'construction']);

export function rankDevelopers(
  developers: Developer[], developments: Development[], units: Map<string, number>,
  verifiedDocs: Set<string>, progressDevs: Set<string>, stats: EntityStat[],
): RankRow[] {
  const W = DEVELOPER_WEIGHTS;
  const byDev = new Map<string, Development[]>();
  developments.forEach((d) => { if (d.developerId) byDev.set(d.developerId, [...(byDev.get(d.developerId) ?? []), d]); });
  const st = new Map(stats.filter((s) => s.kind === 'developer').map((s) => [s.entityId, s]));

  return finish(developers
    .filter((c) => (byDev.get(c.id)?.length ?? 0) > 0)
    .map((c) => {
      const own = byDev.get(c.id)!;
      const pagePct = Math.round(avg(own.map((d) => developmentPagePct(d, units.get(d.id) ?? 0))));
      const pages = W.pages * (pagePct / 100);
      const s = st.get(c.id);
      const enough = !!s && s.leads >= DEVELOPER_RULES.minLeads;
      const response = enough ? W.response * (s!.answered / s!.leads) : 0;
      const withDocs = own.filter((d) => verifiedDocs.has(d.id)).length;
      const docs = W.docs * (withDocs / own.length);
      const building = own.filter((d) => BUILDING.has(d.stage));
      const updated = building.filter((d) => progressDevs.has(d.id)).length;
      // нічого не будується (здано або ще в планах) — пункт не карає
      const progress = building.length ? W.progress * (updated / building.length) : W.progress;
      return {
        id: c.id, name: c.name, subtitle: '', slug: c.slug, avatar: c.logo, brand: '', verified: c.verified,
        rank: 0, top: false, score: Math.round(pages + response + docs + progress),
        parts: { pages: round1(pages), response: round1(response), docs: round1(docs), progress: round1(progress) },
        metrics: {
          developments: own.length, units: own.reduce((n, d) => n + (units.get(d.id) ?? 0), 0), pagePct,
          replyPct: enough ? Math.round((s!.answered / s!.leads) * 100) : null,
          docsPct: Math.round((withDocs / own.length) * 100),
          building: building.length, updated,
        },
      };
    }));
}

/* ---------- завантаження з бази ---------- */
const db = async () => supabaseServer();
type Row = Record<string, unknown>;

async function entityStats(period: RankingPeriod): Promise<EntityStat[]> {
  const { data, error } = await (await db()).rpc('ranking_entity_stats', { p_from: period.from, p_to: period.to });
  if (error) return [];
  return ((data ?? []) as Row[]).map((r) => ({
    kind: String(r.kind), entityId: String(r.entity_id), leads: Number(r.leads) || 0, answered: Number(r.answered) || 0,
    reviews: Number(r.reviews) || 0, rating: Number(r.rating) || 0,
  }));
}

async function liveAgencies(period: RankingPeriod) {
  const [board, listings, stats] = await Promise.all([agencyBoard(), queryListings({}, ALL_LISTINGS), entityStats(period)]);
  return rankAgencies(board.map((b) => b.agency), listings, stats, period);
}

async function liveDevelopers(period: RankingPeriod) {
  const client = await db();
  const month = period.month.slice(0, 10);
  const [developers, developments, listings, docs, progress, stats] = await Promise.all([
    listDevelopers(),
    listDevelopments(),
    queryListings({}, ALL_LISTINGS),
    client.from('development_documents').select('development_id').eq('verified', true).limit(5000),
    // фото стройки «за місяць»: або підписані цим місяцем, або додані протягом нього
    client.from('development_progress').select('development_id, month, created_at')
      .or(`month.eq.${month},and(created_at.gte.${period.from},created_at.lt.${period.to})`).limit(5000),
    entityStats(period),
  ]);
  const units = new Map<string, number>();
  listings.forEach((l) => { if (l.developmentId) units.set(l.developmentId, (units.get(l.developmentId) ?? 0) + 1); });
  const ids = (r: { data: Row[] | null }) => new Set((r.data ?? []).map((x) => String(x.development_id)));
  return rankDevelopers(developers, developments, units, ids(docs), ids(progress), stats);
}

/** Живий рейтинг за минулий місяць */
export async function liveRanking(kind: RankKind, now = new Date()): Promise<{ period: RankingPeriod; rows: RankRow[] }> {
  const period = rankingPeriod(now);
  if (kind === 'agent') {
    const r = await loadRanking(now);
    return { period, rows: agentRows(r.rows) };
  }
  return { period, rows: kind === 'agency' ? await liveAgencies(period) : await liveDevelopers(period) };
}

/* ---------- архів ---------- */
export type PeriodType = 'month' | 'year';
const SNAP_COLS = 'entity_id, name, subtitle, slug, rank, score, top, parts, metrics';

const fromSnap = (r: Row): RankRow => ({
  id: String(r.entity_id), name: String(r.name ?? ''), subtitle: String(r.subtitle ?? ''), slug: String(r.slug ?? ''),
  avatar: String((r.metrics as Row)?.avatar ?? ''), brand: String((r.metrics as Row)?.brand ?? ''),
  verified: Boolean((r.metrics as Row)?.verified), rank: Number(r.rank), score: Number(r.score), top: Boolean(r.top),
  parts: (r.parts ?? {}) as Record<string, number>, metrics: (r.metrics ?? {}) as Record<string, number | null>,
});

/** Рядки для запису в ranking_snapshots: оформлення (аватар, колір, Verified) — у metrics, щоб архів не залежав від змін */
export const toSnapRows = (rows: RankRow[]) => rows.map((r) => ({
  entity_id: r.id, name: r.name, subtitle: r.subtitle, slug: r.slug, rank: r.rank, score: r.score, top: r.top,
  parts: r.parts, metrics: { ...r.metrics, avatar: r.avatar, brand: r.brand, verified: r.verified }, volume: r.volume ?? {},
}));

export async function loadSnapshot(kind: RankKind, type: PeriodType, period: string): Promise<RankRow[] | null> {
  const { data, error } = await (await db()).from('ranking_snapshots').select(SNAP_COLS)
    .eq('kind', kind).eq('period_type', type).eq('period', period).order('rank').limit(1000);
  if (error || !data?.length) return null;
  return (data as Row[]).map(fromSnap);
}

/** Місяць: знімок, а для минулого місяця без знімка — живий розрахунок. `frozen` — чи це вже архів. */
export async function loadMonth(kind: RankKind, month: string, now = new Date()) {
  const snap = await loadSnapshot(kind, 'month', month).catch(() => null);
  if (snap) return { rows: snap, frozen: true };
  if (rankingPeriod(now).month.slice(0, 10) !== month) return { rows: [] as RankRow[], frozen: false };
  const live = await liveRanking(kind, now).catch(() => ({ rows: [] as RankRow[] }));
  return { rows: live.rows, frozen: false };
}

/**
 * Звання «Топ-агент» для профілю, бейджа й сторіс — завжди з того самого знімка, що й сторінка рейтингу.
 * Раніше профіль щодня перераховував «минулий місяць» за сьогоднішніми оголошеннями, тож
 * ріелтор, що прийшов у грудні, ставав «топом листопада», хоча в архіві листопада його нема.
 * Знімка ще нема (перші години 1-го числа) — живий розрахунок, як на сторінці рейтингу.
 */
export type AgentAward = { rank: number; month: string; score: number; listings: number; top: boolean };

/** Місце ріелтора в останньому закритому місяці (будь-яке, не лише топ) — для сторіс */
export async function agentMonthPlace(agentId: string, now = new Date()): Promise<AgentAward | null> {
  const month = rankingPeriod(now).month.slice(0, 10);
  const { rows } = await loadMonth('agent', month, now);
  const me = rows.find((r) => r.id === agentId);
  return me ? { rank: me.rank, month, score: me.score, listings: Number(me.metrics.listings ?? 0), top: me.top } : null;
}

export async function agentAward(agentId: string, now = new Date()): Promise<AgentAward | null> {
  const me = await agentMonthPlace(agentId, now);
  return me?.top ? me : null;
}

/**
 * Рік: середній бал за місяці року, що є в архіві (місяць без участі — 0 балів),
 * плюс скільки місяців у рейтингу, скільки разів у топі і найкраще місце.
 */
export function yearRows(months: { period: string; rows: RankRow[] }[]): RankRow[] {
  const n = months.length;
  if (!n) return [];
  const acc = new Map<string, RankRow & { sum: number; ranked: number; inTop: number; best: number }>();
  for (const m of [...months].sort((a, b) => a.period.localeCompare(b.period))) {
    for (const r of m.rows) {
      const a = acc.get(r.id) ?? { ...r, sum: 0, ranked: 0, inTop: 0, best: Infinity };
      // назва й оформлення — з найсвіжішого місяця
      Object.assign(a, { name: r.name, subtitle: r.subtitle, slug: r.slug, avatar: r.avatar, brand: r.brand, verified: r.verified });
      a.sum += r.score; a.ranked += 1; a.inTop += r.top ? 1 : 0; a.best = Math.min(a.best, r.rank);
      acc.set(r.id, a);
    }
  }
  return finish([...acc.values()].map((a) => ({
    id: a.id, name: a.name, subtitle: a.subtitle, slug: a.slug, avatar: a.avatar, brand: a.brand, verified: a.verified,
    rank: 0, top: false, score: Math.round(a.sum / n), parts: {},
    metrics: { months: a.ranked, monthsTotal: n, inTop: a.inTop, best: a.best },
  })));
}

export async function monthSnapshotsOfYear(kind: RankKind, year: number) {
  const { data, error } = await (await db()).from('ranking_snapshots').select(`period, ${SNAP_COLS}`)
    .eq('kind', kind).eq('period_type', 'month').gte('period', `${year}-01-01`).lt('period', `${year + 1}-01-01`)
    .order('period').limit(20000);
  if (error) return [];
  const by = new Map<string, RankRow[]>();
  (data as Row[]).forEach((r) => by.set(String(r.period), [...(by.get(String(r.period)) ?? []), fromSnap(r)]));
  return [...by.entries()].map(([period, rows]) => ({ period, rows }));
}

/** Рік: знімок року, а поки року немає в архіві — підсумок за місяці, що вже є («so far») */
export async function loadYear(kind: RankKind, year: number) {
  const snap = await loadSnapshot(kind, 'year', `${year}-01-01`).catch(() => null);
  if (snap) return { rows: snap, frozen: true, months: Number(snap[0]?.metrics.monthsTotal ?? 0) };
  const months = await monthSnapshotsOfYear(kind, year).catch(() => []);
  return { rows: yearRows(months), frozen: false, months: months.length };
}

/** Які періоди вже є в архіві: { month: ['2026-11-01', …], year: ['2026-01-01'] } для кожного типу */
export async function archivePeriods() {
  const { data } = await (await db()).from('ranking_snapshots').select('kind, period_type, period')
    .eq('rank', 1).order('period', { ascending: false }).limit(2000);
  const out: Record<RankKind, { month: string[]; year: string[] }> = {
    agent: { month: [], year: [] }, agency: { month: [], year: [] }, developer: { month: [], year: [] },
  };
  ((data ?? []) as Row[]).forEach((r) => {
    const k = r.kind as RankKind, t = r.period_type as PeriodType;
    if (out[k] && !out[k][t].includes(String(r.period))) out[k][t].push(String(r.period));
  });
  return out;
}

/** «2026-11» → '2026-11-01' (місяць) і «2026» → рік; інше — null */
export function parsePeriod(s: string): { type: 'month'; month: string } | { type: 'year'; year: number } | null {
  const m = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(s);
  if (m) return { type: 'month', month: `${m[1]}-${m[2]}-01` };
  const y = /^(20\d{2})$/.exec(s);
  if (y) return { type: 'year', year: Number(y[1]) };
  return null;
}
