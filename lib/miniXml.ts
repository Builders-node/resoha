/**
 * Маленький XML-парсер для сервера (у Node немає DOMParser): елементи, атрибути, текст, CDATA,
 * сутності. Коментарі, <?…?> і <!DOCTYPE> пропускаємо. Для фідів Kyero цього досить.
 * Вузол повторює потрібну частину DOM Element: localName, children, textContent, getAttribute.
 */

export interface XNode {
  localName: string;
  children: XNode[];
  readonly textContent: string;
  getAttribute(name: string): string | null;
}

const ENT: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
export const decodeEntities = (s: string) => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
  if (e[0] === '#') {
    const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
    return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : '';
  }
  return ENT[e.toLowerCase()] ?? m;
});

class El implements XNode {
  children: El[] = [];
  parts: (string | El)[] = [];
  constructor(public localName: string, private attrs: Record<string, string>) {}
  get textContent(): string {
    return this.parts.map((p) => (typeof p === 'string' ? p : p.textContent)).join('');
  }
  getAttribute(name: string) { return this.attrs[name] ?? null; }
}

const local = (name: string) => name.slice(name.indexOf(':') + 1);

/** Розбір документа. Кидає помилку на явно зламаному XML. */
export function parseXml(src: string): XNode {
  const root = new El('#document', {});
  const stack: El[] = [root];
  let i = 0;
  const n = src.length;
  while (i < n) {
    const lt = src.indexOf('<', i);
    const textEnd = lt < 0 ? n : lt;
    if (textEnd > i) {
      const text = src.slice(i, textEnd);
      if (stack.length > 1) stack[stack.length - 1].parts.push(decodeEntities(text));
    }
    if (lt < 0) break;
    if (src.startsWith('<!--', lt)) {
      const end = src.indexOf('-->', lt + 4);
      i = end < 0 ? n : end + 3;
    } else if (src.startsWith('<![CDATA[', lt)) {
      const end = src.indexOf(']]>', lt + 9);
      if (end < 0) throw new Error('Unclosed CDATA');
      stack[stack.length - 1].parts.push(src.slice(lt + 9, end));
      i = end + 3;
    } else if (src.startsWith('<?', lt)) {
      const end = src.indexOf('?>', lt + 2);
      i = end < 0 ? n : end + 2;
    } else if (src.startsWith('<!', lt)) {
      // DOCTYPE (можливо з [внутрішнім підмножиною])
      let depth = 0, j = lt + 2;
      for (; j < n; j++) {
        if (src[j] === '[') depth++;
        else if (src[j] === ']') depth--;
        else if (src[j] === '>' && depth <= 0) break;
      }
      i = j + 1;
    } else if (src[lt + 1] === '/') {
      const end = src.indexOf('>', lt);
      if (end < 0) throw new Error('Unclosed tag');
      const name = local(src.slice(lt + 2, end).trim());
      // закриваємо до відповідного тегу — недбалі фіди іноді не закривають вкладені
      let k = stack.length - 1;
      while (k > 0 && stack[k].localName !== name) k--;
      if (k > 0) stack.length = k;
      i = end + 1;
    } else {
      // відкриваючий тег з атрибутами; '>' всередині лапок не рахується
      let j = lt + 1, quote = '';
      for (; j < n; j++) {
        const ch = src[j];
        if (quote) { if (ch === quote) quote = ''; } else if (ch === '"' || ch === "'") quote = ch; else if (ch === '>') break;
      }
      if (j >= n) throw new Error('Unclosed tag');
      let inner = src.slice(lt + 1, j);
      const selfClose = inner.endsWith('/');
      if (selfClose) inner = inner.slice(0, -1);
      const m = /^\s*([^\s/>]+)/.exec(inner);
      if (!m) throw new Error('Bad tag');
      const attrs: Record<string, string> = {};
      const re = /([^\s=]+)\s*=\s*("([^"]*)"|'([^']*)')/g;
      let a: RegExpExecArray | null;
      const rest = inner.slice(m[0].length);
      while ((a = re.exec(rest))) attrs[local(a[1])] = decodeEntities(a[3] ?? a[4] ?? '');
      const el = new El(local(m[1]), attrs);
      const parent = stack[stack.length - 1];
      parent.children.push(el);
      parent.parts.push(el);
      if (!selfClose) stack.push(el);
      i = j + 1;
    }
  }
  if (!root.children.length) throw new Error('No XML elements');
  return root;
}

/** Усі нащадки з таким імʼям (як getElementsByTagName) */
export function findAll(node: XNode, name: string, out: XNode[] = []): XNode[] {
  for (const c of node.children) {
    if (c.localName === name) out.push(c);
    findAll(c, name, out);
  }
  return out;
}
