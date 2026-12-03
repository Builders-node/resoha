'use client';
import { useState } from 'react';
import Icon from './Icon';
import { toast } from './Toaster';
import { officeToday } from '@/lib/visits';
import type { Development } from '@/lib/types';
import { useT } from './LangProvider';

/**
 * Запис на візит: скільки людей приймає відділ продажів в один слот і в які дні він зачинений
 * (свята, вихідні дні офісу). Зберігається окремо від решти полів ЖК (див. /visit-settings),
 * але в редакторі — однією кнопкою «Save» з розділом «Location & contacts».
 */
export function useVisitFields(dev: Development) {
  const t = useT();
  const today = officeToday();
  const [capacity, setCapacity] = useState(dev.visitCapacity || 1);
  const [days, setDays] = useState<string[]>(() => (dev.blackoutDates ?? []).filter((d) => d >= today));
  const [pick, setPick] = useState('');

  function add() {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(pick) || pick < today) return toast(t('Pick a date from today on'));
    setDays((v) => [...new Set([...v, pick])].sort());
    setPick('');
  }

  /** Зберегти; повертає збережене або null (тост з помилкою вже показано) */
  async function save(devId: string): Promise<{ capacity: number; blackout: string[] } | null> {
    const res = await fetch(`/api/developments/${devId}/visit-settings`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ capacity, blackout: days }),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) { toast(d.error ?? t('Could not save')); return null; }
    return { capacity: d.capacity, blackout: d.blackout };
  }

  const fmt = (d: string) => new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })
    .format(new Date(`${d}T12:00:00Z`));

  const fields = (
    <div className="form-grid">
      <div className="field"><label>{t('Visits per 30-minute slot')}</label>
        <span className="calc__inline">
          <input className="input" type="number" min={1} max={20} value={capacity}
            onChange={(e) => setCapacity(Math.min(20, Math.max(1, Number(e.target.value) || 1)))} />
          <span className="muted">{t('buyers')}</span>
        </span>
        <span className="tiny muted">{t('A slot disappears from the booking calendar once it is full.')}</span></div>
      <div className="field"><label>{t('Closed on (holidays)')}</label>
        <div className="vsettings__pick">
          <input className="input" type="date" min={today} value={pick} onChange={(e) => setPick(e.target.value)}
            aria-label={t('Closed on (holidays)')} />
          <button type="button" className="btn" onClick={add} disabled={!pick}><Icon name="plus" size={18} /> {t('Add day')}</button>
        </div>
        {days.length > 0 ? (
          <div className="vsettings__days">
            {days.map((d) => (
              <span key={d} className="fchip">{fmt(d)}
                <button type="button" aria-label={t('Remove {d}', { d })} onClick={() => setDays((v) => v.filter((x) => x !== d))}>
                  <Icon name="close" size={16} />
                </button>
              </span>
            ))}
          </div>
        ) : <span className="tiny muted">{t('No closed days. Booked visits on a day you close stay in your calendar.')}</span>}
      </div>
    </div>
  );

  return { fields, save };
}
