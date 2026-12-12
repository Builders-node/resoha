'use client';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import Icon from './Icon';
import Photo from './Photo';
import DevFiltersModal, { EMPTY_DEV_FILTERS, type DevFilters } from './DevFiltersModal';
import type { Pin } from './MapView';
import { useT } from './LangProvider';
import { SALES_STATUSES, STAGE_GROUPS, stageGroup, stageLabel } from '@/lib/units';
import StageTrack from './StageTrack';
import { useMoney } from './CurrencyProvider';
import { useLp } from './useLp';
import { type MapCam, restoreView, saveView } from '@/lib/catalogView';
import Select from './Select';

/** Що памʼятаємо, щоб «Назад» зі сторінки ЖК повертав той самий вид */
type Snapshot = {
  city: string; f: DevFilters; sales: string; q: string; mobileView: 'list' | 'map';
  cam: MapCam | null; listTop: number; winTop: number;
};

/** ЖК для списку й карти: усе пораховано на сервері. */
export type DevItem = {
  id: string; slug: string; name: string; developer: string; neighborhood: string; city: string;
  completion: string; photo?: string; featured: boolean; sales: string; salesKey: string;
  /** стадія ЖК цілком і готовність, % (0078) */
  stage: string; progress: number | null;
  units: number; from: string | null; fromValue: number | null; lat: number; lng: number;
  /** розстрочка від забудовника; без відсотків — ставка 0 */
  plan: boolean; interestFree: boolean;
  /** заголовок живої спецпропозиції; offerPromo — оплачений «Special offer» (0084) */
  offer: string; offerPromo: boolean;
  /** «Logo on the map»: логотип для піна; порожньо — звичайний пін */
  logo: string;
};

/** Сторінка міста (/developments/city/…): місто вже вибране, свій заголовок і вступ для пошуковиків. */
export type DevCityIntro = { city: string; title: string; intro: string };

/** Рік здачі з довільного рядка забудовника: «Q3 2027», «2026», «Ready» → 2027 / 2026 / null */
const yearOf = (completion: string) => Number(completion.match(/20\d\d/)?.[0]) || null;
const PRICE_CAPS = [150000, 250000, 500000, 1000000];
const STAGE_BADGE = { ready: 'badge--ok', building: 'badge--accent', planned: '' } as const;

function MapLoading() {
  const t = useT();
  return <div className="map-skeleton" role="status" aria-label={t('Loading map…')} />;
}

const MapView = dynamic(() => import('./MapView'), { ssr: false, loading: () => <MapLoading /> });

/** Сторінка новобудов: ліворуч картки ЖК, праворуч карта з їхніми пінами — як у пошуку. */
export default function DevelopmentsExplorer({ items: all, cityPage, cityLinks = [] }: {
  items: DevItem[]; cityPage?: DevCityIntro;
  /** посилання на сторінки міст під заголовком — і людям, і пошуковикам */
  cityLinks?: { href: string; label: string }[];
}) {
  const lp = useLp();
  const t = useT();
  const money = useMoney();
  const [city, setCity] = useState(cityPage?.city ?? '');
  // Completion / Area / Price — у модалці «Filters», як у каталозі
  const [f, setF] = useState<DevFilters>(EMPTY_DEV_FILTERS);
  const [modal, setModal] = useState(false);
  const [sales, setSales] = useState('');
  const [q, setQ] = useState('');

  const years = useMemo(() => [...new Set(all.map((d) => yearOf(d.completion)).filter(Boolean) as number[])].sort(), [all]);
  const cities = useMemo(() => [...new Set(all.map((d) => d.city).filter(Boolean))].sort(), [all]);
  const areas = useMemo(() => [...new Set(all.filter((d) => !city || d.city === city)
    .map((d) => d.neighborhood).filter(Boolean))].sort(), [all, city]);
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const match = useCallback((d: DevItem, { year, area, cap, pay, stage }: DevFilters) =>
    words.every((w) => `${d.name} ${d.developer} ${d.neighborhood} ${d.city}`.toLowerCase().includes(w))
    && (!city || d.city === city)
    && (!year || (year === 'ready' ? (yearOf(d.completion) ?? 0) <= new Date().getFullYear() && Boolean(yearOf(d.completion)) : yearOf(d.completion) === Number(year)))
    && (!area || d.neighborhood === area)
    && (!cap || (d.fromValue !== null && d.fromValue <= Number(cap)))
    && (!pay || (pay === 'zero' ? d.interestFree : d.plan))
    && (!stage || stageGroup(d.stage) === stage)
    && (!sales || d.salesKey === sales),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [city, sales, q]);
  const items = useMemo(() => all.filter((d) => match(d, f)), [all, match, f]);
  const inModal = [f.year, f.area, f.cap, f.pay, f.stage].filter(Boolean).length;
  const stageText = useCallback((d: DevItem) => {
    const g = stageGroup(d.stage);
    return g === 'building' && d.progress !== null ? `${t('Under construction')} · ${d.progress}%` : t(STAGE_GROUPS.find(([k]) => k === g)![1]);
  }, [t]);
  const filtered = Boolean((city && city !== cityPage?.city) || sales || q || inModal);
  const reset = () => { setCity(cityPage?.city ?? ''); setF(EMPTY_DEV_FILTERS); setSales(''); setQ(''); };
  const [activeId, setActiveId] = useState<string | null>(null);
  const [mobileView, setMobileView] = useState<'list' | 'map'>('list');

  /*
   * Повернулись «Назад» зі сторінки ЖК — фільтри, режим «Карта / Список»,
   * положення карти й прокрутка такі, як були. Карту монтуємо після цього,
   * щоб вона одразу стала на збережене місце.
   */
  const viewKey = useRef('');
  const camRef = useRef<MapCam | null>(null);
  const [savedCam, setSavedCam] = useState<MapCam | null>(null);
  const [boot, setBoot] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const scrollTo = useRef<{ list: number; win: number } | null>(null);
  useLayoutEffect(() => {
    viewKey.current = `devs:${window.location.pathname}`;
    const snap = restoreView<Snapshot>(viewKey.current);
    if (snap) {
      setCity(snap.city); setF({ ...EMPTY_DEV_FILTERS, ...snap.f }); setSales(snap.sales); setQ(snap.q); setMobileView(snap.mobileView);
      setSavedCam(snap.cam);
      camRef.current = snap.cam;
      scrollTo.current = { list: snap.listTop, win: snap.winTop };
    }
    setBoot(true);
  }, []);
  useEffect(() => {
    const to = scrollTo.current;
    if (!boot || !to) return;
    scrollTo.current = null;
    requestAnimationFrame(() => {
      if (listRef.current) listRef.current.scrollTop = to.list;
      if (to.win) window.scrollTo(0, to.win);
    });
  }, [boot]);
  const snapRef = useRef<Pick<Snapshot, 'city' | 'f' | 'sales' | 'q' | 'mobileView'> | null>(null);
  useEffect(() => { snapRef.current = { city, f, sales, q, mobileView }; });
  const scrollRef = useRef({ list: 0, win: 0 });
  useEffect(() => {
    if (!boot) return;
    const onWin = () => { scrollRef.current.win = window.scrollY; };
    window.addEventListener('scroll', onWin, { passive: true });
    const flush = () => {
      if (snapRef.current && viewKey.current) {
        saveView<Snapshot>(viewKey.current, {
          ...snapRef.current, cam: camRef.current, listTop: scrollRef.current.list, winTop: scrollRef.current.win,
        });
      }
    };
    window.addEventListener('pagehide', flush);
    return () => {
      window.removeEventListener('scroll', onWin);
      window.removeEventListener('pagehide', flush);
      flush();
    };
  }, [boot]);
  const onView = useCallback((cam: MapCam) => { camRef.current = cam; }, []);

  useEffect(() => {
    if (mobileView !== 'map') return;
    window.scrollTo(0, 0);
    document.body.dataset.mapView = '1';
    return () => { delete document.body.dataset.mapView; };
  }, [mobileView]);

  // без координат ЖК лишається у списку, але на карту не потрапляє;
  // мемо обовʼязкове — новий масив карта сприймає як нову вибірку й перецентровується
  const pins = useMemo<Pin[]>(() => items.filter((d) => d.lat && d.lng).map((d) => ({
    id: d.id, lat: d.lat, lng: d.lng, price: 0, deal: 'sale',
    // «Logo on the map»: лого, назва і ціна «від» прямо на піні
    label: d.logo && d.from ? `${d.name} · ${d.from}` : d.name, logo: d.logo || undefined,
    card: {
      href: `/developments/${d.slug}`,
      title: d.name,
      meta: [d.neighborhood, t('{n} units', { n: d.units }), d.completion].filter(Boolean).join(' · '),
      price: d.from ? t('From {price}', { price: d.from }) : '',
      photo: d.photo,
      // оплачений «Special offer» — пропозиція замість стадії
      badge: d.offer && d.offerPromo ? d.offer : stageText(d),
    },
  })), [items, t, stageText]);

  const onSelect = useCallback((id: string) => {
    setActiveId(id);
    document.getElementById(`dev-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, []);

  return (
    <>
      <div className={`split split--${mobileView}`}>
        <div className="split__list" ref={listRef}
          onScroll={(e) => { scrollRef.current.list = e.currentTarget.scrollTop; }}>
          {/* Шапка як у каталозі: місто й пошук в одному полі, під ним — статус продажу чипами
              і решта фільтрів такими ж чипами-селектами; далі заголовок і лічильник. */}
          <div className="filters">
            <div className="filters__in">
              <div className="fbar" role="search">
                <label className="fbar__city">
                  <Icon name="pin" size={18} />
                  <Select className="fbar__sel" value={city} aria-label={t('City')}
                    onChange={(e) => { setCity(e.target.value); setF((v) => ({ ...v, area: '' })); }}>
                    <option value="">{t('All cities')}</option>
                    {cities.map((c) => <option key={c} value={c}>{c}</option>)}
                  </Select>
                </label>
                <input className="fbar__q" type="search" placeholder={t('Development, developer, area…')} aria-label={t('Search')}
                  value={q} onChange={(e) => setQ(e.target.value)} />
              </div>
              <button type="button" className={`fbtn ${inModal > 0 ? 'is-on' : ''}`} onClick={() => setModal(true)}
                aria-label={t('Filters')}>
                <Icon name="sliders" size={18} /> <span className="fbtn__t">{t('Filters')}</span>
                {inModal > 0 && <span className="fbtn__n">{inModal}</span>}
              </button>
            </div>
          </div>

          {all.length > 0 && (
            <div className="qrow">
              {SALES_STATUSES.map(([k, label]) => (
                <button key={k} type="button" className={`chip-btn qchip ${sales === k ? 'is-on' : ''}`} aria-pressed={sales === k}
                  onClick={() => setSales(sales === k ? '' : k)}>{t(label)}</button>
              ))}
              {filtered && <button type="button" className="fchip fchip--reset" onClick={reset}>{t('Clear all')}</button>}
            </div>
          )}

          {inModal > 0 && (
            <div className="fchips">
              {f.year && (
                <button type="button" className="fchip" onClick={() => setF({ ...f, year: '' })}>
                  {f.year === 'ready' ? t('Completed') : f.year} <Icon name="close" size={13} />
                </button>
              )}
              {f.area && (
                <button type="button" className="fchip" onClick={() => setF({ ...f, area: '' })}>
                  {f.area} <Icon name="close" size={13} />
                </button>
              )}
              {f.stage && (
                <button type="button" className="fchip" onClick={() => setF({ ...f, stage: '' })}>
                  {t(STAGE_GROUPS.find(([k]) => k === f.stage)?.[1] ?? '')} <Icon name="close" size={13} />
                </button>
              )}
              {f.pay && (
                <button type="button" className="fchip" onClick={() => setF({ ...f, pay: '' })}>
                  {f.pay === 'zero' ? t('Interest-free plan') : t('Developer payment plan')} <Icon name="close" size={13} />
                </button>
              )}
              {f.cap && (
                <button type="button" className="fchip" onClick={() => setF({ ...f, cap: '' })}>
                  {t('under {price}', { price: money.amount(Number(f.cap)) })} <Icon name="close" size={13} />
                </button>
              )}
            </div>
          )}

          <h1 className="list-title">{cityPage ? cityPage.title : t('New developments')}</h1>
          <p className="list-sub">
            {cityPage ? cityPage.intro : t('New buildings in Roatán, San Pedro Sula and Tegucigalpa in one place.')}{' '}
            <Link className="link-accent" href={lp('/developers')}>{t('Browse developers')}</Link>
            {all.some((d) => d.offer) && <> · <Link className="link-accent" href={lp('/developments/offers')}>{t('Developer offers')}</Link></>}
          </p>
          {cityLinks.length > 0 && (
            <nav className="chip-row" aria-label={t('New developments by city')} style={{ marginBottom: 12 }}>
              {cityLinks.map((c) => <Link key={c.href} className="chip-btn" href={lp(c.href)}>{c.label}</Link>)}
            </nav>
          )}
          {all.length > 0 && (
            <div className="list-meta">
              <span className="list-meta__count">{t(items.length === 1 ? '{n} development' : '{n} developments', { n: items.length })}</span>
            </div>
          )}
          {!all.length && <p className="muted">{t('No developments listed yet.')}</p>}
          {all.length > 0 && !items.length && (
            <p className="muted">
              {t('No developments match these filters.')}{' '}
              {filtered && (
                <button type="button" className="link-accent" style={{ background: 'none', border: 0, padding: 0, cursor: 'pointer' }}
                  onClick={reset}>{t('Clear filters')}</button>
              )}
            </p>
          )}
          <div className="grid grid--list">
            {items.map((d) => (
              <Link key={d.id} id={`dev-${d.id}`} href={lp(`/developments/${d.slug}`)}
                className={`ov ov--wide ${activeId === d.id ? 'is-hl' : ''}`}
                onMouseEnter={() => setActiveId(d.id)} onMouseLeave={() => setActiveId(null)}>
                <Photo src={d.photo} alt={d.name} />
                <div className="card__badges">
                  {d.featured && <span className="badge badge--featured"><Icon name="star" size={12} /> {t('Featured')}</span>}
                  {d.offer && d.offerPromo && <span className="badge badge--accent"><Icon name="tag" size={12} /> {t('Special offer')}</span>}
                  <span className="badge badge--brand">{t(d.sales)}</span>
                  <span className={`badge ${STAGE_BADGE[stageGroup(d.stage)]}`.trim()}>{stageText(d)}</span>
                </div>
                <div className="ov__b">
                  {d.developer && <div className="ov__agency">{d.developer}</div>}
                  <div className="ov__title">{d.name}</div>
                  <div className="ov__meta">{d.neighborhood} · {t('{n} units', { n: d.units })}{d.completion && ` · ${d.completion}`}</div>
                  {d.from && <div className="ov__price">{t('From {price}', { price: d.from })}</div>}
                  <div className="ov__stage"><StageTrack stage={d.stage} label={t(stageLabel(d.stage))} /></div>
                </div>
              </Link>
            ))}
          </div>
        </div>

        <div className="split__map">
          {boot
            ? <MapView items={pins} activeId={activeId} onSelect={onSelect} onHover={setActiveId} layer view={savedCam} onView={onView} />
            : <MapLoading />}
        </div>
      </div>

      <button
        className="view-toggle"
        onClick={() => setMobileView((v) => (v === 'list' ? 'map' : 'list'))}
        aria-label={mobileView === 'list' ? t('Show map') : t('Show list')}
      >
        {mobileView === 'list' ? t('Map') : t('List')}
        <Icon name={mobileView === 'list' ? 'map' : 'list'} size={18} />
      </button>

      <DevFiltersModal open={modal} value={f} years={years} areas={areas} caps={PRICE_CAPS}
        count={(draft) => all.filter((d) => match(d, draft)).length}
        onApply={setF} onClose={() => setModal(false)} />
    </>
  );
}
