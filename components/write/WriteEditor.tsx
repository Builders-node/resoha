'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Icon from '../Icon';
import Select from '../Select';
import GooglePreview from '../GooglePreview';
import { ask } from '../Confirm';
import { toast } from '../Toaster';
import RichBody from './RichBody';
import { TOPICS } from '@/lib/content/topics';
import { slugify } from '@/lib/content/bodyText';
import { docToSections, docWords, sectionsToDoc, type RNode } from '@/lib/content/richDoc';
import type { Source } from '@/lib/content/sources';
import type { AuthorOption, ContentDoc, ContentKind, ContentStatus } from '@/lib/content/editor';
import type { Lang } from '@/lib/i18n';

/**
 * Редактор статті й гайду на весь екран — як у Medium і Substack (замість форми з полями й розміткою «## »).
 * Посередині — сама сторінка: заголовок, лід, головне коротко, текст з меню форматування, питання, джерела.
 * Зверху — назад, стан збереження, мова, «Settings» і «Publish». Адреса, рубрика, дата, автор і Google — у бічній панелі;
 * «Publish» відкриває ту ж панель з переліком того, чого бракує. Чернетки зберігаються самі за 2 секунди після правки;
 * опубліковане — лише кнопкою «Update», щоб недописане не потрапило на сайт.
 */

type Text = {
  title: string; seoTitle: string; description: string; intro: string; points: string[];
  faqTitle: string; faq: { q: string; a: string }[]; sources: Source[]; related: string; guides: string; body: RNode;
};
type Meta = {
  id: string | null; kind: ContentKind; slug: string; slugTouched: boolean; status: ContentStatus;
  topic: string; published: string; checked: string; authorId: string;
};
export type WriteInput = { doc: ContentDoc | null; kind: ContentKind; authorId: string };

const KIND_LABEL: Record<ContentKind, string> = { post: 'Article', guide: 'Guide' };
const STATUS_LABEL: Record<ContentStatus, string> = { draft: 'Draft', review: 'In review', published: 'Published', archived: 'Archived' };
const today = () => new Date().toISOString().slice(0, 10);
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/* eslint-disable @typescript-eslint/no-explicit-any */
const fromRaw = (kind: ContentKind, v: any): Text => ({
  title: v?.title ?? '', seoTitle: v?.seoTitle ?? '', description: v?.description ?? '',
  intro: (kind === 'post' ? v?.lead : v?.answer) ?? '',
  points: [...((kind === 'post' ? v?.takeaways : v?.keyFacts) ?? [])],
  faqTitle: v?.faqTitle ?? '', faq: (v?.faq ?? []).map((f: any) => ({ q: f.q ?? '', a: f.a ?? '' })),
  sources: (v?.sources ?? []).map((s: any) => ({ name: s.name ?? '', title: s.title ?? '', url: s.url ?? '' })),
  related: (v?.related ?? []).join(', '), guides: (v?.guides ?? []).join(', '),
  body: sectionsToDoc(v?.sections),
});

const slugs = (s: string) => s.split(/[\s,]+/).map((x) => x.trim()).filter(Boolean);

/** Текст → обʼєкт для API; рядок — помилка для людини. */
function toRaw(kind: ContentKind, t: Text): any | string {
  const sections = docToSections(t.body);
  if (typeof sections === 'string') return sections;
  const sources = t.sources.filter((s) => s.name.trim() || s.url.trim());
  const bad = sources.find((s) => !s.name.trim() || !/^https?:\/\//.test(s.url.trim()));
  if (bad) return `Sources: each source needs a name and a link that starts with https:// — check “${(bad.name || bad.url).slice(0, 40)}”.`;
  const base = {
    title: t.title.trim(), seoTitle: t.seoTitle.trim(), description: t.description.trim(), sections,
    sources: sources.map((s) => ({ name: s.name.trim(), title: s.title.trim(), url: s.url.trim() })), related: slugs(t.related),
  };
  const points = t.points.map((p) => p.trim()).filter(Boolean);
  return kind === 'post'
    ? { ...base, lead: t.intro.trim(), takeaways: points, guides: slugs(t.guides) }
    : { ...base, answer: t.intro.trim(), keyFacts: points, faqTitle: t.faqTitle.trim(),
      faq: t.faq.map((f) => ({ q: f.q.trim(), a: f.a.trim() })).filter((f) => f.q && f.a) };
}

/** <title> як на сайті: рік додається, якщо влазить (lib/seoMeta.ts → titleWithYear). */
const withYear = (title: string, iso: string) => {
  const year = iso.slice(0, 4);
  return /\b20\d\d\b/.test(title) || title.length + year.length + 3 > 55 ? title : `${title} (${year})`;
};

/** Поле, що росте разом з текстом. */
function Grow({ value, onChange, className, placeholder, onEnter, inputRef, max, onKey, label }: {
  value: string; onChange: (v: string) => void; className: string; placeholder: string;
  onEnter?: () => void; inputRef?: (el: HTMLTextAreaElement | null) => void; max?: number;
  onKey?: (e: React.KeyboardEvent<HTMLTextAreaElement>) => void; label?: string;
}) {
  const own = useRef<HTMLTextAreaElement | null>(null);
  useEffect(() => {
    const fit = () => { const el = own.current; if (!el) return; el.style.height = 'auto'; el.style.height = `${el.scrollHeight}px`; };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [value]);
  return (
    <textarea rows={1} className={className} value={value} placeholder={placeholder} maxLength={max} aria-label={label ?? placeholder}
      ref={(el) => { own.current = el; inputRef?.(el); }}
      onKeyDown={(e) => { onKey?.(e); if (!e.defaultPrevented && e.key === 'Enter' && onEnter) { e.preventDefault(); onEnter(); } }}
      onChange={(e) => onChange(onEnter ? e.target.value.replace(/\n/g, ' ') : e.target.value)} />
  );
}

/** «Головне коротко»: пункт на рядок, Enter — новий пункт, Backspace у порожньому — прибрати. */
function Points({ items, onChange, placeholder }: { items: string[]; onChange: (v: string[]) => void; placeholder: string }) {
  const refs = useRef<(HTMLTextAreaElement | null)[]>([]);
  const pending = useRef<number | null>(null);
  const setFocus = (i: number) => { pending.current = i; };
  useEffect(() => { if (pending.current != null) { refs.current[pending.current]?.focus(); pending.current = null; } });
  const list = [...items, ''];
  return (
    <ul className="wed-points">
      {list.map((p, i) => (
        <li key={i}>
          <Grow className="wed-points__in" inputRef={(el) => { refs.current[i] = el; }} value={p} label={placeholder}
            placeholder={i === items.length ? placeholder : ''}
            onChange={(v) => { const next = [...items]; next[i] = v; onChange(next); }}
            onEnter={() => undefined}
            onKey={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                if (!p.trim()) return;
                const next = [...items]; next.splice(i + 1, 0, ''); onChange(i < items.length - 1 ? next : items); setFocus(i + 1);
              } else if (e.key === 'Backspace' && !p && i < items.length) {
                e.preventDefault();
                onChange(items.filter((_, k) => k !== i)); setFocus(Math.max(0, i - 1));
              }
            }} />
        </li>
      ))}
    </ul>
  );
}

export default function WriteEditor({ input, admin, authors, onClose }: {
  input: WriteInput;
  admin: boolean;
  authors: AuthorOption[];
  /** changed — щось збережено, список треба оновити */
  onClose: (changed: boolean) => void;
}) {
  const d = input.doc;
  const kind = d?.kind ?? input.kind;
  const isPost = kind === 'post';
  const [meta, setMeta] = useState<Meta>(() => ({
    id: d?.id ?? null, kind, slug: d?.slug ?? '', slugTouched: !!d, status: d?.status ?? 'draft', topic: d?.topic ?? '',
    published: d?.published ?? today(), checked: d?.checked ?? '', authorId: d ? d.author?.id ?? '' : input.authorId,
  }));
  const [texts, setTexts] = useState<Record<Lang, Text>>(() => ({ en: fromRaw(kind, d?.en), es: fromRaw(kind, d?.es) }));
  const [lang, setLang] = useState<Lang>('en');
  const [panel, setPanel] = useState<null | 'settings' | 'publish'>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [changed, setChanged] = useState(false);
  const [scroller, setScroller] = useState<HTMLDivElement | null>(null);
  const leadRef = useRef<HTMLTextAreaElement | null>(null);
  const bodyFocus = useRef<(() => void) | null>(null);

  const t = texts[lang];
  const setT = (patch: Partial<Text>) => setTexts((all) => {
    const next = { ...all, [lang]: { ...all[lang], ...patch } };
    return next;
  });
  // адреса підхоплює англійський заголовок, поки її не правили руками
  const setTitle = (title: string) => {
    setT({ title });
    if (lang === 'en' && !meta.slugTouched && !meta.id) setMeta((m) => ({ ...m, slug: slugify(title) }));
  };

  /** Що піде в API, або помилка. */
  const payload = useMemo(() => {
    const en = toRaw(kind, texts.en);
    if (typeof en === 'string') return { error: en };
    const hasEs = !!texts.es.title.trim();
    const es = hasEs ? toRaw(kind, texts.es) : null;
    if (typeof es === 'string') return { error: `Spanish: ${es}` };
    return {
      body: {
        kind, slug: meta.slug, topic: meta.topic || null, published: meta.published, checked: meta.checked || null, en, es,
        ...(admin ? { authorId: meta.authorId || null } : {}),
      },
    };
  }, [texts, meta.slug, meta.topic, meta.published, meta.checked, meta.authorId, kind, admin]);
  const sig = useMemo(() => JSON.stringify(payload), [payload]);
  const [savedSig, setSavedSig] = useState(sig);
  const dirty = sig !== savedSig;

  const save = useCallback(async (status: ContentStatus, opts: { silent?: boolean } = {}): Promise<boolean> => {
    if (payload.error) { setError(payload.error); if (!opts.silent) toast(payload.error); return false; }
    if (!texts.en.title.trim()) { const m = 'Add a title first.'; setError(m); if (!opts.silent) toast(m); return false; }
    if (!SLUG.test(meta.slug)) {
      const m = 'Set the page address in Settings: small Latin letters, digits and dashes.';
      setError(m); if (!opts.silent) { toast(m); setPanel('settings'); } return false;
    }
    setSaving(true);
    const sent = sig;
    const res = await fetch(meta.id ? `/api/content/${meta.id}` : '/api/content', {
      method: meta.id ? 'PATCH' : 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...payload.body, status }),
    }).catch(() => null);
    const out = await res?.json().catch(() => ({})) ?? {};
    setSaving(false);
    if (!res?.ok) {
      const m = out.error ?? 'Could not save. Check your connection.';
      setError(m); if (!opts.silent) toast(m); return false;
    }
    setError('');
    setChanged(true);
    setSavedSig(sent);
    setMeta((m) => ({ ...m, id: out.item?.id ?? m.id, status, slugTouched: true }));
    return true;
  }, [payload, sig, meta.id, meta.slug, texts.en.title]);

  // чернетка зберігається сама; опубліковане — лише кнопкою
  const autosave = meta.status !== 'published' && dirty && !saving && !!texts.en.title.trim() && SLUG.test(meta.slug) && !payload.error;
  useEffect(() => {
    if (!autosave) return;
    const id = window.setTimeout(() => { save(meta.status, { silent: true }); }, 2000);
    return () => window.clearTimeout(id);
  }, [autosave, sig, meta.status, save]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const close = useCallback(async () => {
    if (dirty) {
      if (meta.status !== 'published' && await save(meta.status, { silent: true })) return onClose(true);
      const msg = meta.status === 'published' ? 'Leave without updating the page? Your changes will be lost.' : 'Leave without saving? Your changes will be lost.';
      if (!await ask(msg, { ok: 'Leave', danger: true })) return;
    }
    onClose(changed);
  }, [dirty, meta.status, save, onClose, changed]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        save(meta.status === 'published' ? 'published' : meta.status).then((ok) => ok && toast(meta.status === 'published' ? 'Saved — the page is updated' : 'Saved'));
      } else if (e.key === 'Escape' && panel && !document.querySelector('.modal.is-open')) setPanel(null);
    };
    window.addEventListener('keydown', key);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', key); document.body.style.overflow = prev; };
  }, [save, meta.status, panel]);

  async function publish() {
    if (await save('published')) {
      toast(meta.status === 'published' ? 'Saved — the page is updated' : 'Published');
      setPanel(null);
    }
  }

  const words = docWords(t.body) + `${t.intro} ${t.points.join(' ')}`.split(/\s+/).filter(Boolean).length;
  const path = `/${isPost ? 'blog' : 'guides'}/${meta.slug || 'address'}`;
  const sections = docToSections(texts.en.body);
  const checks = [
    { ok: !!texts.en.title.trim(), label: 'Title', fix: 'Write the title at the top of the page.' },
    { ok: SLUG.test(meta.slug), label: 'Page address', fix: 'Small Latin letters, digits and dashes.' },
    ...(isPost ? [{ ok: !!meta.topic, label: 'Topic', fix: 'Choose where the article sits on the blog.' }] : []),
    { ok: !!texts.en.description.trim(), label: 'Description for Google', fix: 'One or two sentences: it shows in Google and on cards.' },
    { ok: typeof sections !== 'string' && sections.length > 0, label: 'At least one section', fix: typeof sections === 'string' ? sections : 'Start the text with a section heading.' },
  ];
  const ready = checks.every((c) => c.ok);

  const state = saving ? 'Saving…'
    : error ? error
      : dirty ? (meta.status === 'published' ? 'Unsaved changes' : texts.en.title.trim() ? 'Saving soon…' : 'Add a title to save')
        : meta.id ? (meta.status === 'published' ? 'Published · All changes saved' : `${STATUS_LABEL[meta.status]} · Saved`) : `New ${KIND_LABEL[kind].toLowerCase()}`;

  const setSource = (i: number, patch: Partial<Source>) => setT({ sources: t.sources.map((s, k) => (k === i ? { ...s, ...patch } : s)) });
  const setFaq = (i: number, patch: Partial<{ q: string; a: string }>) => setT({ faq: t.faq.map((f, k) => (k === i ? { ...f, ...patch } : f)) });
  const onBody = useCallback((body: RNode) => setTexts((all) => ({ ...all, [lang]: { ...all[lang], body } })), [lang]);
  const onEditor = useCallback((e: { commands: { focus: (p?: 'start' | 'end') => boolean } } | null) => {
    bodyFocus.current = e ? () => e.commands.focus('start') : null;
  }, []);

  return (
    <div className="wed" role="dialog" aria-modal="true" aria-label={meta.id ? `Edit ${KIND_LABEL[kind].toLowerCase()}` : `New ${KIND_LABEL[kind].toLowerCase()}`}>
      <header className="wed__bar">
        <button type="button" className="wed__back" onClick={close} title="Back to the list" aria-label="Back to the list">
          <Icon name="arrowLeft" size={20} />
        </button>
        <span className={`wed__state ${error && !saving ? 'is-err' : ''}`} title={state}>{state}</span>
        <div className="wed__acts">
          <div className="crm-tabs wed__langs" role="tablist" aria-label="Language">
            {(['en', 'es'] as Lang[]).map((l) => (
              <button key={l} type="button" role="tab" aria-selected={lang === l} className={`crm-tab ${lang === l ? 'is-on' : ''}`} onClick={() => setLang(l)}>
                <span className="wed__lang-l">{l === 'en' ? 'English' : 'Español'}</span><span className="wed__lang-s">{l.toUpperCase()}</span>
                {l === 'es' && !texts.es.title.trim() && <span className="crm-tab__n">not added</span>}
              </button>
            ))}
          </div>
          {meta.status === 'published' && meta.id && (
            <a className="btn btn--ghost btn--icon wed__open" href={path} target="_blank" rel="noreferrer" title="Open the page" aria-label="Open the page"><Icon name="eye" size={18} /></a>
          )}
          <button type="button" className={`btn btn--ghost btn--icon ${panel === 'settings' ? 'is-on' : ''}`} onClick={() => setPanel(panel === 'settings' ? null : 'settings')}
            title="Settings: address, topic, date, author, Google" aria-label="Settings"><Icon name="sliders" size={18} /></button>
          {meta.status === 'published'
            ? <button type="button" className="btn btn--primary" disabled={saving || !dirty} onClick={publish}>{saving ? 'Saving…' : 'Update'}</button>
            : <button type="button" className="btn btn--primary" disabled={saving} onClick={() => setPanel('publish')}>Publish</button>}
        </div>
      </header>

      <div className="wed__main">
        <div className="wed__scroll" ref={setScroller}>
          <article className="wed__doc" lang={lang}>
            <p className={`wed__state wed__state--m ${error && !saving ? 'is-err' : ''}`}>{state}</p>
            <button type="button" className="wed__kicker" onClick={() => setPanel('settings')} title="Change the topic and address">
              {KIND_LABEL[kind]}
              {isPost && <> · {TOPICS.find((x) => x.slug === meta.topic)?.name ?? <span className="wed__kicker-add">Choose a topic</span>}</>}
              {lang === 'es' && <> · Español</>}
            </button>
            {lang === 'es' && !texts.es.title.trim() && (
              <p className="wed__note">The Spanish version is optional. Until it has a title, /es shows the English text.</p>
            )}
            <Grow className="wed__title" value={t.title} onChange={setTitle} placeholder="Title" max={200}
              onEnter={() => leadRef.current?.focus()} />
            <Grow className="wed__lead" value={t.intro} onChange={(intro) => setT({ intro })} inputRef={(el) => { leadRef.current = el; }} max={1200}
              placeholder={isPost ? 'Lead: two or three sentences that say what the reader will learn' : 'The direct answer, in two or three sentences'}
              onEnter={() => bodyFocus.current?.()} />

            <section className="wed-box">
              <h3>{isPost ? 'Key takeaways' : 'Key facts'}</h3>
              <Points items={t.points} onChange={(points) => setT({ points })} placeholder={isPost ? 'Add a takeaway' : 'Add a fact'} />
            </section>

            <RichBody value={t.body} docKey={lang} onChange={onBody} onEditor={onEditor} scrollEl={scroller} covered={!!panel} />

            {!isPost && (
              <section className="wed-sec">
                <input className="wed-sec__h" value={t.faqTitle} onChange={(e) => setT({ faqTitle: e.target.value })}
                  placeholder="Frequently asked questions" aria-label="Questions heading" maxLength={200} />
                {t.faq.map((f, i) => (
                  <div className="wed-faq" key={i}>
                    <Grow className="wed-faq__q" value={f.q} onChange={(q) => setFaq(i, { q })} placeholder="Question" onEnter={() => undefined} max={400} />
                    <Grow className="wed-faq__a" value={f.a} onChange={(a) => setFaq(i, { a })} placeholder="Answer" max={3000} />
                    <button type="button" className="wed-row__x" title="Remove question" aria-label="Remove question"
                      onClick={() => setT({ faq: t.faq.filter((_, k) => k !== i) })}><Icon name="close" size={16} /></button>
                  </div>
                ))}
                <button type="button" className="wed-add" onClick={() => setT({ faq: [...t.faq, { q: '', a: '' }] })}>
                  <Icon name="plus" size={16} /> Add a question
                </button>
              </section>
            )}

            <section className="wed-sec">
              <h3 className="wed-sec__h">Sources</h3>
              <p className="wed-sec__hint">Every figure needs a source readers can check.</p>
              {t.sources.length > 0 && (
                <div className="wed-src">
                  {t.sources.map((s, i) => (
                    <div className="wed-src__row" key={i}>
                      <input value={s.name} onChange={(e) => setSource(i, { name: e.target.value })} placeholder="Who: e.g. Banco Central de Honduras" aria-label="Source name" />
                      <input value={s.title} onChange={(e) => setSource(i, { title: e.target.value })} placeholder="Title of the page or report" aria-label="Source title" />
                      <input value={s.url} onChange={(e) => setSource(i, { url: e.target.value })} placeholder="https://…" aria-label="Source link" inputMode="url" />
                      <button type="button" className="wed-row__x" title="Remove source" aria-label="Remove source"
                        onClick={() => setT({ sources: t.sources.filter((_, k) => k !== i) })}><Icon name="close" size={16} /></button>
                    </div>
                  ))}
                </div>
              )}
              <button type="button" className="wed-add" onClick={() => setT({ sources: [...t.sources, { name: '', title: '', url: '' }] })}>
                <Icon name="plus" size={16} /> Add a source
              </button>
            </section>

            <p className="wed__count">{words.toLocaleString('en-US')} words · {Math.max(1, Math.round(words / 230))} min read</p>
          </article>
        </div>

        {panel && (
          <aside className="wed-side" aria-label={panel === 'publish' ? 'Publish' : 'Settings'}>
            <div className="wed-side__head">
              <h3>{panel === 'publish' ? 'Ready to publish?' : 'Settings'}</h3>
              <button type="button" className="modal__close" aria-label="Close" title="Close (Esc)" onClick={() => setPanel(null)}><Icon name="close" size={20} /></button>
            </div>
            <div className="wed-side__body">
              {panel === 'publish' && (
                <ul className="wed-checks">
                  {checks.map((c) => (
                    <li key={c.label} className={c.ok ? 'is-ok' : ''}>
                      <span className="wed-checks__dot"><Icon name={c.ok ? 'check' : 'close'} size={16} /></span>
                      <span><b>{c.label}</b>{!c.ok && <span className="small muted">{c.fix}</span>}</span>
                    </li>
                  ))}
                </ul>
              )}

              <section className="dsec">
                <h4>Page</h4>
                <div className="field"><label>Address</label>
                  <div className="input calc__inline">
                    <span className="muted">hogarli.com{isPost ? '/blog/' : '/guides/'}</span>
                    <input className="input" maxLength={90} value={meta.slug} placeholder="buying-a-condo-in-roatan"
                      onChange={(e) => setMeta({ ...meta, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-'), slugTouched: true })} />
                  </div>
                  {meta.status === 'published' && <span className="tiny muted">Changing the address of a published page breaks links to it.
                    {meta.id && <> <a className="link-under" href={path} target="_blank" rel="noreferrer">Open the page</a></>}</span>}
                </div>
                {isPost && (
                  <div className="field"><label>Topic</label>
                    <Select className="input" value={meta.topic} onChange={(e) => setMeta({ ...meta, topic: e.target.value })}>
                      <option value="">Choose a topic</option>
                      {TOPICS.map((x) => <option key={x.slug} value={x.slug}>{x.name}</option>)}
                    </Select></div>
                )}
                <div className="field"><label>Publication date</label>
                  <input className="input" type="date" value={meta.published} onChange={(e) => setMeta({ ...meta, published: e.target.value })} /></div>
                {!isPost && (
                  <div className="field"><label>Sources checked on (optional)</label>
                    <input className="input" type="date" value={meta.checked} onChange={(e) => setMeta({ ...meta, checked: e.target.value })} /></div>
                )}
                {admin && (
                  <div className="field"><label>Author</label>
                    <Select className="input" value={meta.authorId} onChange={(e) => setMeta({ ...meta, authorId: e.target.value })}>
                      <option value="">No author</option>
                      {authors.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                    </Select></div>
                )}
              </section>

              <section className="dsec">
                <h4>Google {lang === 'es' && <span className="muted">· Español</span>}</h4>
                <div className="field"><label>Description <span className="muted">· {t.description.length} of 155</span></label>
                  <textarea className="input" maxLength={320} value={t.description} onChange={(e) => setT({ description: e.target.value })}
                    placeholder="One or two sentences: what the reader gets. Shows in Google and on cards." /></div>
                <div className="field"><label>Shorter title for Google (optional) <span className="muted">· {t.seoTitle.length} of 65</span></label>
                  <input className="input" maxLength={70} value={t.seoTitle} onChange={(e) => setT({ seoTitle: e.target.value })}
                    placeholder="Only if the title is longer than 65 characters" /></div>
                <GooglePreview build={(l) => {
                  const x = texts[l].title.trim() ? texts[l] : texts.en;
                  return { path, title: `${withYear(x.seoTitle.trim() || x.title.trim() || 'Title', meta.published)} | Hogarli`, description: x.description.trim() || 'Add a description.' };
                }} />
              </section>

              <section className="dsec">
                <h4>Links at the end</h4>
                <div className="field"><label>{isPost ? 'Related articles' : 'Related guides'} (addresses, comma separated)</label>
                  <input className="input" value={t.related} onChange={(e) => setT({ related: e.target.value })} placeholder="closing-costs, buying-land" /></div>
                {isPost && (
                  <div className="field"><label>Guides to link (addresses, comma separated)</label>
                    <input className="input" value={t.guides} onChange={(e) => setT({ guides: e.target.value })} /></div>
                )}
              </section>
            </div>
            <div className="wed-side__foot">
              {panel === 'publish' ? (
                <>
                  <button type="button" className="link-under" onClick={() => setPanel(null)}>Keep writing</button>
                  <button type="button" className="btn btn--primary" disabled={saving || !ready} onClick={publish}>{saving ? 'Publishing…' : 'Publish now'}</button>
                </>
              ) : (
                <button type="button" className="btn btn--primary wed-side__done" onClick={() => setPanel(null)}>Done</button>
              )}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
