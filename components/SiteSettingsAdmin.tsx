'use client';
import { useEffect, useState } from 'react';
import { toast } from './Toaster';
import type { SiteSettings } from '@/lib/types';
import { SkRows } from './Skeleton';
import { ADMIN_CATEGORIES, SITE_CATEGORIES } from '@/lib/notifyCategories';

type Flag = 'showPurchaseCosts' | 'showFinancing';
const ROWS: { key: Flag; label: string; hint: string }[] = [
  { key: 'showPurchaseCosts', label: 'Purchase costs', hint: 'Transfer tax, legal and registration estimate on sale listings.' },
  { key: 'showFinancing', label: 'Financing calculator', hint: 'Loan, owner financing and cash monthly payment on sale listings.' },
];

/** Перемикачі сайту: діють одразу на всі оголошення, без релізу. */
export default function SiteSettingsAdmin() {
  const [s, setS] = useState<SiteSettings | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch('/api/admin/settings').then((r) => r.json()).then((d) => d.settings && setS(d.settings)).catch(() => {});
  }, []);

  const flip = async (key: Flag) => {
    if (!s || busy) return;
    const next = !s[key];
    setBusy(true);
    setS({ ...s, [key]: next });
    try {
      const r = await fetch('/api/admin/settings', {
        method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ [key]: next }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || 'Could not save');
      setS(d.settings);
      toast(next ? 'Shown on listings' : 'Hidden on listings');
    } catch (e) {
      setS({ ...s, [key]: !next });
      toast((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  // види листів для всього сайту: вимкнене лежить у notifyOff
  const flipEmail = async (key: string) => {
    if (!s || busy) return;
    const off = s.notifyOff.includes(key);
    const next = off ? s.notifyOff.filter((k) => k !== key) : [...s.notifyOff, key];
    setBusy(true);
    const prev = s;
    setS({ ...s, notifyOff: next });
    try {
      const r = await fetch('/api/admin/settings', {
        method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ notifyOff: next }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || 'Could not save');
      setS(d.settings);
      toast(off ? 'Emails turned back on for everyone' : 'Emails turned off for everyone');
    } catch (e) {
      setS(prev);
      toast((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const adminKeys = new Set<string>(ADMIN_CATEGORIES.map((c) => c.key));
  const emailRow = (c: (typeof SITE_CATEGORIES)[number]) => {
    const on = !!s && !s.notifyOff.includes(c.key);
    return (
      <div className="switch-row" key={c.key}>
        <span className="switch-row__label">{c.label}<br /><span className="muted small">{c.hint}</span></span>
        <button className={`switch ${on ? 'is-on' : ''}`} disabled={busy} onClick={() => flipEmail(c.key)}
          aria-label={c.label} aria-pressed={on} />
      </div>
    );
  };

  return (
    <>
    <div className="panel" id="emails">
      <h3 style={{ marginBottom: 4 }}>Emails the site sends</h3>
      <p className="muted small" style={{ marginBottom: 12 }}>
        Turn a kind of notification off for everyone at once — email, Telegram and WhatsApp. Each person can still turn
        the rest off for themselves in Profile → Notifications. Sign-in emails, invites and codes always go out.
      </p>
      {!s ? <SkRows n={6} title={false} /> : (
        <>
          <h4 className="notify-group">For buyers and realtors</h4>
          {SITE_CATEGORIES.filter((c) => !adminKeys.has(c.key)).map(emailRow)}
          <h4 className="notify-group">For admins</h4>
          {SITE_CATEGORIES.filter((c) => adminKeys.has(c.key)).map(emailRow)}
        </>
      )}
    </div>
    <div className="panel">
      <h3 style={{ marginBottom: 4 }}>Listing page</h3>
      <p className="muted small" style={{ marginBottom: 12 }}>Blocks under “Cost to buy and financing”, for every sale listing.</p>
      {!s ? <SkRows n={3} title={false} /> : ROWS.map((r) => (
        <div className="switch-row" key={r.key}>
          <span className="switch-row__label">{r.label}<br /><span className="muted small">{r.hint}</span></span>
          <button className={`switch ${s[r.key] ? 'is-on' : ''}`} disabled={busy}
            onClick={() => flip(r.key)} aria-label={r.label} aria-pressed={s[r.key]} />
        </div>
      ))}
    </div>
    </>
  );
}
