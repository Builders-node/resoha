'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import Icon from './Icon';
import AdminModal from './AdminModal';
import RowActions from './RowActions';
import { usePaged } from './usePaged';
import Photo from './Photo';
import PhotoUploader from './PhotoUploader';
import { toast } from './Toaster';
import EmbedSnippets from './EmbedSnippets';
import VerificationCard from './VerificationCard';
import { SOCIAL_KEYS, type Developer, type Development } from '@/lib/types';
import { goCabinetTab, openInCabinet, takeCabinetOpen } from '@/lib/cabinetBus';
import { BRAND_SWATCHES, brandVars, cleanBrandColor } from '@/lib/brandColor';
import { fmtNumber } from '@/lib/format';
import { useT } from './LangProvider';
import { SkPanel } from './Skeleton';
import { ask } from './Confirm';
import { usePins } from './usePins';
import HandoverModal from './HandoverModal';
import DeveloperHome from './DeveloperHome';
import Select from './Select';
import PhoneInput from './PhoneInput';
import { FormGooglePreview, field } from './GooglePreview';
import { developerSnippet } from '@/lib/snippet';

/**
 * Профіль забудовника, який веде сам акаунт: назва, лого, контакти, опис.
 * Публічна сторінка — /developers/<slug>, там же всі ЖК, привʼязані до профілю.
 */
export default function DeveloperPanel() {
  const t = useT();
  const [items, setItems] = useState<Developer[] | null>(null);
  const [editing, setEditing] = useState<Developer | 'new' | null>(null);
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [sort, setSort] = useState<'name' | 'new'>('name');
  // передача компанії — окреме вікно з поясненням, попередженням і скасуванням
  const [handing, setHanding] = useState<Developer | null>(null);
  // у якої компанії розгорнута заявка на перевірку за документами
  const [verifying, setVerifying] = useState<string | null>(null);
  // закріплені компанії — нагорі списку й на вкладці «Pinned»
  const pins = usePins('developer');
  // ЖК акаунта й кількість обʼєктів у кожному — щоб показати, що належить компанії
  const [projects, setProjects] = useState<Development[]>([]);
  const [unitsOf, setUnitsOf] = useState<Record<string, number>>({});
  const [freeOf, setFreeOf] = useState<Record<string, number>>({});
  // чия головна зверху: вибраний застройщик, інакше перший закріплений, інакше перший
  const [homeId, setHomeId] = useState('');
  const projectsOf = (id: string) => projects.filter((p) => p.developerId === id);
  const unitsOfCompany = (id: string) => projectsOf(id).reduce((n, p) => n + (unitsOf[p.id] ?? 0), 0);

  /** Пошук і фільтр скидають сторінку, щоб не лишитись на порожній 7-й */
  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const list = (items ?? []).filter((d) => (filter === 'pinned' ? pins.isPinned(d.id) : FILTERS[filter](d))
      && (!needle || [d.name, d.website, d.phone, d.email].some((v) => v?.toLowerCase().includes(needle))));
    return pins.pinFirst(sort === 'new' ? [...list].sort((a, b) => b.createdAt.localeCompare(a.createdAt)) : list, (d) => d.id);
  }, [items, q, filter, sort, pins]);
  const pg = usePaged(shown, `${q}|${filter}`);

  const load = useCallback(async () => {
    const d = await fetch('/api/developers?mine=1').then((r) => r.json()).catch(() => ({}));
    setItems(d.items ?? []);
    const p = await fetch('/api/developments?mine=1').then((r) => r.json()).catch(() => ({}));
    setProjects(p.items ?? []);
    setUnitsOf(p.units ?? {});
    setFreeOf(p.free ?? {});
  }, []);
  useEffect(() => { load(); }, [load]);
  // «Company» у редакторі ЖК відкриває цю компанію одразу у вікні
  useEffect(() => {
    if (!items) return;
    const pick = () => {
      const o = takeCabinetOpen('developer');
      const d = o && items.find((x) => x.id === o.id);
      if (!d) return;
      // «Developer» у редакторі проекту — головна цього застройщика й одразу вікно правки
      setHomeId(d.id);
      setEditing(d);
    };
    pick();
    window.addEventListener('cabinet:open', pick);
    return () => window.removeEventListener('cabinet:open', pick);
  }, [items]);

  if (items === null) return <SkPanel />;

  // ще жодної компанії — форма створення і є вмістом сторінки
  if (!items.length) {
    return (
      <>
        <DeveloperForm dev={null} onSaved={load} />
        {/* ЖК ріелтора можна вбудувати й без профілю компанії */}
        <EmbedSnippets companyIds={[]} />
      </>
    );
  }

  async function togglePin(d: Developer) {
    const was = pins.isPinned(d.id);
    if (!await pins.toggle(d.id)) { toast(t('Could not save')); return; }
    toast(t(was ? 'Unpinned' : 'Pinned to the top'));
    if (was && filter === 'pinned' && pins.pinned.size <= 1) setFilter('all');
  }

  async function removeDev(d: Developer) {
    if (!await ask(t('Delete the {name} page? Projects stay, they just lose the link.', { name: d.name }), { ok: 'Delete', danger: true })) return;
    const res = await fetch(`/api/developers/${d.id}`, { method: 'DELETE' });
    toast(t(res.ok ? 'Company page deleted' : 'Not allowed'));
    if (res.ok) load();
  }

  const home = items.find((d) => d.id === homeId) ?? items.find((d) => pins.isPinned(d.id)) ?? items[0];

  return (
    <>
    <DeveloperHome developers={pins.pinFirst(items, (d) => d.id)} dev={home} onSelect={setHomeId}
      projects={projectsOf(home.id)} unitsOf={unitsOf} freeOf={freeOf} onEdit={() => setEditing(home)} />
    {handing && <HandoverModal dev={handing} onClose={() => { setHanding(null); load(); }} />}
    {editing && (
      <AdminModal title={editing === 'new' ? t('New developer') : t('Edit developer')}
        sub={editing === 'new' ? undefined : editing.name} onClose={() => setEditing(null)}>
        {editing !== 'new' && (
          <CompanyLinks dev={editing} projects={projectsOf(editing.id)} unitsOf={unitsOf}
            onOpenProject={(id) => { setEditing(null); openInCabinet('developments', id); }} />
        )}
        <DeveloperForm modal dev={editing === 'new' ? null : editing}
          onCancel={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />
      </AdminModal>
    )}
    <div className="panel">
      <div className="fgroup__head">
        <h3>{t('My developers')}</h3>
        <button className="btn" onClick={() => setEditing('new')}>{t('+ Another developer')}</button>
      </div>
      <p className="muted small" style={{ margin: '4px 0 14px' }}>
        {t('Company pages of the developers whose projects you sell. To give a page to the developer itself, use Hand over in the ⋯ menu.')}
      </p>
      {items.length > 8 && (
        <div className="co-tools">
          <input className="input" type="search" value={q} onChange={(e) => setQ(e.target.value)}
            placeholder={t('Search {n} developers', { n: items.length })} aria-label={t('Search developers')} />
          <Select className="input co-tools__sort" value={sort} onChange={(e) => setSort(e.target.value as 'name' | 'new')} aria-label={t('Sort')}>
            <option value="name">{t('Name A–Z')}</option>
            <option value="new">{t('Recently added')}</option>
          </Select>
          <div className="crm-tabs co-tabs" role="tablist" aria-label={t('Filter developers')}>
            {(['all', 'pinned', 'verified', 'nologo', 'nocontacts'] as Filter[]).map((f) => {
              const n = f === 'pinned' ? items.filter((d) => pins.isPinned(d.id)).length : items.filter(FILTERS[f]).length;
              if (f !== 'all' && !n && filter !== f) return null;
              return (
                <button key={f} type="button" role="tab" aria-selected={filter === f}
                  className={`crm-tab ${filter === f ? 'is-on' : ''}`} onClick={() => setFilter(f)}>
                  {t(FILTER_LABELS[f])} <span className="crm-tab__n">{n}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
      {shown.length ? (
        <ul className="co-list">
          {pg.rows.map((d) => {
            const site = d.website.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');
            return (
              <li key={d.id} className="co-row">
                <span className="co-row__logo">
                  {d.logo
                    ? <Photo src={d.logo} alt="" sizes="96px" />
                    : <span className="co-row__ini" aria-hidden>{initials(d.name)}</span>}
                </span>
                <div className="co-row__info">
                  <b className="co-row__name">
                    <button type="button" className="co-row__pick" onClick={() => { setHomeId(d.id); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>{d.name}</button>
                    {d.verified && <Icon name="verified" size={15} className="ico ico--verified" />}
                    {pins.isPinned(d.id) && <Icon name="pushpin" size={16} className="pin-mark" aria-label={t('Pinned')} role="img" />}
                  </b>
                  <div className="co-row__meta">
                    {/* що належить компанії — видно одразу в списку */}
                    <span>{t(projectsOf(d.id).length === 1 ? '{n} project' : '{n} projects', { n: fmtNumber(projectsOf(d.id).length) })}</span>
                    <span>{t(unitsOfCompany(d.id) === 1 ? '{n} unit' : '{n} units', { n: fmtNumber(unitsOfCompany(d.id)) })}</span>
                    {site || d.phone
                      ? <>{site && <span>{site}</span>}{d.phone && <span>{d.phone}</span>}</>
                      : <span className="co-row__warn">{t('No contacts yet')}</span>}
                  </div>
                </div>
                <div className="co-row__acts">
                  <RowActions label={t('More actions')} actions={[
                    { label: t('Edit'), icon: 'pencil', onClick: () => setEditing(d) },
                    { label: t('Open page'), icon: 'eye', href: `/developers/${d.slug}`, newTab: true },
                    { label: t(pins.isPinned(d.id) ? 'Unpin' : 'Pin to the top'), icon: 'pushpin', onClick: () => togglePin(d) },
                    ...(!d.verified ? [{ label: t('Get verified'), icon: 'shield', on: verifying === d.id,
                      onClick: () => setVerifying((v) => (v === d.id ? null : d.id)) }] : []),
                    { label: t('Hand over…'), icon: 'link', onClick: () => setHanding(d) },
                    { label: t('Delete'), icon: 'trash', danger: true, onClick: () => removeDev(d) },
                  ]} />
                </div>
                {verifying === d.id && (
                  <VerificationCard compact kind="developer" subjectId={d.id} name={d.name} verified={d.verified} onChanged={load} />
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="co-empty muted">{t('No developers match the search')}</p>
      )}
      {pg.pager}
    </div>
    <EmbedSnippets companyIds={items.map((d) => d.id)} />
    </>
  );
}

/**
 * Що привʼязано до компанії: чипи «N projects · N units · Open page» і її проекти рядками —
 * клік відкриває проект у вкладці Projects (ланцюжок Компанія › Проект › Обʼєкт).
 */
function CompanyLinks({ dev, projects, unitsOf, onOpenProject }: {
  dev: Developer; projects: Development[]; unitsOf: Record<string, number>; onOpenProject: (id: string) => void;
}) {
  const t = useT();
  const units = projects.reduce((n, p) => n + (unitsOf[p.id] ?? 0), 0);
  return (
    <div className="co-ctx">
      <div className="co-links">
        <span className="co-link"><Icon name="crane" size={16} /><b>{fmtNumber(projects.length)}</b> {t(projects.length === 1 ? 'project' : 'projects')}</span>
        <span className="co-link"><Icon name="home" size={16} /><b>{fmtNumber(units)}</b> {t(units === 1 ? 'unit' : 'units')}</span>
        <a className="co-link" href={`/developers/${dev.slug}`} target="_blank" rel="noreferrer"><Icon name="eye" size={16} />{t('Open page')}</a>
      </div>
      {projects.length ? (
        <ul className="co-projects">
          {projects.map((p) => (
            <li key={p.id}>
              <button type="button" className="co-projects__row" onClick={() => onOpenProject(p.id)}>
                <Photo className="thumb" src={p.photos[0]} label="" />
                <span className="co-projects__name"><b>{p.name}</b>
                  <span className="small muted">{[p.neighborhood, t(unitsOf[p.id] === 1 ? '{n} unit' : '{n} units', { n: fmtNumber(unitsOf[p.id] ?? 0) })].filter(Boolean).join(' · ')}</span>
                </span>
                <Icon name="chevron" size={16} />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="small muted co-projects__none">{t('No projects linked yet. Pick this developer when you add or edit a project.')}</p>
      )}
    </div>
  );
}

type Filter = 'all' | 'pinned' | 'verified' | 'nologo' | 'nocontacts';
/** Чого бракує профілю — так видно, кого ще доповнити перед передачею компанії */
const FILTERS: Record<Exclude<Filter, 'pinned'>, (d: Developer) => boolean> = {
  all: () => true,
  verified: (d) => d.verified,
  nologo: (d) => !d.logo,
  nocontacts: (d) => !d.website && !d.phone && !d.email,
};
const FILTER_LABELS: Record<Filter, string> = {
  all: 'All developers', pinned: 'Pinned', verified: 'Verified companies', nologo: 'Without a logo', nocontacts: 'Without contacts',
};

/** Дві літери замість порожньої камери, коли лого ще немає */
function initials(name: string) {
  const w = name.replace(/[^\p{L}\p{N} ]/gu, ' ').split(/\s+/).filter(Boolean);
  return ((w[0]?.[0] ?? '') + (w[1]?.[0] ?? '')).toUpperCase() || '·';
}

export function DeveloperForm({ dev, onCancel, onSaved, modal = false, admin = false }: {
  dev: Developer | null;
  /** у адмінці — ще й рівень сторінки (звичайна / VIP), 0087 */
  admin?: boolean;
  /** усередині AdminModal: без власної панелі й заголовка, кнопки — у футері вікна */
  modal?: boolean;
  onCancel?: () => void;
  onSaved: () => void;
}) {
  const t = useT();
  const [logo, setLogo] = useState<string[]>(dev?.logo ? [dev.logo] : []);
  const [cover, setCover] = useState<string[]>(dev?.cover ? [dev.cover] : []);
  const [leaderPhoto, setLeaderPhoto] = useState<string[]>(dev?.leader?.photo ? [dev.leader.photo] : []);
  const [brand, setBrand] = useState(dev?.brandColor ?? '');
  // колір бренду — лише VIP (0090); статус VIP знає сервер
  const [vip, setVip] = useState<boolean | null>(dev ? null : false);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (!dev) return;
    let live = true;
    fetch(`/api/developers/${dev.id}`).then((r) => r.json()).then((d) => { if (live) setVip(!!d.vip); }).catch(() => { if (live) setVip(false); });
    return () => { live = false; };
  }, [dev]);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setSaving(true);
    const res = await fetch(dev ? `/api/developers/${dev.id}` : '/api/developers', {
      method: dev ? 'PATCH' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...Object.fromEntries([...fd.entries()].filter(([k]) => !k.startsWith('social_') && !k.startsWith('leader_'))),
        logo: logo[0] ?? '', cover: cover[0] ?? '',
        socials: Object.fromEntries(SOCIAL_KEYS.map((k) => [k, String(fd.get(`social_${k}`) ?? '')])),
        leader: { name: String(fd.get('leader_name') ?? ''), role: String(fd.get('leader_role') ?? ''), photo: leaderPhoto[0] ?? '' },
        // не чіпаємо колір, якщо його не можна міняти — тоді тригер не спрацює зайвий раз
        ...(dev && (vip || admin) && brand !== (dev.brandColor ?? '') ? { brandColor: brand } : {}),
      }),
    });
    setSaving(false);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return toast(data.error ?? t('Could not save'));
    toast(t(dev ? 'Company profile saved' : 'Company page created'));
    onSaved();
  }

  const form = (
      <form className="form-grid" onSubmit={submit}>
        <FormFields dev={dev} logo={logo} setLogo={setLogo} cover={cover} setCover={setCover} leaderPhoto={leaderPhoto} setLeaderPhoto={setLeaderPhoto} admin={admin} />
        {dev && <BrandColorField name={dev.name} value={brand} onChange={setBrand} vip={vip} admin={admin} />}
        <div className="field full"><label>{t('How it looks on Google')}</label>
          <FormGooglePreview
            build={(fd, l) => developerSnippet({ slug: dev?.slug ?? '', name: field(fd, 'name', dev?.name ?? '') || t('Your company'), about: field(fd, 'about', dev?.about ?? '') }, l)}
            hint={t('Write at least 70 characters in About to use your own words in Google instead of the standard line.')} /></div>
        {modal ? (
          <div className="full adm-modal__foot">
            {onCancel && <button type="button" className="btn btn--ghost" onClick={onCancel}>{t('Cancel')}</button>}
            <button className="btn btn--primary" disabled={saving}>{t(saving ? 'Saving…' : dev ? 'Save' : 'Create company page')}</button>
          </div>
        ) : (
          <div className="full">
            <button className="btn btn--primary" disabled={saving}>{t(saving ? 'Saving…' : 'Create company page')}</button>
          </div>
        )}
      </form>
  );
  if (modal) return form;
  return (
    <div className="panel">
      <h3 style={{ marginBottom: 4 }}>{t('New developer')}</h3>
      {!dev && (
        <p className="muted small" style={{ marginBottom: 14 }}>
          {t('Building in Honduras? Create your developer page — buyers see your projects, contacts and track record in one place.')}
        </p>
      )}
      {form}
    </div>
  );
}

/**
 * Колір бренду (як у LUN): смуга «Project by» на сторінках ЖК і шапка VIP-сторінки.
 * Готові кольори + свій; превʼю смуги одразу під вибором. Без VIP — поле закрите з посиланням на тариф.
 */
function BrandColorField({ name, value, onChange, vip, admin }: {
  name: string; value: string; onChange: (v: string) => void; vip: boolean | null; admin: boolean;
}) {
  const t = useT();
  const open = admin || vip === true;
  const custom = value && !BRAND_SWATCHES.includes(value);
  return (
    <div className="field full brand-pick">
      <label>{t('Brand colour')}</label>
      {vip === null && !admin ? <span className="tiny muted">…</span> : open ? (
        <>
          <div className="brand-pick__row" role="radiogroup" aria-label={t('Brand colour')}>
            <button type="button" role="radio" aria-checked={!value} title={t('No colour')} aria-label={t('No colour')}
              className={`brand-pick__sw brand-pick__sw--none${!value ? ' is-on' : ''}`} onClick={() => onChange('')} />
            {BRAND_SWATCHES.map((c) => (
              <button key={c} type="button" role="radio" aria-checked={value === c} title={c} aria-label={c}
                className={`brand-pick__sw${value === c ? ' is-on' : ''}`} style={{ background: c }} onClick={() => onChange(c)} />
            ))}
          </div>
          {/* свій колір: повний вибір кольору або hex-код руками */}
          <div className="brand-pick__own">
            <label className={`brand-pick__sw brand-pick__sw--custom${custom ? ' is-on' : ''}`} title={t('Pick any colour')}
              style={custom ? { background: value } : undefined}>
              {!custom && <Icon name="plus" size={16} />}
              <input type="color" aria-label={t('Pick any colour')} value={value || '#c62828'}
                onChange={(e) => onChange(cleanBrandColor(e.target.value))} />
            </label>
            <span className="small">{t('Your own colour')}</span>
            <input key={value} className="input input--sm brand-pick__hex" defaultValue={value} placeholder="#c62828" maxLength={7}
              aria-label={t('Colour code')} spellCheck={false}
              onBlur={(e) => { const c = cleanBrandColor(e.target.value); if (c || !e.target.value.trim()) onChange(c); else e.target.value = value; }}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); (e.target as HTMLInputElement).blur(); } }} />
          </div>
          {value && (
            <div className="brand-pick__preview" style={brandVars(value)} aria-hidden>
              <span>{t('Project by')}</span> <b>{name}</b>
            </div>
          )}
          <span className="tiny muted">
            {t(admin && !vip ? 'Shown only while the page is VIP.' : 'Fills the “Project by” strip on your project pages; dark colours also fill the top of your company page when it has no cover photo. Text turns white or black to stay readable.')}
          </span>
        </>
      ) : (
        <span className="tiny muted">
          {t('Pick a brand colour for your project pages on Proyecto Pro and Hogarli Ventas.')}{' '}
          <button type="button" className="link-under" onClick={() => goCabinetTab('plan')}>{t('See plans')}</button>
        </span>
      )}
    </div>
  );
}

const SOCIAL_FIELDS: Record<(typeof SOCIAL_KEYS)[number], [string, string]> = {
  facebook: ['Facebook', 'facebook.com/yourcompany'],
  instagram: ['Instagram', 'instagram.com/yourcompany'],
  tiktok: ['TikTok', 'tiktok.com/@yourcompany'],
  youtube: ['YouTube', 'youtube.com/@yourcompany'],
  linkedin: ['LinkedIn', 'linkedin.com/company/yourcompany'],
  telegram: ['Telegram', '@yourchannel'],
};

function FormFields({ dev, logo, setLogo, cover, setCover, leaderPhoto, setLeaderPhoto, admin }: {
  dev: Developer | null; logo: string[]; setLogo: (v: string[]) => void;
  cover: string[]; setCover: (v: string[]) => void;
  leaderPhoto: string[]; setLeaderPhoto: (v: string[]) => void; admin: boolean;
}) {
  const t = useT();
  return (
    <>
        <div className="field full"><label>{t('Company name')}</label>
          <input className="input" name="name" required maxLength={120} defaultValue={dev?.name} placeholder={t('Darien Village Development')} /></div>
        <div className="field full"><label>{t('Logo')}</label>
          <PhotoUploader value={logo} onChange={(v) => setLogo(v.slice(-1))} max={1} /></div>
        <div className="field"><label>{t('Website')}</label>
          <input className="input" name="website" defaultValue={dev?.website} placeholder="example.com" /></div>
        <div className="field"><label>{t('Founded')}</label>
          <input className="input" name="founded" type="number" min={1900} max={2100} defaultValue={dev?.founded ?? ''} placeholder="2015" /></div>
        <div className="field"><label>{t('Phone')}</label>
          <PhoneInput name="phone" defaultValue={dev?.phone} /></div>
        <div className="field"><label>{t('Email')}</label>
          <input className="input" name="email" type="email" maxLength={120} defaultValue={dev?.email} /></div>
        <div className="field full"><label>{t('About the company')}</label>
          <textarea className="input" name="about" maxLength={4000} defaultValue={dev?.about}
            placeholder={t('Projects delivered, construction standards, warranty…')} /></div>
        <div className="field full"><label>{t('Tagline')}</label>
          <input className="input" name="tagline" maxLength={80} defaultValue={dev?.tagline}
            placeholder={t('Homes built to last on the Bay Islands')} /></div>
        <div className="field full"><label>{t('Cover photo')}</label>
          <PhotoUploader value={cover} onChange={(v) => setCover(v.slice(-1))} max={1} />
          <span className="tiny muted">{t('Shown behind your logo at the top of the company page on Proyecto Pro.')}</span></div>
        <div className="field"><label>{t('Company leader')}</label>
          <input className="input" name="leader_name" maxLength={80} defaultValue={dev?.leader?.name} placeholder={t('Full name')} /></div>
        <div className="field"><label>{t('Position')}</label>
          <input className="input" name="leader_role" maxLength={80} defaultValue={dev?.leader?.role} placeholder={t('CEO')} /></div>
        <div className="field full"><label>{t('Leader photo')}</label>
          <PhotoUploader value={leaderPhoto} onChange={(v) => setLeaderPhoto(v.slice(-1))} max={1} />
          <span className="tiny muted">{t('Shown with your logo and story on the company page on Proyecto Pro.')}</span></div>
        {SOCIAL_KEYS.map((k) => (
          <div key={k} className="field"><label>{SOCIAL_FIELDS[k][0]}</label>
            <input className="input" name={`social_${k}`} maxLength={300} defaultValue={dev?.socials?.[k] ?? ''} placeholder={SOCIAL_FIELDS[k][1]} /></div>
        ))}
        {admin && (
          <div className="field full"><label>{t('Company page')}</label>
            <Select className="input" name="pageTier" defaultValue={dev?.pageTier ?? 'auto'}>
              <option value="auto">{t('By plan: VIP on Proyecto Pro and Hogarli Ventas')}</option>
              <option value="vip">{t('Always VIP')}</option>
              <option value="basic">{t('Always basic')}</option>
            </Select></div>
        )}
    </>
  );
}
