'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import AdminModal from './AdminModal';
import EmptyState from './EmptyState';
import Icon from './Icon';
import RowActions from './RowActions';
import Select from './Select';
import { ask } from './Confirm';
import { SkRows } from './Skeleton';
import { toast } from './Toaster';
import { usePaged } from './usePaged';
import { TOPICS } from '@/lib/content/topics';
import type { AuthorOption, AuthorSelf, ContentDoc, ContentItem, ContentKind, ContentStatus } from '@/lib/content/editor';
import type { WriteInput } from './write/WriteEditor';

/** Редактор на весь екран (Tiptap) вантажиться лише тоді, коли його відкрили. */
const WriteEditor = dynamic(() => import('./write/WriteEditor'), { ssr: false, loading: () => <div className="wed wed--sk" aria-hidden /> });

/**
 * Статті блогу й гайди: таблиця текстів і редактор на весь екран, як у Medium (components/write, міграція 0124).
 * mode="author" — робоче місце автора /write: лише свої тексти, автор сам публікує й править.
 * mode="admin"  — Admin → Blog: усі тексти, вибір автора під текстом.
 */

type Filter = 'all' | ContentStatus;

const STATUS_LABEL: Record<ContentStatus, string> = { draft: 'Draft', review: 'In review', published: 'Published', archived: 'Archived' };
const STATUS_PILL: Record<ContentStatus, string> = { draft: 'pill--off', review: 'pill--warn', published: 'pill--on', archived: 'pill--off' };
const KIND_LABEL: Record<ContentKind, string> = { post: 'Article', guide: 'Guide' };
const pagePath = (i: { kind: ContentKind; slug: string }) => `/${i.kind === 'post' ? 'blog' : 'guides'}/${i.slug}`;
const fmt = (d: string) => new Date(`${d.slice(0, 10)}T12:00:00`).toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' });

export default function ContentDesk({ mode }: { mode: 'admin' | 'author' }) {
  const admin = mode === 'admin';
  const [list, setList] = useState<ContentItem[] | null>(null);
  const [authors, setAuthors] = useState<AuthorOption[]>([]);
  const [mine, setMine] = useState<string | null>(null);
  const [err, setErr] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [kind, setKind] = useState<'' | ContentKind>('');
  const [q, setQ] = useState('');
  const [draft, setDraft] = useState<WriteInput | null>(null);
  const [saving, setSaving] = useState(false);
  const [profile, setProfile] = useState<AuthorSelf | null | false>(false);

  const load = useCallback(() => {
    fetch(admin ? '/api/content' : '/api/content?mine=1', { cache: 'no-store' })
      .then(async (r) => ({ ok: r.ok, d: await r.json().catch(() => ({})) }))
      .then(({ ok, d }) => {
        if (!ok) setErr(d.error ?? 'Could not load');
        setList(d.items ?? []); setAuthors(d.authors ?? []); setMine(d.myAuthorId ?? null);
      })
      .catch(() => setList([]));
  }, [admin]);
  useEffect(() => { load(); }, [load]);

  const fresh = (k: ContentKind) => setDraft({ doc: null, kind: k, authorId: mine ?? '' });

  async function open(i: ContentItem) {
    const r = await fetch(`/api/content/${i.id}`, { cache: 'no-store' });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) return toast(d.error ?? 'Could not open');
    const doc: ContentDoc = d.item;
    setDraft({ doc, kind: doc.kind, authorId: doc.author?.id ?? '' });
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
          <button type="button" className="btn btn--ghost" onClick={() => fresh('guide')}>New guide</button>
          <button type="button" className="btn btn--primary" onClick={() => fresh('post')}>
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

      {draft && (
        <WriteEditor input={draft} admin={admin} authors={authors}
          onClose={(changed) => { setDraft(null); if (changed) load(); }} />
      )}

      {profile && (
        <AdminModal title="Author page" sub={<>Shown at <a className="link-under" href={`/authors/${profile.slug}`} target="_blank" rel="noreferrer">hogarli.com/authors/{profile.slug}</a> and under every text you write.</>}
          onClose={() => setProfile(false)}>
          <form className="form-grid" onSubmit={saveProfile}>
            <div className="field full"><label>Name and photo</label>
              <div className="author-acc">
                {profile.photo ? <img className="ava ava--44" src={profile.photo} alt="" /> : <span className="ava ava--ini ava--44">{profile.name.slice(0, 1)}</span>}
                <div><b>{profile.name}</b>
                  <span className="small muted">The same as in your account. <a className="link-under" href="/profile">Change them in your profile</a></span></div>
              </div></div>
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
