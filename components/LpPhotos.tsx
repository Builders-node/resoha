import Link from 'next/link';
import Icon from './Icon';
import OptImg from './OptImg';
import type { LpPhoto } from '@/lib/landingPhotos';

/**
 * Фото на лендингах (раздел 17 DESIGN.md): только настоящие фото объявлений и ЖК, каждое ведёт на свою страницу.
 * LpMosaic — большая мозаика под героем: одно крупное фото и четыре поменьше, поверх — белые карточки-факты.
 * LpRail — лента карточек вбок («Live on Hogarli»). Нет фото — ничего не рисуем.
 */
export function LpMosaic({ photos, notes, lp, eager = true }: {
  photos: LpPhoto[];
  /** До двух коротких фактов поверх мозаики (белые карточки) */
  notes?: { icon: string; title: string; text: string }[];
  lp: (href: string) => string;
  eager?: boolean;
}) {
  const shown = photos.slice(0, 5);
  if (shown.length < 3) return null;
  return (
    <section className={`lp-mosaic lp-mosaic--${shown.length}`}>
      {shown.map((p, i) => (
        <Link key={p.src} className="lp-mosaic__tile" href={lp(p.href)} aria-label={p.title}>
          <OptImg src={p.src} alt={p.title} sizes={i === 0 ? '(max-width:860px) 100vw, 640px' : '(max-width:860px) 50vw, 320px'} eager={eager && i === 0} />
          {p.place && <span className="lp-mosaic__pin"><Icon name="pin" size={16} /><PinText place={p.place} /></span>}
        </Link>
      ))}
      {notes?.slice(0, 2).map((n, i) => (
        <div key={n.title} className={`lp-note lp-note--${i}`} aria-hidden="true">
          <span className="lp-ico"><Icon name={n.icon} size={20} /></span>
          <div><b>{n.title}</b><span>{n.text}</span></div>
        </div>
      ))}
    </section>
  );
}

export function LpRail({ photos, lp }: { photos: LpPhoto[]; lp: (href: string) => string }) {
  if (!photos.length) return null;
  return (
    <div className="lp-rail">
      {photos.map((p) => (
        <Link key={p.src} className="lp-rail__card" href={lp(p.href)}>
          <span className="lp-rail__img"><OptImg src={p.src} alt={p.title} sizes="(max-width:860px) 72vw, 300px" /></span>
          <b>{p.title}</b>
          {p.place && <span className="small muted">{p.place}</span>}
        </Link>
      ))}
    </div>
  );
}

/** Одно фото в скруглённой рамке — для блоков «текст + фото». */
export function LpPhoto({ photo, lp, className = '' }: { photo?: LpPhoto; lp: (href: string) => string; className?: string }) {
  if (!photo) return null;
  return (
    <Link className={`lp-photo ${className}`.trim()} href={lp(photo.href)} aria-label={photo.title}>
      <OptImg src={photo.src} alt={photo.title} sizes="(max-width:860px) 100vw, 600px" />
      {photo.place && <span className="lp-mosaic__pin"><Icon name="pin" size={16} /><PinText place={photo.place} /></span>}
    </Link>
  );
}

/** Подпись района на фото: полная строка; на телефоне в маленькой плитке — только первая часть («St. John's Bay»). */
function PinText({ place }: { place: string }) {
  const short = place.split(',')[0].trim();
  return short === place
    ? <span className="lp-mosaic__place">{place}</span>
    : <><span className="lp-mosaic__place lp-mosaic__place--full">{place}</span><span className="lp-mosaic__place lp-mosaic__place--short">{short}</span></>;
}
