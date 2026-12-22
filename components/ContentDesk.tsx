'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import AdminModal from './AdminModal';
import EmptyState from './EmptyState';
import Icon from './Icon';
import PhotoUploader from './PhotoUploader';
import RowActions from './RowActions';
import Select from './Select';
import { ask } from './Confirm';
import { SkRows } from './Skeleton';
import { toast } from './Toaster';
import { usePaged } from './usePaged';
import { TOPICS } from '@/lib/content/topics';
import {
  faqToText, linesToText, sectionsToText, slugify, sourcesToText, textToFaq, textToLines, textToSections, textToSources,
} from '@/lib/content/bodyText';
import type { AuthorOption, AuthorSelf, ContentDoc, ContentItem, ContentKind, ContentStatus } from '@/lib/content/editor';

/**
 * Статті блогу й гайди: таблиця текстів і редактор у модалці (міграція 0124).
 * mode="author" — робоче місце автора /write: лише свої тексти, автор сам публікує й править.
 * mode="admin"  — Admin → Blog: усі тексти, вибір автора під текстом.
 */

type Lang = 'en' | 'es';
type Fields = {
  title: string; seoTitle: string; description: string;
  intro: string;      // lead (стаття) / answer (гайд)
  points: string;     // takeaways / keyFacts, по рядку
  body: string;
  faq: string; faqTitle: string;
  sources: string; related: string; guides: string;
};
type Draft = {
  id: string | null; kind: ContentKind; slug: string; slugTouched: boolean; status: ContentStatus;
  topic: string; published: string; checked: string; authorId: string;
  en: Fields; es: Fields;
};
type Filter = 'all' | ContentStatus;

const STATUS_LABEL: Record<ContentStatus, string> = { draft: 'Draft', review: 'In review', published: 'Published', archived: 'Archived' };
const STATUS_PILL: Record<ContentStatus, string> = { draft: 'pill--off', review: 'pill--warn', published: 'pill--on', archived: 'pill--off' };
const KIND_LABEL: Record<ContentKind, string> = { post: 'Article', guide: 'Guide' };
const pagePath = (i: { kind: ContentKind; slug: string }) => `/${i.kind === 'post' ? 'blog' : 'guides'}/${i.slug}`;
const fmt = (d: string) => new Date(`${d.slice(0, 10)}T12:00:00`).toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' });
const today = () => new Date().toISOString().slice(0, 10);

/* eslint-disable @typescript-eslint/no-explicit-any */
const fields = (kind: ContentKind, v: any): Fields => ({
  title: v?.title ?? '', seoTitle: v?.seoTitle ?? '', description: v?.description ?? '',
  intro: (kind === 'post' ? v?.lead : v?.answer) ?? '',
  points: linesToText(kind === 'post' ? v?.takeaways : v?.keyFacts),
  body: v?.sections?.length ? sectionsToText(v.sections) : '',
  faq: faqToText(v?.faq), faqTitle: v?.faqTitle ?? '',
  sources: sourcesToText(v?.sources), related: (v?.related ?? []).join(', '), guides: (v?.guides ?? []).join(', '),
});

const slugs = (s: string) => s.split(/[\s,]+/).map((x) => x.trim()).filter(Boolean);

/** Поля редактора → обʼєкт тексту; рядок — помилка для людини. */
function toLang(kind: ContentKind, f: Fields, label: string): any | string {
  const sections = f.body.trim() ? textToSections(f.body) : [];
  if (typeof sections === 'string') return `${label}: ${sections}`;
  const sources = textToSources(f.sources);
  if (typeof sources === 'string') return `${label}: ${sources}`;
  const faq = kind === 'guide' ? textToFaq(f.faq) : [];
  if (typeof faq === 'string') return `${label}: ${faq}`;
  const base = { title: f.title, seoTitle: f.seoTitle, description: f.description, sections, sources, related: slugs(f.related) };
  return kind === 'post'
    ? { ...base, lead: f.intro, takeaways: textToLines(f.points), guides: slugs(f.guides) }
    : { ...base, answer: f.intro, keyFacts: textToLines(f.points), faq, faqTitle: f.faqTitle };
}

export default function ContentDesk({ mode }: { mode: 'admin' | 'author' }) {
  const admin = mode === 'admin';
  const [list, setList] = useState<ContentItem[] | null>(null);
  const [authors, setAuthors] = useState<AuthorOption[]>([]);
  const [mine, setMine] = useState<string | null>(null);
  const [err, setErr] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [kind, setKind] = useState<'' | ContentKind>('');
  const [q, setQ] = useState('');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [lang, setLang] = useState<Lang>('en');
  const [saving, setSaving] = useState(false);
  const [profile, setProfile] = useState<AuthorSelf | null | false>(false);

  const load = useCallback(() => {
    fetch('/api/content', { cache: 'no-store' })
      .then(async (r) => ({ ok: r.ok, d: await r.json().catch(() => ({})) }))
      .then(({ ok, d }) => {
        if (!ok) setErr(d.error ?? 'Could not load');
        setList(d.items ?? []); setAuthors(d.authors ?? []); setMine(d.myAuthorId ?? null);
      })
      .catch(() => setList([]));
  }, []);
  useEffect(() => { load(); }, [load]);

  const fresh = (k: ContentKind): Draft => ({
    id: null, kind: k, slug: '', slugTouched: false, status: 'draft', topic: '', published: today(), checked: '',
    authorId: mine ?? '', en: fields(k, null), es: fields(k, null),
  });

  async function open(i: ContentItem) {
    const r = await fetch(`/api/content/${i.id}`, { cache: 'no-store' });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) return toast(d.error ?? 'Could not open');
    const doc: ContentDoc = d.item;
    setLang('en');
    setDraft({
      id: doc.id, kind: doc.kind, slug: doc.slug, slugTouched: true, status: doc.status, topic: doc.topic ?? '',
      published: doc.published, checked: doc.checked ?? '', authorId: doc.author?.id ?? '',
      en: fields(doc.kind, doc.en), es: fields(doc.kind, doc.es),
    });
  }

  async function save(status: ContentStatus) {
    if (!draft) return;
    const en = toLang(draft.kind, draft.en, 'English');
    if (typeof en === 'string') return toast(en);
    const es = draft.es.title.trim() ? toLang(draft.kind, draft.es, 'Spanish') : null;
    if (typeof es === 'string') return toast(es);
    setSaving(true);
    const body = {
      kind: draft.kind, slug: draft.slug, status, topic: draft.topic || null, published: draft.published,
      checked: draft.checked || null, en, es, ...(admin ? { authorId: draft.authorId || null } : {}),
    };
    const res = await fetch(draft.id ? `/api/content/${draft.id}` : '/api/content', {
      method: draft.id ? 'PATCH' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    const d = await res.json().catch(() => ({}));
    setSaving(false);
    if (!res.ok) return toast(d.error ?? 'Could not save');
    toast(status === 'published' ? (draft.status === 'published' ? 'Saved — the page is updated' : 'Published') : 'Saved');
    setDraft(null);
    load();
  }

  /** Лише статус: опублікувати, зняти, в архів — з меню рядка. */
  async function setStatus(i: ContentItem, status: ContentStatus) {
    const r = await fetch(`/api/content/${i.id}`, { cache: 'no-store' });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) return toast(d.error ?? 'Could not load');
    const doc: ContentDoc = d.item;
    const res = await fetch(`/api/content/${i.id}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ slug: doc.slug, status, topic: doc.topic, published: doc.published, checked: doc.checked, en: doc.en, es: doc.es }),
    });
    const out = await res.json().catch(() => ({}));
    if (!res.ok) return toast(out.error ?? 'Could not save');
    toast(status === 'published' ? 'Published' : status === 'archived' ? 'Moved to the archive' : 'Unpublished — now a draft');
    load();
  }

  async function remove(i: ContentItem) {
    if (!await ask(`Delete “${i.title}”? This can’t be undone.`, { ok: 'Delete', danger: true })) return;
    const res = await fetch(`/api/content/${i.id}`, { method: 'DELETE' });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) return toast(d.error ?? 'Could not delete');
    toast('Deleted');
    load();
  }

  async function openProfile() {
    const r = await fetch('/api/content/me', { cache: 'no-store' });
    const d = await r.json().catch(() => ({}));
    if (!r.ok || !d.author) return toast(d.error ?? 'Your author page is not set up yet. Ask an admin to grant the Author role again.');
    setProfile(d.author);
  }

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!profile) return;
    setSaving(true);
    const res = await fetch('/api/content/me', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(profile) });
    const d = await res.json().catch(() => ({}));
    setSaving(false);
    if (!res.ok) return toast(d.error ?? 'Could not save');
    toast('Your author page is updated');
    setProfile(false);
  }

  const all = useMemo(() => list ?? [], [list]);
  const byKind = all.filter((i) => !kind || i.kind === kind);
  const needle = q.trim().toLowerCase();
  const shown = byKind.filter((i) => (filter === 'all' || i.status === filter)
    && (!needle || i.title.toLowerCase().includes(needle) || i.slug.includes(needle) || (i.author?.name ?? '').toLowerCase().includes(needle)));
  const pg = usePaged(shown, `${filter}|${kind}|${needle}`);
  const count = (f: Filter) => byKind.filter((i) => f === 'all' || i.status === f).length;
  const tabs: Filter[] = ['all', 'published', 'draft', ...(count('review') ? ['review' as const] : []), 'archived'];

  const setF = (k: keyof Fields) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    if (!draft) return;
    const next = { ...draft, [lang]: { ...draft[lang], [k]: e.target.value } };
    // адреса підхоплює англійський заголовок, поки її не правили руками
    if (lang === 'en' && k === 'title' && !draft.slugTouched && !draft.id) next.slug = slugify(e.target.value);
    setDraft(next);
  };
  const f = draft?.[lang];
  const isPost = draft?.kind === 'post';

  return (
    <div className="panel">
      <div className="fgroup__head cdesk__head">
        <p className="small muted">
          {admin
            ? <>Every blog article and guide on the site. Authors write and publish their own texts in <a className="link-under" href="/write">Write</a>; give the Author role in People.</>
            : <>Your blog articles and guides. Publishing puts the text on hogarli.com right away, under your name.</>}
        </p>
        <span className="cdesk__acts">
          {!admin && <button type="button" className="btn btn--ghost" onClick={openProfile}><Icon name="user" size={16} /> Author page</button>}
          <button type="button" className="btn btn--ghost" onClick={() => { setLang('en'); setDraft(fresh('guide')); }}>New guide</button>
          <button type="button" className="btn btn--primary" onClick={() => { setLang('en'); setDraft(fresh('post')); }}>
            <Icon name="plus" size={16} /> New article
          </button>
        </span>
      </div>

      <div className="crm-tabs adm-tabs" role="tablist">
        {tabs.map((t) => (
          <button key={t} type="button" role="tab" aria-selected={filter === t}
            className={`crm-tab ${filter === t ? 'is-on' : ''}`} onClick={() => setFilter(t)}>
            {t === 'all' ? 'All' : STATUS_LABEL[t]} <span className="crm-tab__n">{count(t)}</span>
          </button>
        ))}
      </div>
      <div className="adm-bar cdesk__bar">
        <div className="dash-filters__search adm-search">
          <Icon name="search" size={16} />
          <input className="input" type="search" value={q} placeholder="Search by title or address" onChange={(e) => setQ(e.target.value)} />
        </div>
        <Select className="input input--sm" value={kind} onChange={(e) => setKind(e.target.value as '' | ContentKind)} aria-label="Type">
          <option value="">Articles and guides</option>
          <option value="post">Articles</option>
          <option value="guide">Guides</option>
        </Select>
      </div>

      {err && <p className="err-text">{err}</p>}
      {list === null ? <SkRows n={5} title={false} /> : shown.length === 0 ? (
        <EmptyState icon={<Icon name="newspaper" size={28} />} title={all.length ? 'Nothing here' : 'No texts yet'}
          text={all.length ? 'Nothing matches this tab or search.' : 'Write your first article: it goes live on the blog as soon as you publish it.'}>
          {(q || filter !== 'all' || kind) && all.length > 0 && (
            <button type="button" className="btn" onClick={() => { setQ(''); setFilter('all'); setKind(''); }}>Clear filters</button>
          )}
        </EmptyState>
      ) : (
        <>
          <table className="table adm-table">
            <thead><tr><th>Text</th>{admin && <th>Author</th>}<th>Status</th><th title="Readers in the last 30 days">Views</th><th>Updated</th><th /></tr></thead>
            <tbody>
              {pg.rows.map((i) => (
                <tr key={i.id}>
                  <td data-label="Text">
                    <button type="button" className="linkbtn adm-obj__name tbl-title" title={i.title} onClick={() => open(i)}>{i.title}</button>
                    <div className="tiny muted">
                      {KIND_LABEL[i.kind]}{i.topic ? ` · ${TOPICS.find((t) => t.slug === i.topic)?.name ?? i.topic}` : ''}
                      {i.hasEs ? ' · EN, ES' : ' · EN only'}
                    </div>
                  </td>
                  {admin && <td data-label="Author" className="small">{i.author?.name ?? <span className="muted">No author</span>}</td>}
                  <td data-label="Status" className="adm-pills"><span className={`pill ${STATUS_PILL[i.status]}`}>{STATUS_LABEL[i.status]}</span></td>
                  <td data-label="Views, 30 days" className="small adm-num">{i.views == null ? <span className="muted">—</span> : i.views.toLocaleString('en-US')}</td>
                  <td data-label="Updated" className="small adm-num">{fmt(i.updatedAt)}</td>
                  <td className="td--act">
                    <RowActions actions={[
                      { label: 'Edit', icon: 'pencil', onClick: () => open(i) },
                      ...(i.status === 'published'
                        ? [{ label: 'Open page', icon: 'eye', href: pagePath(i) }]
                        : [{ label: 'Publish', icon: 'check', onClick: () => setStatus(i, 'published') }]),
                      ...(i.status === 'published' ? [{ label: 'Unpublish', icon: 'lock', menu: true, onClick: () => setStatus(i, 'draft') }] : []),
                      ...(i.status !== 'archived' ? [{ label: 'Move to archive', icon: 'download', menu: true, onClick: () => setStatus(i, 'archived') }] : []),
                      ...(admin || i.status === 'draft' ? [{ label: 'Delete…', icon: 'trash', danger: true, menu: true, onClick: () => remove(i) }] : []),
                    ]} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {pg.pager}
        </>
      )}

      {draft && f && (
        <AdminModal wide title={draft.id ? `Edit ${KIND_LABEL[draft.kind].toLowerCase()}` : `New ${KIND_LABEL[draft.kind].toLowerCase()}`}
          sub={draft.id ? <>hogarli.com{pagePath(draft)} · <span className={`pill ${STATUS_PILL[draft.status]}`}>{STATUS_LABEL[draft.status]}</span></>
            : 'Saved as a draft until you publish it'}
          onClose={() => setDraft(null)}>
          <form className="dsecs" onSubmit={(e) => { e.preventDefault(); save('published'); }}>
            <section className="dsec">
              <div className="dsec__head"><div><h4>Page</h4><p className="small muted">Where the text lives and who signs it.</p></div></div>
              <div className="form-grid">
                <div className="field full"><label>Address</label>
                  <div className="input calc__inline">
                    <span className="muted">hogarli.com{isPost ? '/blog/' : '/guides/'}</span>
                    <input className="input" required pattern="[a-z0-9]+(-[a-z0-9]+)*" maxLength={90} value={draft.slug}
                      onChange={(e) => setDraft({ ...draft, slug: e.target.value.toLowerCase(), slugTouched: true })} placeholder="buying-a-condo-in-roatan" />
                  </div></div>
                {isPost && (
                  <div className="field"><label>Topic</label>
                    <Select className="input" value={draft.topic} onChange={(e) => setDraft({ ...draft, topic: e.target.value })}>
                      <option value="">Choose a topic</option>
                      {TOPICS.map((t) => <option key={t.slug} value={t.slug}>{t.name}</option>)}
                    </Select></div>
                )}
                <div className="field"><label>Publication date</label>
                  <input className="input" type="date" value={draft.published} onChange={(e) => setDraft({ ...draft, published: e.target.value })} /></div>
                {!isPost && (
                  <div className="field"><label>Sources checked on (optional)</label>
                    <input className="input" type="date" value={draft.checked} onChange={(e) => setDraft({ ...draft, checked: e.target.value })} /></div>
                )}
                {admin && (
                  <div className="field"><label>Author</label>
                    <Select className="input" value={draft.authorId} onChange={(e) => setDraft({ ...draft, authorId: e.target.value })}>
                      <option value="">No author</option>
                      {authors.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                    </Select></div>
                )}
              </div>
            </section>

            <div className="crm-tabs" role="tablist">
              {(['en', 'es'] as Lang[]).map((l) => (
                <button key={l} type="button" role="tab" aria-selected={lang === l} className={`crm-tab ${lang === l ? 'is-on' : ''}`} onClick={() => setLang(l)}>
                  {l === 'en' ? 'English' : 'Español'}
                  {l === 'es' && <span className="crm-tab__n">{draft.es.title.trim() ? 'added' : 'not added'}</span>}
                </button>
              ))}
            </div>

            <section className="dsec">
              <div className="dsec__head"><div>
                <h4>{lang === 'en' ? 'Headline' : 'Spanish version'}</h4>
                <p className="small muted">{lang === 'en'
                  ? 'The title is the H1 of the page. The description shows in Google and on the cards.'
                  : 'Leave the title empty and the Spanish site shows the English text.'}</p>
              </div></div>
              <div className="form-grid">
                <div className="field full"><label>Title</label>
                  <input className="input" required={lang === 'en'} maxLength={200} value={f.title} onChange={setF('title')} /></div>
                <div className="field full"><label>Shorter title for Google (optional, up to 65 characters)</label>
                  <input className="input" maxLength={70} value={f.seoTitle} onChange={setF('seoTitle')} /></div>
                <div className="field full"><label>Description</label>
                  <textarea className="input" maxLength={320} value={f.description} onChange={setF('description')} /></div>
                <div className="field full"><label>{isPost ? 'Lead under the title (2–3 sentences)' : 'Direct answer (2–3 sentences)'}</label>
                  <textarea className="input" maxLength={1200} value={f.intro} onChange={setF('intro')} /></div>
                <div className="field full"><label>{isPost ? 'Key takeaways, one per line' : 'Key facts, one per line'}</label>
                  <textarea className="input" value={f.points} onChange={setF('points')} /></div>
              </div>
            </section>

            <section className="dsec">
              <div className="dsec__head"><div><h4>Text</h4><p className="small muted">Start each section with “## ” and its heading. Leave an empty line between blocks.</p></div></div>
              <textarea className="input cdesk__body" value={f.body} onChange={setF('body')} spellCheck
                placeholder={'## What does it cost?\n\nA paragraph with **bold** and a [link](/guides/closing-costs).\n\n- A list item\n- Another item\n\n> A note in a grey box'} />
              <details className="cdesk__help">
                <summary className="small">How to format the text</summary>
                <table className="table cdesk__syntax">
                  <tbody>
                    <tr><td><code>## Heading</code></td><td data-label="Result">Section heading</td></tr>
                    <tr><td><code>**bold**</code>, <code>[link](/guides/…)</code></td><td data-label="Result">Bold text and a link</td></tr>
                    <tr><td><code>- item</code> / <code>1. item</code></td><td data-label="Result">List / numbered list</td></tr>
                    <tr><td><code>&gt; text</code></td><td data-label="Result">Note in a grey box</td></tr>
                    <tr><td><code>| A | B |</code>, then <code>| --- | --- |</code></td><td data-label="Result">Table: the first row is the header</td></tr>
                    <tr><td><code>![Alt text](/photos/… 1600x1067) Caption</code></td><td data-label="Result">Photo with its size and caption (credit the author)</td></tr>
                    <tr><td><code>!quote Text | Name | Role | Outlet, date | https://…</code></td><td data-label="Result">Expert quote</td></tr>
                  </tbody>
                </table>
              </details>
            </section>

            {!isPost && (
              <section className="dsec">
                <div className="dsec__head"><div><h4>Questions and answers</h4><p className="small muted">“Q: …” and on the next line “A: …”, an empty line between questions.</p></div></div>
                <div className="form-grid">
                  <div className="field full"><label>Heading (optional)</label>
                    <input className="input" maxLength={200} value={f.faqTitle} onChange={setF('faqTitle')} placeholder="Frequently asked questions" /></div>
                  <div className="field full"><label>Questions</label>
                    <textarea className="input cdesk__mid" value={f.faq} onChange={setF('faq')} placeholder={'Q: Can foreigners buy?\nA: Yes, …'} /></div>
                </div>
              </section>
            )}

            <section className="dsec">
              <div className="dsec__head"><div><h4>Sources and links</h4><p className="small muted">Every figure needs a source readers can check.</p></div></div>
              <div className="form-grid">
                <div className="field full"><label>Sources, one per line: Name | Title | https://…</label>
                  <textarea className="input" value={f.sources} onChange={setF('sources')} /></div>
                <div className="field full"><label>{isPost ? 'Related articles (addresses, comma separated)' : 'Related guides (addresses, comma separated)'}</label>
                  <input className="input" value={f.related} onChange={setF('related')} /></div>
                {isPost && (
                  <div className="field full"><label>Guides to link (addresses, comma separated)</label>
                    <input className="input" value={f.guides} onChange={setF('guides')} /></div>
                )}
              </div>
            </section>

            <div className="adm-modal__foot">
              <button type="button" className="link-under" onClick={() => setDraft(null)}>Cancel</button>
              {draft.status !== 'published' && (
                <button type="button" className="btn btn--ghost" disabled={saving} onClick={() => save(draft.status === 'archived' ? 'archived' : 'draft')}>
                  {saving ? 'Saving…' : 'Save draft'}
                </button>
              )}
              <button className="btn btn--primary" disabled={saving}>
                {saving ? 'Saving…' : draft.status === 'published' ? 'Save changes' : 'Publish'}
              </button>
            </div>
          </form>
        </AdminModal>
      )}

      {profile && (
        <AdminModal title="Author page" sub={<>Shown at <a className="link-under" href={`/authors/${profile.slug}`} target="_blank" rel="noreferrer">hogarli.com/authors/{profile.slug}</a> and under every text you write.</>}
          onClose={() => setProfile(false)}>
          <form className="form-grid" onSubmit={saveProfile}>
            <div className="field full"><label>Your photo</label>
              <PhotoUploader value={profile.photo ? [profile.photo] : []} onChange={(v) => setProfile({ ...profile, photo: v[v.length - 1] ?? '' })} max={1} />
              <span className="tiny muted">A real photo of you, face clearly visible. It shows on your author page and next to your name.</span></div>
            <div className="field full"><label>Name</label>
              <input className="input" required minLength={2} maxLength={80} value={profile.name} onChange={(e) => setProfile({ ...profile, name: e.target.value })} /></div>
            <div className="field"><label>Role</label>
              <input className="input" maxLength={120} value={profile.role} onChange={(e) => setProfile({ ...profile, role: e.target.value })} placeholder="Realtor in West Bay" /></div>
            <div className="field"><label>Role in Spanish</label>
              <input className="input" maxLength={120} value={profile.roleEs} onChange={(e) => setProfile({ ...profile, roleEs: e.target.value })} placeholder="Agente inmobiliario en West Bay" /></div>
            <div className="field full"><label>About you, a paragraph per line</label>
              <textarea className="input" value={profile.about.join('\n')} onChange={(e) => setProfile({ ...profile, about: e.target.value.split('\n') })}
                placeholder="Only true facts: what you do and why readers can trust what you write." /></div>
            <div className="field full"><label>About you in Spanish</label>
              <textarea className="input" value={profile.aboutEs.join('\n')} onChange={(e) => setProfile({ ...profile, aboutEs: e.target.value.split('\n') })} /></div>
            <div className="field full"><label>Your profiles elsewhere (LinkedIn and others), one per line</label>
              <textarea className="input" value={profile.sameAs.join('\n')} onChange={(e) => setProfile({ ...profile, sameAs: e.target.value.split('\n') })}
                placeholder="https://www.linkedin.com/in/…" /></div>
            <div className="full adm-modal__foot">
              <button type="button" className="link-under" onClick={() => setProfile(false)}>Cancel</button>
              <button className="btn btn--primary" disabled={saving}>{saving ? 'Saving…' : 'Save'}</button>
            </div>
          </form>
        </AdminModal>
      )}
    </div>
  );
}
