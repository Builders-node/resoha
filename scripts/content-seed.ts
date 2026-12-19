/**
 * Переносить блог, гайди й авторів з коду (lib/content/*.ts) і словників перекладу в базу:
 * пише міграцію supabase/migrations/*_0121_content_seed.sql (міграція 0120 — таблиці).
 *
 *   npx tsx scripts/content-seed.ts
 *
 * Іспанський текст — те саме, що сторінка показувала до переносу: localizeContent(…, makeT('es')).
 * Міграція не перезаписує вже наявне (on conflict do nothing): правки з адмінки не губляться.
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { POSTS } from '../lib/content/blog';
import { GUIDES } from '../lib/content/guides';
import { AUTHORS } from '../lib/content/authors';
import { localizeContent } from '../lib/content/localize';
import { makeT } from '../lib/i18n';

const es = makeT('es');
const OUT = join(__dirname, '..', 'supabase', 'migrations', '20261219030100_0121_content_seed.sql');

const omit = <V extends object>(v: V, keys: string[]) =>
  Object.fromEntries(Object.entries(v).filter(([k]) => !keys.includes(k)));

/** Текст у SQL: доларові лапки з міткою, якої точно немає в тексті. */
const lit = (s: string) => {
  let tag = 'c';
  while (s.includes(`$${tag}$`)) tag += 'c';
  return `$${tag}$${s}$${tag}$`;
};
const json = (v: unknown) => `${lit(JSON.stringify(v))}::jsonb`;
const text = (s: string | null | undefined) => (s == null ? 'null' : lit(s));
const arr = (a: string[] | null | undefined) => (a == null ? 'null' : `array[${a.map(lit).join(', ')}]::text[]`);
const date = (d: string | undefined) => (d ? `'${d}'::date` : 'null');

const out: string[] = [
  '-- Перенос блогу, гайдів і авторів з коду в базу (0121). Згенеровано scripts/content-seed.ts — руками не правити.',
  '-- Те, що вже є в базі, не перезаписується: правки з адмінки лишаються.',
  '',
];

for (const a of AUTHORS) {
  const roleEs = es(a.role);
  const aboutEs = a.about.map((p) => es(p));
  out.push(`insert into public.content_authors (slug, name, role, role_es, about, about_es, same_as) values (`
    + `${text(a.slug)}, ${text(a.name)}, ${text(a.role)}, ${text(roleEs === a.role ? null : roleEs)}, ${arr(a.about)}, `
    + `${arr(aboutEs.join('\n') === a.about.join('\n') ? null : aboutEs)}, ${arr(a.sameAs)}) on conflict (slug) do nothing;`);
}
out.push('');

const POST_KEEP = ['slug', 'topic', 'published', 'updated'];
POSTS.forEach((p, i) => {
  out.push(`insert into public.content_posts (kind, slug, status, topic, published, updated, sort, en, es) values (`
    + `'post', ${text(p.slug)}, 'published', ${text(p.topic)}, ${date(p.published)}, ${date(p.updated)}, ${i}, `
    + `${json(omit(p, POST_KEEP))}, ${json(omit(localizeContent(p, es), POST_KEEP))}) on conflict (kind, slug) do nothing;`);
});
out.push('');

const GUIDE_KEEP = ['slug', 'published', 'updated', 'checked', 'author'];
GUIDES.forEach((g, i) => {
  out.push(`insert into public.content_posts (kind, slug, status, published, updated, checked, sort, en, es) values (`
    + `'guide', ${text(g.slug)}, 'published', ${date(g.published)}, ${date(g.updated)}, ${date(g.checked)}, ${i}, `
    + `${json(omit(g, GUIDE_KEEP))}, ${json(omit(localizeContent(g, es), GUIDE_KEEP))}) on conflict (kind, slug) do nothing;`);
});
out.push('');

for (const g of GUIDES) {
  const au = g.author;
  if (!au) continue;
  const profile = AUTHORS.find((a) => a.slug === au.slug);
  if (!profile || profile.name !== au.name) throw new Error(`Guide ${g.slug}: author ${au.name} has no profile in lib/content/authors.ts`);
  // роль у тексті зберігаємо, лише якщо вона інша, ніж у профілі
  const role = au.role === profile.role ? null : au.role;
  out.push('insert into public.content_post_authors (post_id, author_id, kind, role, role_es, bio, bio_es) '
    + `select p.id, a.id, 'author', ${text(role)}, ${text(role && es(role))}, ${text(au.bio)}, ${text(es(au.bio))} `
    + `from public.content_posts p, public.content_authors a where p.kind = 'guide' and p.slug = ${text(g.slug)} and a.slug = ${text(au.slug)} `
    + 'on conflict do nothing;');
}

writeFileSync(OUT, `${out.join('\n')}\n`);
console.log(`${OUT}: ${AUTHORS.length} authors, ${POSTS.length} posts, ${GUIDES.length} guides`);
