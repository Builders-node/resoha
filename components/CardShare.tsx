'use client';
import Icon from './Icon';
import { toast } from './Toaster';
import { useT } from './LangProvider';

/**
 * «Поділитися візиткою»: системне меню «Поділитися» на телефоні, на ПК — копія посилання.
 * variant="icon" — кругла кнопка в шапці візитки, "button" — кнопка з текстом.
 */
export default function CardShare({ url, title, variant = 'button', className = '' }: {
  url: string; title: string; variant?: 'icon' | 'button'; className?: string;
}) {
  const t = useT();
  async function share() {
    if (navigator.share) {
      try { await navigator.share({ title, url }); return; } catch (e) {
        if ((e as Error).name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      toast(t('Link copied'));
    } catch {
      toast(url);
    }
  }
  if (variant === 'icon') {
    return (
      <button type="button" className={`vc__round ${className}`.trim()} onClick={share} aria-label={t('Share card')} title={t('Share card')}>
        <Icon name="share" size={20} />
      </button>
    );
  }
  return (
    <button type="button" className={`btn btn--ghost ${className}`.trim()} onClick={share}>
      <Icon name="share" size={18} /> {t('Share card')}
    </button>
  );
}
