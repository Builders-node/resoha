import type { T } from '../i18n';

/** Поля, які не перекладаємо: адреси, ідентифікатори, дати, назви районів для запитів і джерела. */
const KEEP = new Set(['slug', 'id', 'icon', 'published', 'updated', 'related', 'neighborhoods', 'url', 'path', 'href',
  'sources', 'priceSource', 'source', 'topic', 'guides', 'src', 'checked']);

/**
 * Іспанська версія контенту з бази (lib/content/store.ts): стаття, гайд чи автор приходять
 * з готовим перекладом, і localizeContent віддає його замість словника.
 */
const ES_VERSION = new WeakMap<object, object>();
export const attachEs = <V extends object>(en: V, es: V): V => { ES_VERSION.set(en, es); return en; };

/**
 * Проганяє весь текст контенту (гайд, район, розділ довідки) через t(): переклад лежить
 * у lib/i18n/es/content.ts, ключ — англійський рядок. Чого немає в словнику, лишається англійським.
 * JSON-LD сторінки будують з англійського оригіналу — локалізуємо лише те, що бачить людина.
 */
export function localizeContent<V>(v: V, t: T): V {
  if (t.lang === 'es' && v && typeof v === 'object' && ES_VERSION.has(v)) return ES_VERSION.get(v) as V;
  if (typeof v === 'string') return t(v) as V;
  if (Array.isArray(v)) return v.map((x) => localizeContent(x, t)) as V;
  if (v && typeof v === 'object') {
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, KEEP.has(k) ? x : localizeContent(x, t)])) as V;
  }
  return v;
}
