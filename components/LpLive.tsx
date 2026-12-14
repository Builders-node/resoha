import Link from 'next/link';
import { catalogLink } from '@/lib/catalogPaths';
import Icon from '@/components/Icon';
import OptImg from '@/components/OptImg';
import { LpRail } from '@/components/LpPhotos';
import { getMoney } from '@/lib/currencyServer';
import { fmtNumber } from '@/lib/format';
import { getLp, getT } from '@/lib/i18n/server';
import { landingPhotos, type LpPhoto } from '@/lib/landingPhotos';
import { byCity, diverse, filterListings, liveStats, openListings, type LiveFilter } from '@/lib/lpLive';

/**
 * «Сейчас на Hogarli» для лендингов (раздел 17 DESIGN.md): серая плашка, четыре живые KPI-плитки
 * и лента настоящих объявлений. Без базы или без объявлений блок не рисуется.
 */
export async function LpLive({ title, lead, filter = {}, more, mode = 'homes', cities = false, rail = true, stats = true }: {
  title: string;
  lead?: string;
  filter?: LiveFilter;
  more?: { href: string; label: string };
  /** homes — медиана цены дома и аренды; land — участки */
  mode?: 'homes' | 'land';
  /** чипы городов со счётчиком под лентой */
  cities?: boolean;
  rail?: boolean;
  /** false — без KPI-плиток, когда страница уже показала свои цифры */
  stats?: boolean;
}) {
  const [t, lp, money, all] = await Promise.all([getT(), getLp(), getMoney(), openListings()]);
  const rows = filterListings(all, filter);
  if (!rows.length) return null;
  const s = liveStats(rows);
  const kpis = mode === 'land'
    ? [
        { l: t('Land listings'), v: fmtNumber(s.land) },
        { l: t('Median lot price'), v: s.medianLand !== null ? money.amount(s.medianLand) : '—' },
        { l: t('Ready to build'), v: fmtNumber(rows.filter((l) => l.type === 'land' && l.land?.ready).length) },
        { l: t('Cities and islands'), v: fmtNumber(byCity(rows.filter((l) => l.type === 'land')).length) },
      ]
    : [
        { l: t('Active listings'), v: fmtNumber(s.total) },
        { l: t('For sale'), v: fmtNumber(s.sale), n: s.medianHome !== null ? t('Median home {price}', { price: money.amount(s.medianHome) }) : undefined },
        { l: t('For rent'), v: fmtNumber(s.rent), n: s.medianRent !== null ? t('Median rent {price} a month', { price: money.amount(s.medianRent) }) : undefined },
        { l: t('Land and lots'), v: fmtNumber(s.land) },
      ];
  const photos = rail ? diverse(mode === 'land' ? rows.filter((l) => l.type === 'land') : rows, 10) : [];
  const top = cities ? byCity(mode === 'land' ? rows.filter((l) => l.type === 'land') : rows).slice(0, 8) : [];
  return (
    <section className="section section--soft rounded mkt-live">
      <div className="section__head lp-head2 lp-head2--row">
        <div>
          <h2>{title}</h2>
          {lead && <p>{lead}</p>}
        </div>
        {more && <Link className="btn btn--ghost" href={lp(more.href)}>{more.label}</Link>}
      </div>
      {stats && <div className="ix-kpis">
        {kpis.map((k) => (
          <div key={k.l} className="ix-kpi">
            <span className="ix-kpi__l">{k.l}</span>
            <b>{k.v}</b>
            {'n' in k && k.n && <span className="ix-kpi__n">{k.n}</span>}
          </div>
        ))}
      </div>}
      {photos.length >= 3 && (
        <>
          {stats && <h3 className="mkt-sub">{t('Listed now')}</h3>}
          <LpRail photos={photos} lp={lp} />
        </>
      )}
      {top.length > 1 && (
        <div className="chip-row">
          {top.map(([city, list]) => (
            <Link key={city} className="chip-btn" href={lp(mode === 'land' ? catalogLink({ deal: 'sale', type: 'land', island: city }) : `/listings?island=${encodeURIComponent(city)}`)}>{city} · {fmtNumber(list.length)}</Link>
          ))}
        </div>
      )}
      <p className="ix-note"><Icon name="info" size={16} />{t('Live counts from the Hogarli catalogue. Prices are asking prices, not sold prices.')}</p>
    </section>
  );
}

type CtaLink = { href: string; label: string; external?: boolean };

/** Внешняя ссылка или mailto — обычный <a>, внутренняя — Link с языком страницы. */
function Btn({ x, lp, className, children }: { x: CtaLink; lp: (h: string) => string; className: string; children: React.ReactNode }) {
  return x.external || /^(https?:|mailto:)/.test(x.href)
    ? <a className={className} href={x.href} target={x.href.startsWith('mailto:') ? undefined : '_blank'} rel="noopener">{children}</a>
    : <Link className={className} href={lp(x.href)}>{children}</Link>;
}

/** Тёмный финальный призыв с фото (как на /market): ставится после `.wrap`, края — по краям контента. */
export async function LpCta({ title, text, primary, secondary, photo }: {
  title: string;
  text: string;
  primary: { href: string; label: string; external?: boolean };
  secondary?: { href: string; label: string; external?: boolean };
  /** сколько фото пропустить в пуле, чтобы не повторять мозаику над призывом */
  photo?: number;
}) {
  const lp = await getLp();
  const photos = await landingPhotos();
  const pool: LpPhoto[] = [...photos.developments, ...photos.listings];
  const bg = pool.length ? pool[(photo ?? 0) % pool.length] : undefined;
  return (
    <section className={`lp-cta${bg ? ' lp-cta--photo' : ''}`}>
      {bg && <span className="lp-cta__bg" aria-hidden="true"><OptImg src={bg.src} alt="" sizes="100vw" /></span>}
      <div className="lp-wrap lp-cta__in">
        <div>
          <h2>{title}</h2>
          <p>{text}</p>
        </div>
        <div className="lp-cta__btns">
          <Btn lp={lp} x={primary} className="btn btn--orange btn--lg">
            <span className="lp-ar"><Icon name="arrowRight" size={16} /></span>{primary.label}
          </Btn>
          {secondary && <Btn lp={lp} x={secondary} className="btn btn--lg lp-cta__ghost">{secondary.label}</Btn>}
        </div>
      </div>
    </section>
  );
}

/** Шаги «как это работает»: серые карточки с номером в оранжевом квадрате, 2×2 (1 колонка на телефоне). */
export function LpSteps({ steps }: { steps: { title: string; text: React.ReactNode }[] }) {
  return (
    <ol className="mkt-tips lp-steps">
      {steps.map((s, i) => (
        <li key={s.title} className="lp-card ix-method__card">
          <span className="lp-ico lp-steps__n">{i + 1}</span>
          <h3>{s.title}</h3>
          <p>{s.text}</p>
        </li>
      ))}
    </ol>
  );
}

/** Карточки-советы с иконкой (как «What this means for buyers» на /market). */
export function LpTips({ tips }: { tips: { icon: string; title: string; text: React.ReactNode }[] }) {
  return (
    <div className="mkt-tips">
      {tips.map((s) => (
        <div key={s.title} className="lp-card ix-method__card">
          <span className="lp-ico"><Icon name={s.icon} size={20} /></span>
          <h3>{s.title}</h3>
          <p>{s.text}</p>
        </div>
      ))}
    </div>
  );
}
