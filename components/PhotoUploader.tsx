'use client';
import { useRef, useState } from 'react';
import Icon from './Icon';
import { toast } from './Toaster';
import { uploadPhotos } from '@/lib/uploadPhotos';
import { ROOMS, type PhotoRooms, type RoomKey } from '@/lib/rooms';
import { ALT_MAX, type PhotoAlts } from '@/lib/photoAlt';
import { useT } from './LangProvider';
import Select from './Select';

/**
 * Завантаження фото обʼєкта: файли стискаються в браузері й одразу летять у Storage, у формі лишаються URL.
 * З rooms — під кожним фото вибір кімнати для фототуру на сторінці оголошення.
 * З alts — під кожним фото поле alt-тексту: що на фото, для Google Images і читачів екрана.
 * watermark — ледь помітний знак hogarli на фото обʼєкта (не на лого й планах).
 * Порядок міняється перетягуванням або стрілками (на телефоні).
 */
export default function PhotoUploader({
  value, onChange, max = 50, rooms, onRoomsChange, alts, onAltsChange, watermark = false,
}: {
  value: string[]; onChange: (urls: string[]) => void; max?: number;
  rooms?: PhotoRooms; onRoomsChange?: (rooms: PhotoRooms) => void;
  alts?: PhotoAlts; onAltsChange?: (alts: PhotoAlts) => void; watermark?: boolean;
}) {
  const t = useT();
  const [busy, setBusy] = useState('');
  const [over, setOver] = useState(false);
  const [dragged, setDragged] = useState<string | null>(null);
  const [target, setTarget] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  async function upload(files: FileList | File[]) {
    const list = Array.from(files);
    if (!list.length) return;
    if (value.length + list.length > max) return toast(t('Up to {n} photos per listing', { n: max }));

    setBusy(list.length > 1 ? t('Preparing {n} of {total}…', { n: 0, total: list.length }) : t('Preparing…'));
    const data = await uploadPhotos(list, {
      watermark,
      onProgress: (stage, n) => setBusy(stage === 'upload' ? t('Uploading…') : list.length > 1 ? t('Preparing {n} of {total}…', { n, total: list.length }) : t('Preparing…')),
    });
    setBusy('');

    if ('error' in data) return toast(data.error);
    onChange([...value, ...data.urls]);
    toast(`${data.urls.length} ${data.urls.length === 1 ? 'photo' : 'photos'} uploaded`);
  }

  /** Перетягнуте фото стає на місце того, над яким його відпустили */
  function dropOn(url: string) {
    if (!dragged || dragged === url) return;
    const next = value.filter((u) => u !== dragged);
    next.splice(next.indexOf(url) + (value.indexOf(dragged) < value.indexOf(url) ? 1 : 0), 0, dragged);
    onChange(next);
  }
  const isPhotoDrag = (e: React.DragEvent) => Boolean(dragged) && !e.dataTransfer.types.includes('Files');

  const remove = (url: string) => onChange(value.filter((u) => u !== url));
  const setRoom = (url: string, room: string) => {
    if (!rooms || !onRoomsChange) return;
    const next = { ...rooms };
    if (room) next[url] = room as RoomKey; else delete next[url];
    onRoomsChange(next);
  };
  const setAlt = (url: string, text: string) => {
    if (!alts || !onAltsChange) return;
    const next = { ...alts };
    if (text) next[url] = text.slice(0, ALT_MAX); else delete next[url];
    onAltsChange(next);
  };
  const makeCover = (url: string) => onChange([url, ...value.filter((u) => u !== url)]);
  const move = (url: string, dir: -1 | 1) => {
    const i = value.indexOf(url);
    const j = i + dir;
    if (j < 0 || j >= value.length) return;
    const next = [...value];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };

  return (
    <div>
      <div
        className={`dropzone ${over ? 'is-over' : ''}`}
        onClick={() => input.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); upload(e.dataTransfer.files); }}
      >
        <Icon name="plus" size={22} />
        <div>
          <b>{busy || t('Drop photos here or click to choose')}</b>
          <div className="tiny muted">{t('JPEG, PNG, WebP or AVIF · resized in your browser before upload · first photo is the cover · drag to reorder')}</div>
        </div>
        <input
          ref={input} type="file" accept="image/jpeg,image/png,image/webp,image/avif" multiple hidden
          onChange={(e) => { if (e.target.files) upload(e.target.files); e.target.value = ''; }}
        />
      </div>

      {value.length > 0 && (
        <div className="shots">
          {value.map((url, i) => (
            <div key={url} className="shot-wrap">
              <figure className={`shot ${dragged === url ? 'is-dragged' : ''} ${target === url && dragged !== url ? 'is-target' : ''}`}
                draggable={value.length > 1}
                onDragStart={(e) => { setDragged(url); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', url); }}
                onDragEnd={() => { setDragged(null); setTarget(null); }}
                onDragOver={(e) => { if (!isPhotoDrag(e)) return; e.preventDefault(); e.dataTransfer.dropEffect = 'move'; setTarget(url); }}
                onDragLeave={() => setTarget((t) => (t === url ? null : t))}
                onDrop={(e) => { if (!isPhotoDrag(e)) return; e.preventDefault(); dropOn(url); setDragged(null); setTarget(null); }}>
                <img src={url} alt={alts?.[url] ?? ''} draggable={false} />
                {i === 0 && <span className="badge badge--brand shot__cover">{t('Cover')}</span>}
                {rooms && (
                  <Select className={`shot__room ${rooms[url] ? 'is-set' : ''}`} value={rooms[url] ?? ''}
                    onChange={(e) => setRoom(url, e.target.value)} aria-label={t('Room in this photo')}>
                    <option value="">{t('Room…')}</option>
                    {ROOMS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
                  </Select>
                )}
                <div className="shot__bar">
                  <button type="button" className="btn btn--sm btn--ghost" onClick={() => move(url, -1)} disabled={i === 0} aria-label={t('Move left')}>←</button>
                  {i !== 0 && <button type="button" className="btn btn--sm btn--ghost" onClick={() => makeCover(url)}>{t('Cover')}</button>}
                  <button type="button" className="btn btn--sm btn--ghost" onClick={() => move(url, 1)} disabled={i === value.length - 1} aria-label={t('Move right')}>→</button>
                  <button type="button" className="btn btn--sm btn--danger btn--icon" title={t('Remove photo')} aria-label={t('Remove photo')} onClick={() => remove(url)}><Icon name="trash" size={16} /></button>
                </div>
              </figure>
              {alts && (
                <input className="input input--sm shot__alt" value={alts[url] ?? ''} maxLength={ALT_MAX}
                  onChange={(e) => setAlt(url, e.target.value)}
                  placeholder={t('Alt text: what’s in the photo')}
                  aria-label={t('Alt text for photo {n}', { n: i + 1 })} title={t('Alt text for photo {n}', { n: i + 1 })} />
              )}
            </div>
          ))}
        </div>
      )}

      <p className="tiny muted" style={{ marginTop: 8 }}>
        {value.length
          ? t('{n} of {max} photos', { n: value.length, max })
          : t('No photos yet — the listing will show a placeholder until you add some.')}
        {rooms && value.length > 0 && ` · ${t('Pick the room on each photo to build a photo tour on the listing page.')}`}
        {alts && value.length > 0 && ` · ${t('Describe each photo in a few words, like “Ocean view from the master bedroom” — Google shows it in image search. Left empty, we use the listing title and room.')}`}
      </p>
    </div>
  );
}
