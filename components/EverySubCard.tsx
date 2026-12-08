import Icon from '@/components/Icon';
import type { Lang, T } from '@/lib/i18n';

/** Партнёрская платформа на Роатане: месячные подписки на жизнь на острове (еда, уборка, дайвинг, машина…). */
export const EVERYSUB_URL = 'https://everysub.net';

/**
 * Карточка-ссылка на EverySub — яркая плашка «закат → море» (`--orange-soft` → `--info-bg`), иконка острова
 * в оранжевом квадрате, категории — пилюли своего тона с иконкой, внешняя стрелка.
 * Показываем только там, где речь о жизни на Роатане: страницы районов острова, объявления на Роатане,
 * гайды про жизнь на острове. `from` уходит в utm_content, чтобы видеть, откуда пришёл переход.
 */
export default function EverySubCard({ t, lang, from }: { t: T; lang: Lang; from: string }) {
  const href = `${EVERYSUB_URL}${lang === 'es' ? '/es/discovery' : ''}?utm_source=hogarli&utm_medium=referral&utm_content=${encodeURIComponent(from)}`;
  const cats: { label: string; icon: string; tone: string }[] = [
    { label: 'Meals', icon: 'kitchen', tone: 'warn' },
    { label: 'Cleaning', icon: 'sparkle', tone: 'violet' },
    { label: 'Diving & clubs', icon: 'wave', tone: 'info' },
    { label: 'Car rental', icon: 'car', tone: 'orange' },
    { label: 'Health & spa', icon: 'heart', tone: 'ok' },
  ];
  return (
    <a className="esub" href={href} target="_blank" rel="noopener" aria-label={t('Monthly subscriptions for life on Roatán — EverySub')}>
      <span className="esub__ico" aria-hidden><Icon name="island" size={22} /></span>
      <span className="esub__main">
        <span className="esub__top">
          <b className="esub__title">{t('Living on Roatán? Pay for island life by the month')}</b>
          <span className="pill esub__brand">EverySub</span>
        </span>
        <span className="esub__sub">
          {t('EverySub collects monthly plans from local businesses on the island — meals, cleaning, diving, car rental and more. Pay by card, PayPal or Bitcoin.')}
        </span>
        <span className="esub__cats">{cats.map((c) => (
          <span key={c.label} className={`esub__cat esub__cat--${c.tone}`}><Icon name={c.icon} size={16} />{t(c.label)}</span>
        ))}</span>
        <span className="esub__more">{t('See plans on everysub.net')} <Icon name="external" size={16} /></span>
      </span>
    </a>
  );
}
