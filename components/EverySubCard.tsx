import Icon from '@/components/Icon';
import type { Lang, T } from '@/lib/i18n';

/** Партнёрская платформа на Роатане: месячные подписки на жизнь на острове (еда, уборка, дайвинг, машина…). */
export const EVERYSUB_URL = 'https://everysub.net';

/**
 * Карточка-ссылка на EverySub в стиле админки (раздел 0.2 DESIGN.md): серая плашка `--panel` радиус 24,
 * шапка с иконкой и пастельной пилюлей, справа белая пилюля «See plans», ниже — белые карточки категорий
 * с `--shadow-soft`, у каждой иконка в кружке своего тона.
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
      <span className="esub__head">
        <span className="esub__ico" aria-hidden><Icon name="island" size={22} /></span>
        <span className="esub__main">
          <span className="esub__top">
            <b className="esub__title">{t('Living on Roatán? Pay for island life by the month')}</b>
            <span className="pill pill--warn">EverySub</span>
          </span>
          <span className="esub__sub">
            {t('EverySub collects monthly plans from local businesses on the island — meals, cleaning, diving, car rental and more. Pay by card, PayPal or Bitcoin.')}
          </span>
        </span>
        <span className="esub__more">{t('See plans')} <Icon name="external" size={16} /></span>
      </span>
      <span className="esub__cats">
        {cats.map((c) => (
          <span key={c.label} className={`esub__cat esub__cat--${c.tone}`}>
            <span className="esub__cat-ico" aria-hidden><Icon name={c.icon} size={20} /></span>
            <span className="esub__cat-l">{t(c.label)}</span>
          </span>
        ))}
      </span>
    </a>
  );
}
