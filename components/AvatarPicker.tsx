'use client';
import { useRef, useState } from 'react';
import Icon from './Icon';
import Avatar from './Avatar';
import { useT } from './LangProvider';
import { toast } from './Toaster';
import { uploadPhotos } from '@/lib/uploadPhotos';

/** Завантаження аватара: той самий бакет, тека користувача, потім PATCH профілю. */
export default function AvatarPicker({
  src, name, onChanged, overlay,
}: { src: string; name: string; onChanged: (url: string) => void; /** велике фото з кнопкою-камерою в куті (профіль) */ overlay?: boolean }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  async function pick(file: File) {
    setBusy(true);
    const data = await uploadPhotos([file]);
    if ('error' in data) { setBusy(false); return toast(t(data.error)); }

    const res = await fetch('/api/profile', {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ avatar: data.urls[0] }),
    });
    setBusy(false);
    if (!res.ok) return toast(t('Could not save the photo'));
    onChanged(data.urls[0]);
    toast(t('Profile photo updated'));
  }

  const file = (
    <input ref={input} type="file" accept="image/jpeg,image/png,image/webp,image/avif" hidden
      onChange={(e) => { const f = e.target.files?.[0]; if (f) pick(f); e.target.value = ''; }} />
  );

  if (overlay) return (
    <div className={`avatar-pick avatar-pick--big ${busy ? 'is-busy' : ''}`}>
      <Avatar src={src} name={name} />
      <button type="button" className="avatar-pick__cam" disabled={busy} onClick={() => input.current?.click()}
        aria-label={src ? t('Change photo') : t('Add a photo')} title={src ? t('Change photo') : t('Add a photo')}>
        <Icon name="camera" size={16} />
      </button>
      {file}
    </div>
  );

  return (
    <div className="avatar-pick">
      <Avatar src={src} name={name} />
      <button type="button" className="btn btn--sm btn--ghost" disabled={busy} onClick={() => input.current?.click()}>
        <Icon name="plus" size={15} /> {busy ? t('Uploading…') : src ? t('Change photo') : t('Add a photo')}
      </button>
      {file}
    </div>
  );
}
