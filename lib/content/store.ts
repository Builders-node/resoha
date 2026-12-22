import { cache } from 'react';
import { unstable_cache } from 'next/cache';
import { supabaseAnon } from '../supabase/anon';
import { POSTS, type Post } from './blog';
import { GUIDES, type Author, type Guide } from './guides';
import { AUTHORS, type AuthorProfile } from './authors';
import { attachEs } from './localize';

/**
 * Блог, гайди й автори — з бази (міграція 0120: content_posts, content_authors, content_post_authors).
 * Сторінки отримують ті самі Post / Guide / AuthorProfile, що й раніше, а іспанський текст лежить поруч
 * (attachEs), тож localizeContent віддає його без словника.
 *
 * Код у lib/content/{blog,guides,authors}.ts лишається запасом: без налаштованої бази (локально, у збірці
 * без ключів), коли запит падає або в базі ще нічого немає — сайт показує те, що в коді, як до переносу.
 *
 * Кеш — година і тег CONTENT_TAG: редактор після збереження викликає revalidateTag(CONTENT_TAG).
 */
export const CONTENT_TAG = 'content';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>;

type Raw = { posts: Row[]; authors: Row[] } | null;

const POST_COLS = 'kind, slug, topic, published, updated, checked, sort, en, es, '
  + 'content_post_authors(kind, position, role, role_es, bio, bio_es, author:content_authors(slug, name, role, role_es))';
const AUTHOR_COLS = 'slug, name, role, role_es, about, about_es, photo, same_as, user_id';

const fetchRaw = unstable_cache(async (): Promise<Raw> => {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) return null;
  try {
    const db = supabaseAnon();
    const [posts, authors] = await Promise.all([
      db.from('content_posts').select(POST_COLS).eq('status', 'published').order('sort').order('slug'),
      db.from('content_authors').select(AUTHOR_COLS).order('name'),
    ]);
    if (posts.error || authors.error) {
      console.error('content: database read failed, using the copy in code', posts.error ?? authors.error);
      return null;
    }
    // ще не перенесли — показуємо код
    if (!posts.data?.length) return null;
    return withAccounts(db, { posts: posts.data, authors: authors.data ?? [] });
  } catch (e) {
    console.error('content: database read failed, using the copy in code', e);
    return null;
  }
}, ['content-v1'], { tags: [CONTENT_TAG], revalidate: 3600 });

/** Google віддає аватар 96px (`=s96-c`) — просимо 400, щоб на сторінці автора фото не було розмитим. */
const bigAvatar = (url: string) => url.replace(/=s\d+-c$/, '=s400-c');

/** Автор, привʼязаний до акаунта, — це та сама людина: імʼя й фото беремо з акаунта (рішення Edward 22.12.2026). */
async function withAccounts(db: ReturnType<typeof supabaseAnon>, raw: NonNullable<Raw>): Promise<NonNullable<Raw>> {
  const ids = raw.authors.map((a) => a.user_id).filter(Boolean);
  if (!ids.length) return raw;
  const { data, error } = await db.from('profiles').select('id, name, avatar').in('id', ids);
  if (error || !data?.length) return raw;
  const byId = new Map(data.map((p) => [p.id as string, p]));
  const bySlug = new Map<string, { name: string; photo?: string }>();
  const authors = raw.authors.map((a) => {
    const p = a.user_id ? byId.get(a.user_id) : undefined;
    if (!p) return a;
    const name = (p.name as string | null)?.trim() || a.name;
    const photo = p.avatar ? bigAvatar(p.avatar as string) : a.photo;
    bySlug.set(a.slug, { name, photo });
    return { ...a, name, photo };
  });
  if (!bySlug.size) return raw;
  const posts = raw.posts.map((r) => ({
    ...r,
    content_post_authors: (r.content_post_authors ?? []).map((x: Row) => {
      const o = x.author && bySlug.get(x.author.slug);
      return o ? { ...x, author: { ...x.author, name: o.name } } : x;
    }),
  }));
  return { posts, authors };
}

type Content = { posts: Post[]; guides: Guide[]; authors: AuthorProfile[]; fromDb: boolean };

/** Автор тексту: перший рядок з kind = 'author'. Роль і підпис — з тексту, а як немає — з профілю. */
function authorOf(row: Row): { en: Author; es: Author } | undefined {
  const link = (row.content_post_authors ?? [])
    .filter((x: Row) => x.kind === 'author' && x.author)
    .sort((a: Row, b: Row) => a.position - b.position)[0];
  if (!link) return undefined;
  const a = link.author;
  const en: Author = { name: a.name, slug: a.slug, role: link.role ?? a.role, bio: link.bio ?? '' };
  const es: Author = { ...en, role: link.role_es ?? a.role_es ?? en.role, bio: link.bio_es ?? en.bio };
  return { en, es };
}

function toPost(row: Row): Post {
  const who = authorOf(row);
  const fixed = { slug: row.slug, topic: row.topic, published: row.published, updated: row.updated };
  const en = { ...row.en, ...fixed, ...(who ? { author: who.en } : {}) } as Post;
  return row.es ? attachEs(en, { ...en, ...row.es, ...fixed, ...(who ? { author: who.es } : {}) }) : en;
}

function toGuide(row: Row): Guide {
  const who = authorOf(row);
  const fixed = { slug: row.slug, published: row.published, updated: row.updated, ...(row.checked ? { checked: row.checked } : {}) };
  const en = { ...row.en, ...fixed, ...(who ? { author: who.en } : {}) } as Guide;
  return row.es ? attachEs(en, { ...en, ...row.es, ...fixed, ...(who ? { author: who.es } : {}) }) : en;
}

function toAuthor(row: Row): AuthorProfile {
  const en: AuthorProfile = { slug: row.slug, name: row.name, role: row.role, about: row.about ?? [], sameAs: row.same_as ?? [],
    ...(row.photo ? { photo: row.photo } : {}), ...(row.user_id ? { userId: row.user_id } : {}) };
  return attachEs(en, { ...en, role: row.role_es ?? en.role, about: row.about_es?.length ? row.about_es : en.about });
}

/** Рядки бази → ті самі обʼєкти, що в коді (окремо від запиту — щоб перевірити перенос без Next). */
export const contentFromRows = (raw: NonNullable<Raw>): Content => ({
  posts: raw.posts.filter((r) => r.kind === 'post').map(toPost),
  guides: raw.posts.filter((r) => r.kind === 'guide').map(toGuide),
  authors: raw.authors.map(toAuthor),
  fromDb: true,
});

/** Усе разом, один раз на запит (React cache): attachEs тримає переклад на тих самих обʼєктах. */
const load = cache(async (): Promise<Content> => {
  const raw = await fetchRaw();
  return raw ? contentFromRows(raw) : { posts: POSTS, guides: GUIDES, authors: AUTHORS, fromDb: false };
});

/** Статті в порядку бази (як у коді). */
export const getPosts = async () => (await load()).posts;

/** Свіжі першими; однакова дата — у порядку бази. */
export const getPostsSorted = async () => {
  const posts = await getPosts();
  return [...posts].sort((a, b) => b.published.localeCompare(a.published) || posts.indexOf(a) - posts.indexOf(b));
};

export const getPost = async (slug: string) => (await getPosts()).find((p) => p.slug === slug);

export const getGuides = async () => (await load()).guides;
export const getGuide = async (slug: string) => (await getGuides()).find((g) => g.slug === slug);

export const getAuthors = async () => (await load()).authors;
export const getAuthor = async (slug: string) => (await getAuthors()).find((a) => a.slug === slug);

/** Автор, привʼязаний до акаунта (міграція 0124) — для «Also writes for Hogarli» на сторінці ріелтора й у профілі. */
export const getAuthorByUser = async (userId: string) => (await getAuthors()).find((a) => a.userId === userId);

/** Статті блогу автора, свіжі першими. */
export const getPostsByAuthor = async (slug: string) =>
  (await getPostsSorted()).filter((p) => p.author?.slug === slug);

/** Гайди автора, свіжі першими. */
export const getGuidesByAuthor = async (slug: string) =>
  (await getGuides()).filter((g) => g.author?.slug === slug).sort((a, b) => b.updated.localeCompare(a.updated));
