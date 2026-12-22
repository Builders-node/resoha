import type { SupabaseClient } from '@supabase/supabase-js';
import type { Agent } from '../types';
import { TOPICS } from './topics';
import { slugify } from './bodyText';

/**
 * Редактор блогу й гайдів (міграції 0120, 0124): спільний для автора (/write) і адміна (Admin → Blog).
 * Права перевіряє база (RLS): автор бачить і править лише свої тексти, адмін — усі. Тут — лише форма даних
 * і перевірка того, що прийшло з браузера.
 */

/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>;

export type ContentKind = 'post' | 'guide';
export type ContentStatus = 'draft' | 'review' | 'published' | 'archived';
export const STATUSES: ContentStatus[] = ['draft', 'review', 'published', 'archived'];

/** Рядок таблиці в редакторі. */
export type ContentItem = {
  id: string;
  kind: ContentKind;
  slug: string;
  status: ContentStatus;
  topic: string | null;
  published: string;
  updated: string;
  checked: string | null;
  title: string;
  hasEs: boolean;
  author: { id: string; name: string } | null;
  updatedAt: string;
  /** перегляди за 30 днів (міграція 0125); null — бази ще не оновили */
  views?: number | null;
};

/** Повний текст для модалки редагування. */
export type ContentDoc = ContentItem & { en: Row; es: Row | null };

/** Автор у списку вибору (адмін ставить підпис під будь-яким текстом). */
export type AuthorOption = { id: string; slug: string; name: string; userId: string | null };

/** Сторінка автора, яку він править сам. */
export type AuthorSelf = { id: string; slug: string; name: string; role: string; roleEs: string; about: string[]; aboutEs: string[]; sameAs: string[]; photo: string };

const COLS = 'id, kind, slug, status, topic, published, updated, checked, en, es, created_by, updated_at, '
  + 'content_post_authors(kind, position, author_id, author:content_authors(id, name))';

function authorOf(r: Row) {
  const link = (r.content_post_authors ?? []).filter((x: Row) => x.kind === 'author' && x.author)
    .sort((a: Row, b: Row) => a.position - b.position)[0];
  return link ? { id: link.author.id as string, name: link.author.name as string } : null;
}

const toItem = (r: Row): ContentItem => ({
  id: r.id, kind: r.kind, slug: r.slug, status: r.status, topic: r.topic, published: r.published, updated: r.updated,
  checked: r.checked, title: r.en?.title ?? r.slug, hasEs: !!r.es, author: authorOf(r), updatedAt: r.updated_at,
});

const toDoc = (r: Row): ContentDoc => ({ ...toItem(r), en: r.en ?? {}, es: r.es ?? null });

/** Рядок content_authors цього акаунта; створює його, коли адмін видає роль. */
export async function ensureAuthorRow(db: SupabaseClient, user: Pick<Agent, 'id' | 'name'>): Promise<string> {
  const { data: have } = await db.from('content_authors').select('id').eq('user_id', user.id).maybeSingle();
  if (have) return have.id;
  const base = slugify(user.name) || 'author';
  for (let i = 0; i < 20; i++) {
    const slug = i ? `${base}-${i + 1}` : base;
    const { data, error } = await db.from('content_authors').insert({ slug, name: user.name.trim().slice(0, 80) || 'Author', user_id: user.id })
      .select('id').maybeSingle();
    if (data) return data.id;
    if (error && error.code !== '23505') throw error;
  }
  throw new Error('Could not create the author page');
}

export async function myAuthorId(db: SupabaseClient, userId: string): Promise<string | null> {
  const { data } = await db.from('content_authors').select('id').eq('user_id', userId).maybeSingle();
  return data?.id ?? null;
}

/** Адміну — усі тексти; автору — свої (опубліковані чужі RLS теж віддає, тому фільтруємо). */
export async function listContent(db: SupabaseClient, user: Agent): Promise<ContentItem[]> {
  if (user.isAdmin) {
    const { data, error } = await db.from('content_posts').select(COLS).order('updated_at', { ascending: false }).limit(2000);
    if (error) throw error;
    return ((data ?? []) as Row[]).map(toItem);
  }
  const mine = await myAuthorId(db, user.id);
  const [created, signed] = await Promise.all([
    db.from('content_posts').select(COLS).eq('created_by', user.id),
    mine
      ? db.from('content_post_authors').select('post_id').eq('author_id', mine).eq('kind', 'author')
      : Promise.resolve({ data: [] as Row[], error: null }),
  ]);
  if (created.error) throw created.error;
  const own = (created.data ?? []) as Row[];
  const ids = ((signed.data ?? []) as Row[]).map((x) => x.post_id as string).filter((id) => !own.some((r) => r.id === id));
  const extra = ids.length ? await db.from('content_posts').select(COLS).in('id', ids) : { data: [] as Row[] };
  return [...own, ...((extra.data ?? []) as Row[])].map(toItem)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

/** Перегляди за 30 днів: адмін — усі тексти, автор — свої (база сама обмежує). Без міграції 0125 — null. */
export async function viewCounts(db: SupabaseClient): Promise<Map<string, number> | null> {
  const { data, error } = await db.rpc('content_view_counts', { p_days: 30 });
  if (error) return null;
  return new Map(((data ?? []) as Row[]).map((r) => [r.post_id as string, Number(r.views) || 0]));
}

export async function getContent(db: SupabaseClient, id: string): Promise<ContentDoc | null> {
  const { data } = await db.from('content_posts').select(COLS).eq('id', id).maybeSingle();
  return data ? toDoc(data as Row) : null;
}

export async function authorOptions(db: SupabaseClient): Promise<AuthorOption[]> {
  const { data } = await db.from('content_authors').select('id, slug, name, user_id').order('name');
  return (data ?? []).map((a) => ({ id: a.id, slug: a.slug, name: a.name, userId: a.user_id }));
}

/* ---------- перевірка того, що прийшло з браузера ---------- */

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const strs = (v: unknown, max: number, n: number) =>
  Array.isArray(v) ? v.map((x) => str(x, max)).filter(Boolean).slice(0, n) : [];
const isDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);

/**
 * Текст однією мовою. Поля, яких редактор не показує (hero, icon, faqSchema…), лишаються з попередньої версії:
 * редактор міняє лише те, що вміє, і нічого не губить.
 */
function cleanLang(kind: ContentKind, raw: Row, prev: Row | null): Row | string {
  const out: Row = { ...(prev ?? {}) };
  for (const k of ['slug', 'published', 'updated', 'topic', 'checked', 'author']) delete out[k];
  out.title = str(raw.title, 200);
  if (!out.title) return 'Add a title.';
  const opt = (k: string, max: number) => { const v = str(raw[k], max); if (v) out[k] = v; else delete out[k]; };
  opt('seoTitle', 70);
  out.description = str(raw.description, 320);
  if (!Array.isArray(raw.sections)) return 'The text is empty.';
  out.sections = raw.sections.slice(0, 60).map((s: Row) => ({ h: str(s?.h, 200), body: Array.isArray(s?.body) ? s.body.slice(0, 200) : [] }))
    .filter((s: Row) => s.h);
  out.sources = Array.isArray(raw.sources)
    ? raw.sources.slice(0, 60).map((s: Row) => ({ name: str(s?.name, 120), title: str(s?.title, 300), url: str(s?.url, 600) }))
      .filter((s: Row) => s.name && /^https?:\/\//.test(s.url))
    : [];
  out.related = strs(raw.related, 120, 12);
  if (kind === 'post') {
    out.lead = str(raw.lead, 1200);
    out.takeaways = strs(raw.takeaways, 600, 12);
    out.guides = strs(raw.guides, 120, 12);
  } else {
    out.short = str(raw.short, 80) || out.title;
    out.answer = str(raw.answer, 1200);
    const facts = strs(raw.keyFacts, 600, 12);
    if (facts.length) out.keyFacts = facts; else delete out.keyFacts;
    out.faq = Array.isArray(raw.faq)
      ? raw.faq.slice(0, 40).map((f: Row) => ({ q: str(f?.q, 400), a: str(f?.a, 3000) })).filter((f: Row) => f.q && f.a)
      : [];
    opt('faqTitle', 200);
    opt('region', 80);
  }
  return out;
}

export type SaveInput = {
  kind: ContentKind;
  slug: string;
  status: ContentStatus;
  topic: string | null;
  published: string;
  checked: string | null;
  en: Row;
  es: Row | null;
  authorId?: string | null;
};

/** Перевірка й рядок для content_posts. prev — поточна версія (для правки), щоб не губити поля, яких редактор не показує. */
export function cleanSave(raw: Row, prev: ContentDoc | null): { row: Row; authorId?: string | null } | string {
  const kind: ContentKind = prev?.kind ?? (raw.kind === 'guide' ? 'guide' : 'post');
  const slug = str(raw.slug, 90);
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) return 'The address may only have small Latin letters, digits and dashes, like “buying-a-condo”.';
  const status = STATUSES.includes(raw.status) ? raw.status as ContentStatus : 'draft';
  const topic = kind === 'post' ? (TOPICS.some((t) => t.slug === raw.topic) ? raw.topic : null) : null;
  if (kind === 'post' && !topic && status === 'published') return 'Choose a topic before publishing.';
  const en = cleanLang(kind, raw.en ?? {}, prev?.en ?? null);
  if (typeof en === 'string') return en;
  if (status === 'published' && !en.description) return 'Add a short description before publishing: it shows in Google and on cards.';
  if (status === 'published' && !en.sections.length) return 'The text needs at least one section before publishing.';
  let es: Row | null = null;
  if (raw.es && str(raw.es.title, 200)) {
    const v = cleanLang(kind, raw.es, prev?.es ?? null);
    if (typeof v === 'string') return `Spanish: ${v}`;
    es = v;
  }
  const today = new Date().toISOString().slice(0, 10);
  const row: Row = {
    kind, slug, status, topic,
    published: isDate(raw.published) ? raw.published : prev?.published ?? today,
    checked: kind === 'guide' && isDate(raw.checked) ? raw.checked : null,
    en, es,
  };
  // дата правки — коли змінився сам текст
  if (!prev || JSON.stringify(prev.en) !== JSON.stringify(en) || JSON.stringify(prev.es) !== JSON.stringify(es)) row.updated = today;
  return { row, ...(raw.authorId !== undefined ? { authorId: typeof raw.authorId === 'string' && raw.authorId ? raw.authorId : null } : {}) };
}

/** Підпис під текстом: один автор (kind = 'author'). */
export async function setAuthor(db: SupabaseClient, postId: string, authorId: string | null) {
  await db.from('content_post_authors').delete().eq('post_id', postId).eq('kind', 'author');
  if (authorId) {
    const { error } = await db.from('content_post_authors').insert({ post_id: postId, author_id: authorId, kind: 'author', position: 0 });
    if (error) throw error;
  }
}

export async function getAuthorSelf(db: SupabaseClient, userId: string): Promise<AuthorSelf | null> {
  const { data: a } = await db.from('content_authors').select('id, slug, name, role, role_es, about, about_es, same_as, photo')
    .eq('user_id', userId).maybeSingle();
  return a ? { id: a.id, slug: a.slug, name: a.name, role: a.role ?? '', roleEs: a.role_es ?? '', about: a.about ?? [],
    aboutEs: a.about_es ?? [], sameAs: a.same_as ?? [], photo: a.photo ?? '' } : null;
}

export function cleanAuthorSelf(raw: Row): Row | string {
  const name = str(raw.name, 80);
  if (name.length < 2) return 'Add your name as it should appear under your articles.';
  const sameAs = strs(raw.sameAs, 300, 8);
  if (sameAs.some((u) => !/^https:\/\//.test(u))) return 'Profile links must start with https://';
  const aboutEs = strs(raw.aboutEs, 1200, 8);
  // фото — лише те, що завантажили через сайт (Storage) або вже лежить на hogarli.com
  const photo = str(raw.photo, 500);
  if (photo && !/^https:\/\/([a-z0-9-]+\.supabase\.co|(www\.)?hogarli\.com)\//.test(photo)) return 'Upload the photo here, links to other sites are not accepted.';
  return {
    name, role: str(raw.role, 120), role_es: str(raw.roleEs, 120) || null,
    about: strs(raw.about, 1200, 8), about_es: aboutEs.length ? aboutEs : null, same_as: sameAs,
    photo: photo || null,
  };
}
