'use client';
import { useEffect, useState } from 'react';
import { toast } from './Toaster';
import AdminModal from './AdminModal';
import Icon from './Icon';
import { useT } from './LangProvider';
import { WEEKDAYS, type WeekSchedule } from '@/lib/visits';
import { DEFAULT_VIEWING_SCHEDULE } from '@/lib/viewings';
import Select from './Select';

/** Години кроком 30 хв (06:00–22:00) + поточне значення, якщо воно поза цим проміжком */
const SLOTS = Array.from({ length: 33 }, (_, i) => `${String(6 + Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`);
export const slotOptions = (cur: string) => (SLOTS.includes(cur) ? SLOTS : [...SLOTS, cur].sort());

type DayRow = { on: boolean; open: string; close: string };
const toRows = (w: WeekSchedule): DayRow[] => WEEKDAYS.map((_, i) => {
  const d = w[i];
  return d ? { on: true, ...d } : { on: false, open: '09:00', close: '17:00' };
});

/**
 * Години показів ріелтора (0069): у ці години покупці записуються на перегляд вторинки
 * прямо з картки оголошення. Без налаштувань — пн–сб 9:00–17:00; можна вимкнути зовсім.
 */
export default function ViewingHoursSettings() {
  const t = useT();
  const [week, setWeek] = useState<DayRow[] | null>(null);
  const [enabled, setEnabled] = useState(true);
  const [custom, setCustom] = useState(false);
  const [saving, setSaving] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    fetch('/api/profile/viewing-hours', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        setWeek(toRows(d?.schedule ?? DEFAULT_VIEWING_SCHEDULE));
        setEnabled(d?.enabled !== false);
        setCustom(Boolean(d?.custom));
      })
      .catch(() => setWeek(toRows(DEFAULT_VIEWING_SCHEDULE)));
  }, []);

  if (!week) return null;
  const setDay = (i: number, v: Partial<DayRow>) => setWeek((w) => w!.map((d, j) => (j === i ? { ...d, ...v } : d)));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const bad = week!.findIndex((d) => d.on && d.close <= d.open);
    if (bad >= 0) return toast(`${t(WEEKDAYS[bad])}: ${t('closing time must be after opening time')}`);
    // жодного робочого дня — це «вимкнути запис», а не «типові години»
    const on = enabled && week!.some((d) => d.on);
    setSaving(true);
    const res = await fetch('/api/profile/viewing-hours', {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled: on, schedule: week!.map((d) => (d.on ? { open: d.open, close: d.close } : null)) }),
    });
    const d = await res.json().catch(() => ({}));
    setSaving(false);
    if (!res.ok) return toast(t(d.error ?? 'Could not save'));
    setEnabled(d.enabled !== false);
    setCustom(Boolean(d.custom));
    toast(t('Viewing hours saved'));
    setOpen(false);
  }

  // коротко: «Mon–Sat 9:00–17:00» або по днях, якщо години різні; редагування — у модалці (DESIGN.md §13)
  const summary = (() => {
    if (!enabled || !week.some((d) => d.on)) return t('Online booking is off');
    const groups: { from: number; to: number; open: string; close: string }[] = [];
    week.forEach((d, i) => {
      if (!d.on) return;
      const g = groups[groups.length - 1];
      if (g && g.to === i - 1 && g.open === d.open && g.close === d.close) g.to = i;
      else groups.push({ from: i, to: i, open: d.open, close: d.close });
    });
    return groups.map((g) => `${t(WEEKDAYS[g.from])}${g.to > g.from ? `–${t(WEEKDAYS[g.to])}` : ''} ${g.open}–${g.close}`).join(' · ');
  })();

  return (
    <>
      <div className="panel vh-sum">
        <span className="vh-sum__ico"><Icon name="calendar" size={20} /></span>
        <div className="vh-sum__txt">
          <b>{t('Viewing hours')}</b>
          <span className="small muted">{summary}{!custom && enabled ? ` · ${t('default')}` : ''}</span>
        </div>
        <button type="button" className="btn btn--sm" onClick={() => setOpen(true)}>{t('Edit')}</button>
      </div>
      {open && (
        <AdminModal title={t('Viewing hours')} onClose={() => setOpen(false)}>
          <form onSubmit={save} className="vh">
            <p className="small muted vh__lead">
              {t('Buyers pick a free 30-minute slot for a viewing right on your resale listings. You get the booking as an enquiry and by email or Telegram; the buyer gets a calendar invite and reminders.')}
            </p>
            <div className="switch-row vh__master">
              <span className="switch-row__label">
                {t('Let buyers book viewings online')}
                <span className="small muted">
                  {!custom && enabled ? t('You have not set your own hours yet, so buyers see Mon–Sat 9:00–17:00.') : t('Honduras time')}
                </span>
              </span>
              <button type="button" role="switch" aria-checked={enabled} aria-label={t('Let buyers book viewings online')}
                className={`switch${enabled ? ' is-on' : ''}`} onClick={() => setEnabled(!enabled)} />
            </div>
            {enabled && (
              <div className="vh__days">
                {week.map((d, i) => (
                  <div key={WEEKDAYS[i]} className={`vh__day${d.on ? '' : ' is-off'}`}>
                    <button type="button" role="switch" aria-checked={d.on} aria-label={t(WEEKDAYS[i])}
                      className={`switch${d.on ? ' is-on' : ''}`} onClick={() => setDay(i, { on: !d.on })} />
                    <b className="vh__name">{t(WEEKDAYS[i])}</b>
                    {d.on ? (
                      <span className="vh__time">
                        <Select className="input input--sm" value={d.open} onChange={(e) => setDay(i, { open: e.target.value })}
                          aria-label={`${t(WEEKDAYS[i])} ${t('from')}`}>
                          {slotOptions(d.open).map((v) => <option key={v} value={v}>{v}</option>)}
                        </Select>
                        <span className="muted">–</span>
                        <Select className="input input--sm" value={d.close} onChange={(e) => setDay(i, { close: e.target.value })}
                          aria-label={`${t(WEEKDAYS[i])} ${t('to')}`}>
                          {slotOptions(d.close).map((v) => <option key={v} value={v}>{v}</option>)}
                        </Select>
                      </span>
                    ) : <span className="small muted vh__time">{t('Closed')}</span>}
                  </div>
                ))}
              </div>
            )}
            <p className="small muted vh__note">
              {t('Honduras time. A slot you are already booked for, on any of your listings, disappears for other buyers.')}
            </p>
            <div className="adm-modal__foot">
              <button type="button" className="btn btn--ghost" onClick={() => setOpen(false)}>{t('Cancel')}</button>
              <button className="btn btn--primary" disabled={saving}>{saving ? t('Saving…') : t('Save')}</button>
            </div>
          </form>
        </AdminModal>
      )}
    </>
  );
}
