'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import AvatarPicker from './AvatarPicker';
import Icon from './Icon';
import { useT } from './LangProvider';
import { useLp } from './useLp';
import { toast } from './Toaster';
import PhoneInput from './PhoneInput';
import { formatPhone } from '@/lib/phone';

export type ProfileField = {
  /** ключ у PATCH /api/profile */
  name: string;
  label: string;
  value: string;
  hint?: string;
  placeholder?: string;
  type?: 'text' | 'tel' | 'number' | 'textarea';
  /** лише показати (email для входу) — без «Edit» */
  readOnly?: boolean;
  /** додаткові поля, що зберігаються разом із цим (покупцю телефон = WhatsApp) */
  alsoSave?: string[];
};

/**
 * Профіль у стилі сайту, як «Personal info» в Airbnb: зліва картка з фото й іменем,
 * справа рядки «назва — значення — Edit». Редагується один рядок за раз, зберігається лише він.
 * Нижче — блоки, які передає батько (перевірка, сповіщення): без рамок, через лінію.
 */
export default function ProfileSettings({
  name, avatar, roleLine, verified, author, facts, fields, onSaved, onAvatar, children,
}: {
  name: string;
  avatar: string;
  roleLine: string;
  verified?: boolean;
  /** автор блогу (міграція 0124): пилюля «Author» і посилання на сторінку автора */
  author?: { href: string; role?: string };
  /** короткі факти під іменем: email, агенція… */
  facts: string[];
  fields: ProfileField[];
  /** поля, що щойно збереглись — батько оновлює свій стан */
  onSaved: (patch: Record<string, string>) => void;
  onAvatar: (url: string) => void;
  children?: React.ReactNode;
}) {
  const t = useT();
  const lp = useLp();
  const router = useRouter();
  const [open, setOpen] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function save(f: ProfileField, value: string) {
    setSaving(true);
    const body: Record<string, string> = { [f.name]: value };
    for (const k of f.alsoSave ?? []) body[k] = value;
    const res = await fetch('/api/profile', {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    setSaving(false);
    if (!res.ok) return toast(t('Could not save'));
    toast(t('Profile saved'));
    setOpen(null);
    onSaved(body);
  }

  async function signOut() {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/');
    router.refresh();
  }

  return (
    <div className="pf">
      <aside className="pf-card">
        <AvatarPicker overlay src={avatar} name={name} onChanged={onAvatar} />
        <h2 className="pf-card__name">{name}</h2>
        <div className="pf-card__role">{roleLine}</div>
        {verified && <span className="pf-card__badge"><Icon name="verified" size={16} /> {t('Verified')}</span>}
        {author && (
          <div className="pf-card__author">
            <span className="pill pill--off"><Icon name="pencil" size={16} /> {author.role ? t('Author · {role}', { role: author.role }) : t('Author')}</span>
            <a className="link-under small" href={lp(author.href)}>{t('Your author page')}</a>
            <a className="link-under small" href={lp('/write')}>{t('Your texts')}</a>
          </div>
        )}
        {facts.length > 0 && (
          <ul className="pf-card__facts">
            {facts.map((f) => <li key={f}>{f}</li>)}
          </ul>
        )}
        <button type="button" className="pf-card__out" onClick={signOut}>
          <Icon name="logout" size={16} /> {t('Sign out')}
        </button>
      </aside>

      <div className="pf-main">
        <section className="pf-sec">
          <h2 className="pf-sec__title">{t('Personal info')}</h2>
          <div className="pf-rows">
            {fields.map((f) => (
              <ProfileRow key={f.name} f={f} open={open === f.name} locked={open !== null && open !== f.name} saving={saving}
                onOpen={() => setOpen(f.name)} onCancel={() => setOpen(null)} onSave={(v) => save(f, v)} />
            ))}
          </div>
        </section>
        {children}
      </div>
    </div>
  );
}

function ProfileRow({ f, open, locked, saving, onOpen, onCancel, onSave }: {
  f: ProfileField; open: boolean; locked: boolean; saving: boolean;
  onOpen: () => void; onCancel: () => void; onSave: (v: string) => void;
}) {
  const t = useT();
  const [draft, setDraft] = useState(f.value);
  const empty = !String(f.value ?? '').trim() || (f.type === 'number' && !Number(f.value));

  if (open) {
    return (
      <form className="pf-row is-open" onSubmit={(e) => { e.preventDefault(); onSave(draft); }}>
        <div className="pf-row__head">
          <span className="pf-row__label">{f.label}</span>
          <button type="button" className="pf-row__act" onClick={onCancel}>{t('Cancel')}</button>
        </div>
        {f.hint && <p className="small muted pf-row__hint">{f.hint}</p>}
        {f.type === 'tel'
          ? <PhoneInput value={draft} autoFocus onChange={setDraft} />
          : f.type === 'textarea'
          ? <textarea className="input" rows={5} value={draft} placeholder={f.placeholder} autoFocus onChange={(e) => setDraft(e.target.value)} />
          : <input className="input" type={f.type ?? 'text'} value={draft} placeholder={f.placeholder} autoFocus onChange={(e) => setDraft(e.target.value)} />}
        <div><button className="btn btn--primary" disabled={saving}>{t(saving ? 'Saving…' : 'Save')}</button></div>
      </form>
    );
  }

  return (
    <div className={`pf-row ${locked ? 'is-locked' : ''}`}>
      <div className="pf-row__head">
        <span className="pf-row__label">{f.label}</span>
        {!f.readOnly && (
          <button type="button" className="pf-row__act" disabled={locked} onClick={() => { setDraft(f.value); onOpen(); }}>
            {t(empty ? 'Add' : 'Edit')}
          </button>
        )}
      </div>
      <div className={`pf-row__value ${empty ? 'is-empty' : ''} ${f.type === 'textarea' ? 'is-long' : ''}`}>
        {empty ? t('Not provided') : f.type === 'tel' ? formatPhone(f.value) : f.value}
      </div>
      {f.readOnly && f.hint && <div className="tiny muted">{f.hint}</div>}
    </div>
  );
}
