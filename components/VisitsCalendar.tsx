'use client';
import { useT } from './LangProvider';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import Icon from './Icon';
import { toast } from './Toaster';
import type { TeamVisit } from '@/lib/visitBookings';
import {
  SALES_TZ, VISIT_STATUS_LABEL, WEEKDAYS, addDays, contactPrefShort, officeDayOf, officeToday, weekdayOf, type VisitStatus,
} from '@/lib/visits';
import { SkRows } from './Skeleton';
import { ask } from './Confirm';
import { formatPhone, telLink } from '@/lib/phone';

const STATUS_PILL: Record<VisitStatus, string> = {
  booked: 'pill--info', attended: 'pill--on', no_show: 'pill--warn', cancelled: 'pill--off',
};

const timeOf = (iso: string) => new Intl.DateTimeFormat('en-GB', {
  timeZone: SALES_TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
}).format(new Date(iso));
const dayTitle = (d: string) => new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric' })
  .format(new Date(`${d}T12:00:00Z`));

const monthTitle = (d: string) => new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'long', year: 'numeric' })
  .format(new Date(`${d}T12:00:00Z`));
const firstOfMonth = (d: string) => `${d.slice(0, 8)}01`;
const addMonths = (d: string, n: number) => {
  const x = new Date(`${firstOfMonth(d)}T12:00:00Z`);
  x.setUTCMonth(x.getUTCMonth() + n);
  return x.toISOString().slice(0, 10);
};
const mondayOf = (d: string) => addDays(d, -weekdayOf(d));

type View = 'week' | 'month';

/**
 * Календар візитів відділу продажів на тиждень або місяць: хто й коли прийде, на який ЖК, до кого.
 * Ріелтор бачить свої візити, роль «Leads only», менеджер і власник — усієї команди (RLS заявок).
 * Тут же відмітка «прийшов / не прийшов» і скасування (покупцю піде лист).
 */
export default function VisitsCalendar({ meId }: { meId: string }) {
  const t = useT();
  const today = officeToday();
  const [view, setView] = useState<View>('week');
  // курсор: понеділок тижня або будь-який день місяця
  const [cursor, setCursor] = useState(() => mondayOf(today));
  const [items, setItems] = useState<TeamVisit[] | null>(null);
  const [showCancelled, setShowCancelled] = useState(false);
  // «вже минув» рахуємо від моменту завантаження списку
  const [now, setNow] = useState(0);

  // місяць — повні тижні від понеділка до неділі (до 42 днів, API дає до 62)
  const month = firstOfMonth(cursor);
  const nextMonth = addMonths(month, 1);
  const from = view === 'week' ? cursor : mondayOf(month);
  const to = view === 'week' ? addDays(cursor, 7) : addDays(mondayOf(addDays(nextMonth, -1)), 7);

  const load = useCallback(() => {
    setItems(null);
    fetch(`/api/visits?from=${from}&to=${to}`).then((r) => r.json()).catch(() => ({}))
      .then((d) => { setItems(d.items ?? []); setNow(Date.now()); });
  }, [from, to]);
  useEffect(() => { load(); }, [load]);

  async function setStatus(v: TeamVisit, status: VisitStatus) {
    if (status === 'cancelled' && !await ask(`${t('Cancel the visit of {name}?', { name: v.name })} ${v.email ? t('They get an email about it.') : ''}`)) return;
    const res = await fetch(`/api/visits/${v.id}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status }),
    });
    const d = await res.json().catch(() => ({}));
    toast(res.ok ? t('Marked as {status}', { status: t(VISIT_STATUS_LABEL[status]).toLowerCase() }) : d.error ?? t('Not allowed'));
    load();
  }

  const span = Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86400e3);
  const days = Array.from({ length: span }, (_, i) => addDays(from, i));
  const inRange = (d: string) => (view === 'week' ? days.includes(d) : d >= month && d < nextMonth);
  const visible = (items ?? []).filter((v) => showCancelled || v.status !== 'cancelled');
  const byDay = (d: string) => visible.filter((v) => officeDayOf(new Date(v.visitAt)) === d);
  const count = (s: VisitStatus) => (items ?? []).filter((v) => v.status === s && inRange(officeDayOf(new Date(v.visitAt)))).length;
  const past = (v: TeamVisit) => Date.parse(v.visitAt) < now;

  const step = (n: number) => setCursor(view === 'week' ? addDays(cursor, 7 * n) : addMonths(cursor, n));
  const isCurrent = view === 'week' ? days.includes(today) : month === firstOfMonth(today);
  const switchView = (v: View) => {
    if (v === view) return;
    setView(v);
    setCursor(v === 'week' ? mondayOf(month === firstOfMonth(today) ? today : month) : firstOfMonth(cursor));
  };

  return (
    <div className="panel vteam">
      <div className="vteam__head">
        <h3>{t('Visits and viewings')}</h3>
        <div className="crm-tabs" role="tablist" aria-label={t('Calendar view')}>
          {(['week', 'month'] as const).map((v) => (
            <button key={v} type="button" role="tab" aria-selected={view === v} className={`crm-tab${view === v ? ' is-on' : ''}`}
              onClick={() => switchView(v)}>{t(v === 'week' ? 'Week' : 'Month')}</button>
          ))}
        </div>
      </div>
      <div className="vteam__bar">
        <div className="vteam__nav">
          <button type="button" className="btn btn--sm btn--icon" onClick={() => step(-1)}
            aria-label={t(view === 'week' ? 'Previous week' : 'Previous month')} title={t(view === 'week' ? 'Previous week' : 'Previous month')}>
            <Icon name="arrowLeft" size={16} />
          </button>
          <button type="button" className="btn btn--sm btn--icon" onClick={() => step(1)}
            aria-label={t(view === 'week' ? 'Next week' : 'Next month')} title={t(view === 'week' ? 'Next week' : 'Next month')}>
            <Icon name="arrowRight" size={16} />
          </button>
          <b className="vteam__range">{view === 'week' ? `${dayTitle(days[0])} – ${dayTitle(days[6])}` : monthTitle(month)}</b>
          {!isCurrent && (
            <button type="button" className="btn btn--sm" onClick={() => setCursor(view === 'week' ? mondayOf(today) : firstOfMonth(today))}>
              {t('Today')}
            </button>
          )}
        </div>
        <span className="small muted vteam__stats">
          {t('{n} booked', { n: count('booked') })} · {t('{n} attended', { n: count('attended') })} · {t('{n} no-show', { n: count('no_show') })} · {t('{n} cancelled', { n: count('cancelled') })}
        </span>
        <label className="vteam__toggle small">
          <button type="button" role="switch" aria-checked={showCancelled} className={`switch switch--sm${showCancelled ? ' is-on' : ''}`}
            onClick={() => setShowCancelled(!showCancelled)} />
          {t('Show cancelled')}
        </label>
      </div>

      {items === null ? <SkRows n={3} title={false} /> : view === 'month' ? (
        <div className="vmon" role="grid" aria-label={monthTitle(month)}>
          {WEEKDAYS.map((w) => <span key={w} className="vmon__wd">{t(w)}</span>)}
          {days.map((d) => {
            const list = byDay(d);
            const out = d < month || d >= nextMonth;
            return (
              <button key={d} type="button" className={`vmon__day${out ? ' is-out' : ''}${d === today ? ' is-today' : ''}${list.length ? ' has-visits' : ''}`}
                onClick={() => { setView('week'); setCursor(mondayOf(d)); }}
                aria-label={`${dayTitle(d)}: ${list.length ? t('{n} visits', { n: list.length }) : t('No visits')}`}>
                <span className="vmon__n">{Number(d.slice(8))}</span>
                {list.slice(0, 3).map((v) => (
                  <span key={v.id} className={`vmon__ev is-${v.status}`}><b>{timeOf(v.visitAt)}</b> {v.name}</span>
                ))}
                {list.length > 3 && <span className="vmon__more">{t('+{n} more', { n: list.length - 3 })}</span>}
                {list.length > 0 && <span className="vmon__dot">{list.length}</span>}
              </button>
            );
          })}
        </div>
      ) : (
        <div className="vteam__week">
          {days.map((d, i) => {
            const list = byDay(d);
            return (
              <section key={d} className={`vteam__day${d === today ? ' is-today' : ''}${list.length ? '' : ' is-empty'}`}>
                <h4>{t(WEEKDAYS[i])} <span className="vteam__n">{Number(d.slice(8))}</span></h4>
                {list.length === 0 && <span className="small muted">{t('No visits')}</span>}
                {list.map((v) => (
                  <article key={v.id} className={`vteam__visit is-${v.status}`}>
                    <div className="vteam__time">
                      <b>{timeOf(v.visitAt)}</b>
                      <span className={`pill ${STATUS_PILL[v.status]}`}>{t(VISIT_STATUS_LABEL[v.status])}</span>
                    </div>
                    <div className="vteam__who">
                      <b>{v.name}</b>
                      {v.phone && <a href={telLink(v.phone)} className="small"> {formatPhone(v.phone)}</a>}
                    </div>
                    <div className="tiny muted">
                      {v.developmentSlug
                        ? <Link href={`/developments/${v.developmentSlug}`}>{v.developmentName}</Link>
                        : <Link href={`/listings/${v.listingId}`}>{v.listingTitle || 'the listing'}</Link>}
                      {v.agentId !== meId && v.agentName && ` · ${v.agentName}`}
                      {v.contactVia && ` · ${t('prefers {via}', { via: t(contactPrefShort(v.contactVia)) })}`}
                      {v.status === 'cancelled' && v.cancelledBy && ` · ${t(v.cancelledBy === 'buyer' ? 'by the buyer' : 'by the team')}`}
                    </div>
                    {v.interests.length > 0 && <div className="tiny muted">{v.interests.join(', ')}</div>}
                    <div className="vteam__acts">
                      {v.status === 'booked' && past(v) && (
                        <>
                          <button className="btn btn--sm" onClick={() => setStatus(v, 'attended')}>{t('Came')}</button>
                          <button className="btn btn--sm btn--ghost" onClick={() => setStatus(v, 'no_show')}>{t('No-show')}</button>
                        </>
                      )}
                      {v.status === 'booked' && !past(v) && (
                        <button className="btn btn--sm btn--ghost" onClick={() => setStatus(v, 'cancelled')}>{t('Cancel')}</button>
                      )}
                      {v.status !== 'booked' && (
                        <button className="btn btn--sm btn--ghost" onClick={() => setStatus(v, 'booked')}>{t('Undo')}</button>
                      )}
                    </div>
                  </article>
                ))}
              </section>
            );
          })}
        </div>
      )}
      <p className="small muted vteam__note">
        {t('Roatán time. Buyers get reminders 24 hours and 1 hour before the visit, with a link to move or cancel it. You get the same reminders.')}
      </p>
    </div>
  );
}
