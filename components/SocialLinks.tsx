import Icon from './Icon';
import { SOCIAL_LINKS } from '@/lib/site';

/** Круглі іконки-посилання на сторінки Hogarli в соцмережах — для обох футерів. */
export default function SocialLinks() {
  if (!SOCIAL_LINKS.length) return null;
  return (
    <div className="social">
      {SOCIAL_LINKS.map((s) => (
        <a key={s.url} className="social__link" href={s.url} target="_blank" rel="noopener noreferrer" aria-label={s.name} title={s.name}>
          <Icon name={s.icon} size={18} />
        </a>
      ))}
    </div>
  );
}
