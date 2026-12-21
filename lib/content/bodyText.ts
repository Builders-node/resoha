import type { Block, Figure, Quote } from './guides';
import type { Source } from './sources';

/**
 * Текст статті в редакторі (/write, Admin → Blog) — простим текстом, схожим на Markdown, а в базі — ті самі блоки,
 * що й у коді (lib/content/guides.ts → Block). Перетворення в обидва боки без втрат: усе, що є в статтях зараз
 * (абзаци, списки, примітки, таблиці, фото, цитати), повертається тим самим блоком.
 *
 *   ## Заголовок розділу
 *   Абзац. **Жирний** і [посилання](/шлях) — як і раніше (components/Rich).
 *   - пункт списку            1. пункт нумерованого списку
 *   > Примітка
 *   | Колонка | Колонка |     (перший рядок — шапка, далі |---|, далі рядки)
 *   ![Опис фото](/photos/… 1600x1067) Підпис з автором і ліцензією
 *   !quote Цитата | Імʼя | Посада | Видання, дата | https://…
 *
 * Блоки розділяє порожній рядок.
 */

export type Section = { h: string; body: Block[] };

const esc = (s: string) => s.replace(/\|/g, '\\|');
const splitCells = (line: string) =>
  line.trim().replace(/^\|/, '').replace(/\|$/, '')
    .split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, '|'));

function blockToText(b: Block): string {
  if (typeof b === 'string') return b;
  if ('list' in b) return b.list.map((x, i) => (b.ordered ? `${i + 1}. ` : '- ') + x).join('\n');
  if ('note' in b) return `> ${b.note}`;
  if ('table' in b) {
    const row = (r: string[]) => `| ${r.map(esc).join(' | ')} |`;
    return [row(b.table.head), `|${b.table.head.map(() => ' --- ').join('|')}|`, ...b.table.rows.map(row)].join('\n');
  }
  if ('image' in b) {
    const f = b.image;
    return `![${f.alt}](${f.src} ${f.width}x${f.height}) ${f.caption}`.trimEnd();
  }
  const q = b.quote;
  return `!quote ${[q.text, q.by, q.role, q.via, q.url].map(esc).join(' | ')}`;
}

export function sectionsToText(sections: Section[]): string {
  return sections.map((s) => [`## ${s.h}`, ...s.body.map(blockToText)].join('\n\n')).join('\n\n');
}

const IMG = /^!\[([^\]]*)\]\((\S+)\s+(\d+)x(\d+)\)\s*(.*)$/;

function textToBlock(chunk: string): Block | string {
  const lines = chunk.split('\n');
  const first = lines[0];
  if (lines.every((l) => /^- /.test(l))) return { list: lines.map((l) => l.slice(2)) };
  if (lines.every((l) => /^\d+\. /.test(l))) return { list: lines.map((l) => l.replace(/^\d+\. /, '')), ordered: true };
  if (first.startsWith('> ') && lines.length === 1) return { note: first.slice(2) };
  if (lines.length >= 2 && lines.every((l) => /^\|.*\|$/.test(l.trim())) && /^\|(\s*:?-{3,}:?\s*\|)+$/.test(lines[1].trim())) {
    return { table: { head: splitCells(first), rows: lines.slice(2).map(splitCells) } };
  }
  const img = lines.length === 1 && first.match(IMG);
  if (img) {
    const image: Figure = { src: img[2], alt: img[1], width: Number(img[3]), height: Number(img[4]), caption: img[5] };
    return { image };
  }
  if (lines.length === 1 && first.startsWith('!quote ')) {
    const [text = '', by = '', role = '', via = '', url = ''] = splitCells(first.slice(7));
    const quote: Quote = { text, by, role, via, url };
    return { quote };
  }
  // звичайний абзац; рядки всередині — один абзац
  return chunk;
}

/** Текст редактора → розділи. Помилка — рядок для людини (текст до першого «## » тощо). */
export function textToSections(text: string): Section[] | string {
  const chunks = text.replace(/\r\n?/g, '\n').split(/\n[ \t]*\n+/).map((c) => c.replace(/^\n+|\s+$/g, '')).filter(Boolean);
  const out: Section[] = [];
  for (const chunk of chunks) {
    const head = chunk.match(/^## (.+)$/m);
    if (chunk.startsWith('## ')) {
      const [h, ...rest] = chunk.split('\n');
      out.push({ h: h.slice(3).trim(), body: [] });
      if (rest.length) out[out.length - 1].body.push(textToBlock(rest.join('\n')) as Block);
      continue;
    }
    if (!out.length) return head ? 'Leave an empty line before each “## ” heading.' : 'Start the text with a section heading: “## Your heading”.';
    out[out.length - 1].body.push(textToBlock(chunk) as Block);
  }
  return out;
}

/* ---------- прості списки ---------- */

export const linesToText = (xs: string[] | undefined) => (xs ?? []).join('\n');
export const textToLines = (s: string) => s.split('\n').map((x) => x.trim()).filter(Boolean);

/** Джерела: «Назва | Заголовок | https://…» по одному в рядку. */
export const sourcesToText = (xs: Source[] | undefined) => (xs ?? []).map((s) => `${s.name} | ${s.title} | ${s.url}`).join('\n');
export function textToSources(s: string): Source[] | string {
  const out: Source[] = [];
  for (const line of textToLines(s)) {
    const [name = '', title = '', url = ''] = line.split('|').map((x) => x.trim());
    if (!name || !/^https?:\/\//.test(url)) return `Sources: write each as “Name | Title | https://…” — check “${line.slice(0, 40)}”.`;
    out.push({ name, title, url });
  }
  return out;
}

/** Питання: «Q: …» і з нового рядка «A: …», між питаннями — порожній рядок. */
export const faqToText = (xs: { q: string; a: string }[] | undefined) => (xs ?? []).map((f) => `Q: ${f.q}\nA: ${f.a}`).join('\n\n');
export function textToFaq(s: string): { q: string; a: string }[] | string {
  const out: { q: string; a: string }[] = [];
  for (const chunk of s.replace(/\r\n?/g, '\n').split(/\n[ \t]*\n+/).map((c) => c.trim()).filter(Boolean)) {
    const m = chunk.match(/^Q:\s*([\s\S]+?)\nA:\s*([\s\S]+)$/);
    if (!m) return `FAQ: write each question as “Q: …” and the answer on the next line as “A: …” — check “${chunk.slice(0, 40)}”.`;
    out.push({ q: m[1].trim(), a: m[2].trim() });
  }
  return out;
}

/** Slug зі заголовка: латиниця, цифри, дефіси. */
export const slugify = (s: string) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 90).replace(/-+$/, '');
