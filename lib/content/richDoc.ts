import type { Block, Figure, Quote } from './guides';
import type { Section } from './bodyText';

/**
 * Текст статті у візуальному редакторі (components/write) — документ ProseMirror/Tiptap, а в базі — ті самі
 * розділи й блоки, що й раніше (lib/content/guides.ts → Block). Перетворення в обидва боки без втрат:
 *
 *   H2                      → новий розділ { h }
 *   абзац                   → рядок з **жирним** і [посиланням](/шлях) (components/Rich)
 *   маркований / нумерований список → { list, ordered }
 *   цитата-врізка (blockquote) → { note }
 *   таблиця (перший рядок — шапка) → { table }
 *   figure (фото з підписом) → { image }
 *   expertQuote             → { quote }
 *
 * Курсиву, H3 і коду на сайті немає, тому редактор їх і не пропонує — нічого не губиться.
 */

export type RNode = {
  type: string;
  attrs?: Record<string, unknown>;
  content?: RNode[];
  text?: string;
  marks?: { type: string; attrs?: Record<string, unknown> }[];
};

/* ---------- рядок з розміткою ↔ текстові вузли ---------- */

const TOKEN = /\[([^\]]+)\]\(([^)\s]+)\)|\*\*([^*]+)\*\*/g;

/** `**жирний**` і `[посилання](/шлях)` (і жирне посилання) → текстові вузли з позначками. */
export function inlineToNodes(text: string, bold = false): RNode[] {
  const out: RNode[] = [];
  const push = (t: string, href?: string) => {
    if (!t) return;
    const marks = [...(bold ? [{ type: 'bold' }] : []), ...(href ? [{ type: 'link', attrs: { href } }] : [])];
    out.push(marks.length ? { type: 'text', text: t, marks } : { type: 'text', text: t });
  };
  let last = 0;
  for (const m of text.matchAll(TOKEN)) {
    push(text.slice(last, m.index));
    if (m[1]) push(m[1], m[2]);
    else out.push(...inlineToNodes(m[3], true));
    last = m.index + m[0].length;
  }
  push(text.slice(last));
  return out;
}

type Seg = { text: string; bold: boolean; href: string };

/** Текстові вузли → рядок з розміткою. Жирне всередині посилання сайт не показує — лишаємо посилання. */
export function nodesToInline(nodes: RNode[] | undefined): string {
  const segs: Seg[] = [];
  for (const n of nodes ?? []) {
    if (n.type === 'hardBreak') { segs.push({ text: ' ', bold: false, href: '' }); continue; }
    if (n.type !== 'text' || !n.text) continue;
    const bold = !!n.marks?.some((m) => m.type === 'bold');
    const href = String(n.marks?.find((m) => m.type === 'link')?.attrs?.href ?? '');
    const prev = segs[segs.length - 1];
    if (prev && prev.bold === bold && prev.href === href) prev.text += n.text;
    else segs.push({ text: n.text, bold, href });
  }
  // посилання, розбите жирним на частини, — одне посилання; жирне, лише якщо жирне все
  const merged: Seg[] = [];
  for (const s of segs) {
    const prev = merged[merged.length - 1];
    if (prev && s.href && prev.href === s.href) { prev.text += s.text; prev.bold = prev.bold && s.bold; } else merged.push({ ...s });
  }
  // жирні шматки поспіль — один **…**; пробіли з країв виносимо назовні, інакше «** текст**» сайт не розпізнає
  let out = '';
  for (let i = 0; i < merged.length;) {
    if (!merged[i].bold) { out += merged[i].href ? `[${merged[i].text}](${merged[i].href})` : merged[i].text; i++; continue; }
    let run = '';
    while (i < merged.length && merged[i].bold) {
      const m = merged[i];
      run += m.href ? `[${m.text}](${m.href})` : m.text;
      i++;
    }
    const lead = run.match(/^\s*/)![0];
    const trail = run.match(/\s*$/)![0];
    const core = run.trim();
    out += core ? `${lead}**${core}**${trail}` : run;
  }
  return out;
}

const plainText = (n: RNode): string => (n.text ?? '') + (n.content ?? []).map(plainText).join('');
const para = (text: string): RNode => {
  const c = inlineToNodes(text);
  return c.length ? { type: 'paragraph', content: c } : { type: 'paragraph' };
};

/* ---------- розділи → документ ---------- */

function blockToNodes(b: Block): RNode[] {
  if (typeof b === 'string') return [para(b)];
  if ('list' in b) {
    return [{
      type: b.ordered ? 'orderedList' : 'bulletList',
      content: b.list.map((x) => ({ type: 'listItem', content: [para(x)] })),
    }];
  }
  if ('note' in b) return [{ type: 'blockquote', content: [para(b.note)] }];
  if ('table' in b) {
    const row = (cells: string[], type: string): RNode => ({ type: 'tableRow', content: cells.map((c) => ({ type, content: [para(c)] })) });
    return [{ type: 'table', content: [row(b.table.head, 'tableHeader'), ...b.table.rows.map((r) => row(r, 'tableCell'))] }];
  }
  if ('image' in b) return [{ type: 'figure', attrs: { ...b.image } }];
  return [{ type: 'expertQuote', attrs: { ...b.quote } }];
}

export function sectionsToDoc(sections: Section[] | undefined): RNode {
  const content: RNode[] = [];
  for (const s of sections ?? []) {
    content.push({ type: 'heading', attrs: { level: 2 }, content: s.h ? [{ type: 'text', text: s.h }] : undefined });
    for (const b of s.body) content.push(...blockToNodes(b));
  }
  // новий текст починається з заголовка першого розділу
  if (!content.length) content.push({ type: 'heading', attrs: { level: 2 } }, { type: 'paragraph' });
  return { type: 'doc', content };
}

/* ---------- документ → розділи ---------- */

/** Пункти списку; вкладені списки сайт не показує — їхні пункти стають звичайними. */
function listItems(list: RNode): string[] {
  const out: string[] = [];
  for (const li of list.content ?? []) {
    const own = (li.content ?? []).filter((n) => n.type === 'paragraph').map((p) => nodesToInline(p.content)).join(' ').trim();
    if (own) out.push(own);
    for (const sub of (li.content ?? []).filter((n) => n.type === 'bulletList' || n.type === 'orderedList')) out.push(...listItems(sub));
  }
  return out;
}

const cellText = (cell: RNode) => (cell.content ?? []).map((p) => (p.type === 'paragraph' ? nodesToInline(p.content) : plainText(p))).join(' ').trim();

function nodeToBlock(n: RNode): Block | null {
  switch (n.type) {
    case 'paragraph': {
      const t = nodesToInline(n.content).trim();
      return t || null;
    }
    case 'bulletList':
    case 'orderedList': {
      const list = listItems(n);
      if (!list.length) return null;
      return n.type === 'orderedList' ? { list, ordered: true } : { list };
    }
    case 'blockquote': {
      const note = (n.content ?? []).map((p) => (p.type === 'paragraph' ? nodesToInline(p.content) : plainText(p))).join(' ').trim();
      return note ? { note } : null;
    }
    case 'table': {
      const rows = (n.content ?? []).map((r) => (r.content ?? []).map(cellText));
      if (!rows.length || rows.every((r) => r.every((c) => !c))) return null;
      const [head, ...rest] = rows;
      return { table: { head, rows: rest } };
    }
    case 'figure': {
      const a = (n.attrs ?? {}) as Record<string, unknown>;
      const src = String(a.src ?? '');
      if (!src || src.startsWith('blob:')) return null;
      const image: Figure = {
        src, alt: String(a.alt ?? '').trim(), width: Number(a.width) || 1600, height: Number(a.height) || 1067,
        caption: String(a.caption ?? '').trim(),
      };
      return { image };
    }
    case 'expertQuote': {
      const a = (n.attrs ?? {}) as Record<string, unknown>;
      const quote: Quote = {
        text: String(a.text ?? '').trim(), by: String(a.by ?? '').trim(), role: String(a.role ?? '').trim(),
        via: String(a.via ?? '').trim(), url: String(a.url ?? '').trim(),
      };
      return quote.text ? { quote } : null;
    }
    default: {
      const t = plainText(n).trim();
      return t || null;
    }
  }
}

/** Документ → розділи. Помилка — рядок для людини (текст до першого заголовка, розділ без назви). */
export function docToSections(doc: RNode | null | undefined): Section[] | string {
  const out: Section[] = [];
  for (const n of doc?.content ?? []) {
    if (n.type === 'heading') {
      out.push({ h: plainText(n).trim(), body: [] });
      continue;
    }
    const b = nodeToBlock(n);
    if (b == null) continue;
    if (!out.length) return 'Start the text with a section heading: select the first line and press “H”.';
    out[out.length - 1].body.push(b);
  }
  const untitled = out.findIndex((s) => !s.h && s.body.length);
  if (untitled >= 0) return `Section ${untitled + 1} has no heading. Type one, or delete the empty heading line.`;
  return out.filter((s) => s.h);
}

/** Слова в документі — для «N min read». */
export const docWords = (doc: RNode | null | undefined): number => {
  const words = (n: RNode): number => (n.text ? n.text.split(/\s+/).filter(Boolean).length : 0)
    + (n.content ?? []).reduce((a, c) => a + words(c), 0)
    + (n.type === 'expertQuote' ? String(n.attrs?.text ?? '').split(/\s+/).filter(Boolean).length : 0);
  return doc ? words(doc) : 0;
};
