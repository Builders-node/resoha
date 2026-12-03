'use client';
import { useState } from 'react';
import Icon from './Icon';
import { useT } from './LangProvider';
import { RESIDENT_GUIDES } from '@/lib/content/residentGuides';
import type { DevGuide, Development, GuideAmenity, GuideLink } from '@/lib/types';

const AMENITY_ICONS = ['headset', 'wallet', 'drop', 'heater', 'sun', 'wifi', 'car', 'bolt', 'shield', 'paw', 'elevator', 'star'];
const LINK_ICONS = ['camera', 'chat', 'facebook', 'globe', 'island', 'phone', 'link'];

const blankAmenity = (): GuideAmenity => ({ icon: 'star', name: '', level: '', hours: '', note: '' });
const blankLink = (): GuideLink => ({ icon: 'link', label: '', value: '', href: '' });

/** Що вже є: заповнене в редакторі, інакше гід із коду (Duna Tower) — щоб не починати з нуля */
function startFrom(dev: Development): DevGuide {
  const g = dev.guide ?? RESIDENT_GUIDES[dev.slug];
  return g
    ? { lead: g.lead, amenities: g.amenities.map((a) => ({ ...a })), community: g.community.map((c) => ({ ...c })), health: [...g.health] }
    : { lead: '', amenities: [], community: [], health: [] };
}

/**
 * Редактор ЖК → «Resident guide»: що є в будинку і коли працює, спільнота й новини, здоровʼя.
 * Заповнено хоч щось — на сторінці ЖК зʼявляється вкладка «Resident guide»; усе порожнє — вкладки немає.
 */
export default function GuideEditor({ dev, patch }: {
  dev: Development;
  patch: (fields: Record<string, unknown>, done?: string) => Promise<boolean>;
}) {
  const t = useT();
  const [g, setG] = useState<DevGuide>(() => startFrom(dev));
  const [saving, setSaving] = useState(false);

  const setAmenity = (i: number, p: Partial<GuideAmenity>) =>
    setG((x) => ({ ...x, amenities: x.amenities.map((a, j) => (j === i ? { ...a, ...p } : a)) }));
  const setLink = (i: number, p: Partial<GuideLink>) =>
    setG((x) => ({ ...x, community: x.community.map((c, j) => (j === i ? { ...c, ...p } : c)) }));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    await patch({ guide: g }, t('Resident guide saved'));
    setSaving(false);
  }

  return (
    <form className="dsecs guide-ed" aria-label={t('Resident guide')} onSubmit={save}>
      <Sec title={t('Intro')} note={t('The first lines of the Resident guide tab.')}>
        <textarea className="input" value={g.lead} maxLength={1200} aria-label={t('Intro')}
          placeholder={t('What owners, residents and guests use every day, and how to reach the team.')}
          onChange={(e) => setG({ ...g, lead: e.target.value })} />
      </Sec>

      <Sec title={t('In the building')} note={t('Front desk, pool, gym, store: with the floor and opening hours.')}
        action={<button type="button" className="btn btn--sm" onClick={() => setG({ ...g, amenities: [...g.amenities, blankAmenity()] })}>
          <Icon name="plus" size={16} /> {t('Add amenity')}</button>}>
        {g.amenities.map((a, i) => (
          <div key={i} className="guide-ed__card">
            <div className="form-grid">
              <div className="field"><label>{t('Name')}</label>
                <input className="input" value={a.name} maxLength={80} placeholder={t('Infinity pool')} onChange={(e) => setAmenity(i, { name: e.target.value })} /></div>
              <div className="field"><label>{t('Icon')}</label>
                <IconPick value={a.icon} options={AMENITY_ICONS} onChange={(icon) => setAmenity(i, { icon })} /></div>
              <div className="field"><label>{t('Floor or place')}</label>
                <input className="input" value={a.level ?? ''} maxLength={40} placeholder={t('Level 8')} onChange={(e) => setAmenity(i, { level: e.target.value })} /></div>
              <div className="field"><label>{t('Hours')}</label>
                <input className="input" value={a.hours} maxLength={80} placeholder={t('Open 24/7')} onChange={(e) => setAmenity(i, { hours: e.target.value })} /></div>
              <div className="field full"><label>{t('Note')}</label>
                <input className="input" value={a.note ?? ''} maxLength={240} placeholder={t('Optional: how to book, how to pay…')} onChange={(e) => setAmenity(i, { note: e.target.value })} /></div>
            </div>
            <button type="button" className="btn btn--sm btn--ghost btn--icon guide-ed__rm" title={t('Remove')} aria-label={t('Remove')}
              onClick={() => setG({ ...g, amenities: g.amenities.filter((_, j) => j !== i) })}><Icon name="trash" size={16} /></button>
          </div>
        ))}
      </Sec>

      <Sec title={t('Community and news')} note={t('Instagram, residents’ chat, the building’s website.')}
        action={<button type="button" className="btn btn--sm" onClick={() => setG({ ...g, community: [...g.community, blankLink()] })}>
          <Icon name="plus" size={16} /> {t('Add link')}</button>}>
        {g.community.map((c, i) => (
          <div key={i} className="guide-ed__card">
            <div className="form-grid">
              <div className="field"><label>{t('What it is')}</label>
                <input className="input" value={c.label} maxLength={120} placeholder="Instagram" onChange={(e) => setLink(i, { label: e.target.value })} /></div>
              <div className="field"><label>{t('Icon')}</label>
                <IconPick value={c.icon} options={LINK_ICONS} onChange={(icon) => setLink(i, { icon })} /></div>
              <div className="field"><label>{t('Shown as')}</label>
                <input className="input" value={c.value} maxLength={120} placeholder="@dunaresidences" onChange={(e) => setLink(i, { value: e.target.value })} /></div>
              <div className="field"><label>{t('Link')}</label>
                <input className="input" value={c.href} maxLength={300} placeholder="instagram.com/dunaresidences" onChange={(e) => setLink(i, { href: e.target.value })} /></div>
            </div>
            <button type="button" className="btn btn--sm btn--ghost btn--icon guide-ed__rm" title={t('Remove')} aria-label={t('Remove')}
              onClick={() => setG({ ...g, community: g.community.filter((_, j) => j !== i) })}><Icon name="trash" size={16} /></button>
          </div>
        ))}
      </Sec>

      <Sec title={t('Health and emergencies')} note={t('One line per tip: nearest clinic, emergency number…')}>
        <textarea className="input" value={g.health.join('\n')} aria-label={t('Health and emergencies')}
          onChange={(e) => setG({ ...g, health: e.target.value.split('\n') })} />
      </Sec>

      <div className="adm-modal__foot dev-mgr__foot">
        <span className="small muted dev-mgr__hint">{t('Shown on the Resident guide tab of the project page. Leave everything empty to hide the tab.')}</span>
        <button className="btn btn--primary" disabled={saving}>{t(saving ? 'Saving…' : 'Save')}</button>
      </div>
    </form>
  );
}

/** Сіра плашка розділу, як інші розділи редактора ЖК (DESIGN.md §0.2) */
function Sec({ title, note, action, children }: { title: string; note?: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="dsec">
      <div className="dsec__head">
        <div><h4>{title}</h4>{note && <p className="small muted">{note}</p>}</div>
        {action}
      </div>
      {children}
    </section>
  );
}

/** Маленький вибір іконки: ряд кнопок, вибрана — чорна (DESIGN.md §0.3) */
function IconPick({ value, options, onChange }: { value: string; options: string[]; onChange: (v: string) => void }) {
  return (
    <div className="guide-ed__icons" role="radiogroup">
      {options.map((o) => (
        <button key={o} type="button" role="radio" aria-checked={value === o} aria-label={o} title={o}
          className={`guide-ed__ico ${value === o ? 'is-on' : ''}`} onClick={() => onChange(o)}>
          <Icon name={o} size={16} />
        </button>
      ))}
    </div>
  );
}
