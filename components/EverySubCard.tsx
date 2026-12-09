import Icon from '@/components/Icon';
import type { Lang, T } from '@/lib/i18n';

/** Партнёрская платформа на Роатане: месячные подписки на жизнь на острове (еда, уборка, дайвинг, машина…). */
export const EVERYSUB_URL = 'https://everysub.net';

/**
 * Карточка-ссылка на EverySub — тёмный промо-блок: фон `--dark`, оранжевое «закатное» свечение справа
 * (только градиенты от `--orange`, без теней), крупный белый заголовок, одна строка, белая кнопка-пилюля.
 * Показываем только там, где речь о жизни на Роатане: страницы районов острова, объявления на Роатане,
 * гайды про жизнь на острове. `from` уходит в utm_content, чтобы видеть, откуда пришёл переход.
 */
export default function EverySubCard({ t, lang, from }: { t: T; lang: Lang; from: string }) {
  const href = `${EVERYSUB_URL}${lang === 'es' ? '/es/discovery' : ''}?utm_source=hogarli&utm_medium=referral&utm_content=${encodeURIComponent(from)}`;
  return (
    <a className="esub" href={href} target="_blank" rel="noopener" aria-label={t('Monthly subscriptions for life on Roatán — EverySub')}>
      <span className="esub__glow" aria-hidden />
      <span className="esub__body">
        <span className="esub__kicker"><Icon name="island" size={16} /> EverySub · Roatán</span>
        <b className="esub__title">{t('Living on Roatán? Pay for island life by the month')}</b>
        <span className="esub__sub">
          {t('Meals, cleaning, diving, car rental — monthly plans from local businesses.')}
        </span>
        <span className="esub__more">{t('See plans')} <Icon name="external" size={16} /></span>
      </span>
    </a>
  );
}
