'use client';
import { Fragment, type ReactNode, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { catalogParams } from '@/lib/catalogPaths';
import { stripLang } from '@/lib/i18n/paths';
import dynamic from 'next/dynamic';
import { catalogTitle } from '@/lib/catalogTitle';
import FilterChips from './FilterChips';
import FiltersModal from './FiltersModal';
import GuestSearchAlert from './GuestSearchAlert';
import Icon from './Icon';
import ListingCard from './ListingCard';
import { RoomPriceStats } from './PriceStats';
import RecentlyViewed from './RecentlyViewed';
import { REGIONS, islandFor, regionByName } from '@/lib/regions';
import { CONTACT_EMAIL, CONTACT_WHATSAPP } from '@/lib/site';
import type { Pin } from './MapView';
import { toast } from './Toaster';
import {
  SORTS, type Bbox, EMPTY_FILTERS, type Filters, countActive, formatBbox, fromParams, parseBbox, toQuery,
} from '@/lib/filters';
import { nListings } from '@/lib/format';
import type { RoomStat } from '@/lib/priceStats';
import type { Listing } from '@/lib/types';
import { useLang, useT } from './LangProvider';
import { useMoney } from './CurrencyProvider';
import { useLp } from './useLp';
import CatalogPager, { catalogHref } from './CatalogPager';
import Link from 'next/link';
import { SkInline } from './Skeleton';
import { type MapCam, restoreView, saveView } from '@/lib/catalogView';
import Select from './Select';

function MapLoading() {
  const t = useT();
  return <div className="map-skeleton" role="status" aria-label={t('Loading map…')} />;
}

const MapView = dynamic(() => import('./MapView'), {
  ssr: false,
  loading: () => <MapLoading />,
});

/** ?page=N (1-based) → індекс сторінки; криве чи відсутнє — перша */
const pageIndex = (v: string | null) => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) && n > 1 ? n - 1 : 0;
};

/** «Шукати, коли рухаю карту» — вибір відвідувача живе між візитами */
const AUTO_KEY = 'resoha:map-auto-search';
// скільки карта має постояти після зуму чи зсуву, перш ніж список перешукає видиму область
const MOVE_DELAY = 800;
/** Після скількох карток показати статистику цін за спальнями */
const STATS_AFTER = 8;
/** Що видно в пілюлі пошуку й у швидких перемикачах — чипами під ними не дублюємо */
const SHOWN_ABOVE = ['q', 'type', 'island', 'ocean', 'ready'];
/** Тип житла — чипами під пошуком; повторний клік знімає вибір */
const TYPES = [['condo', 'Condos'], ['house', 'Houses & villas'], ['land', 'Land'], ['commercial', 'Commercial']] as const;
/** Скільки перших карток вантажимо одразу: два ряди по дві — весь перший екран */
const EAGER_CARDS = 4;
const noSubscribe = () => () => {};

/** Що памʼятаємо про каталог, щоб «Назад» з оголошення повертав той самий вид */
type Snapshot = {
  /** адреса (фільтри|сторінка), для якої знято — інша адреса знімок не бере */
  url: string;
  filters: Filters; items: Listing[]; pins: Pin[]; total: number; hasMore: boolean;
  first: number; page: number; mobileView: 'list' | 'map';
  cam: MapCam | null; listTop: number; winTop: number;
};

/** Сусідні райони для порожньої видачі: найближчі за координатами до вибраних, у тому ж місті */
function nearbyAreas(picked: string[], limit = 5): string[] {
  const region = REGIONS.find((r) => picked.some((n) => n in r.areas));
  if (!region) return [];
  const centres = picked.map((n) => region.areas[n]).filter(Boolean);
  const dist = ([a, b]: [number, number]) => Math.min(...centres.map(([c, d]) => (a - c) ** 2 + (b - d) ** 2));
  return Object.entries(region.areas)
    .filter(([n]) => !picked.includes(n))
    .sort((x, y) => dist(x[1]) - dist(y[1]))
    .slice(0, limit)
    .map(([n]) => n);
}
const readAutoOff = () => {
  try { return localStorage.getItem(AUTO_KEY) === '0'; } catch { return false; /* приватне вікно */ }
};

export default function ListingsExplorer({
  initialItems, initialPins, initialTotal, initialHasMore, initialFilters, favIds, authed, roomStats = [], related,
  initialPage = 0, pageSize = 24,
}: {
  initialItems: Listing[]; initialPins: Pin[]; initialTotal: number; initialHasMore: boolean;
  initialFilters: Filters; favIds: string[]; authed: boolean; roomStats?: RoomStat[];
  /** перелінковка під списком (CatalogLinks): райони, міста, інші типи — рендерить сервер */
  related?: ReactNode;
  /** з якої сторінки (0-based) почався список — ?page=N в адресі */
  initialPage?: number; pageSize?: number;
}) {
  const t = useT();
  const lang = useLang();
  const money = useMoney();
  const lp = useLp();
  const [filters, setFilters] = useState<Filters>(initialFilters);
  const [items, setItems] = useState<Listing[]>(initialItems);
  const [pins, setPins] = useState<Pin[]>(initialPins);
  const [total, setTotal] = useState(initialTotal);
  // first — сторінка, з якої почався список, page — остання завантажена (обидві 0-based)
  const [first, setFirst] = useState(initialPage);
  const [page, setPage] = useState(initialPage);
  const [hasMore, setHasMore] = useState(initialHasMore);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [modal, setModal] = useState(false);
  // підписка гостя на пошук: назва й запит, з якими відкрито вікно
  const [guestAlert, setGuestAlert] = useState<{ title: string; query: string } | null>(null);
  // межі, куди користувач посунув карту після останнього пошуку — тоді й зʼявляється «Search this area»
  const [movedTo, setMovedTo] = useState<Bbox | null>(null);
  /*
   * Як на Airbnb: посунули чи наблизили карту — список сам перебудовується під те,
   * що видно. Вимкнули галочку — повертається кнопка «Search this area».
   */
  // сервер завжди віддає «увімкнено», браузер підхоплює збережене без розбіжності гідрації
  const [autoOff, setAutoOff] = useState<boolean | null>(null);
  const storedOff = useSyncExternalStore(noSubscribe, readAutoOff, () => false);
  const autoSearch = !(autoOff ?? storedOff);
  const toggleAuto = () => {
    const off = autoSearch;
    setAutoOff(off);
    try { localStorage.setItem(AUTO_KEY, off ? '0' : '1'); } catch { /* приватне вікно */ }
  };
  // на вузьких екранах показуємо щось одне: список або карту
  const [mobileView, setMobileView] = useState<'list' | 'map'>('list');

  // у режимі карти сторінка не має прокручуватись — інакше з-під карти визирає футер
  useEffect(() => {
    if (mobileView !== 'map') return;
    window.scrollTo(0, 0);
    document.body.dataset.mapView = '1';
    return () => { delete document.body.dataset.mapView; };
  }, [mobileView]);
  const qs = useMemo(() => toQuery(filters), [filters]);
  const area = useMemo(() => parseBbox(filters.bbox) ?? null, [filters.bbox]);

  // Що вже завантажено: стартове значення — запит, який віддав сервер, тож на
  // монтуванні той самий список не тягнеться вдруге (і StrictMode це не ламає).
  const fetchedQs = useRef(toQuery(initialFilters));

  /*
   * Перемикання Buy / Rent / Land — навігація в межах того самого маршруту:
   * Next лишає компонент змонтованим, тож його стан переживає перехід і на
   * екрані лишається попередній розділ. Стежимо за адресою (useSearchParams
   * бачить і наш власний replaceState) і на чужу зміну приймаємо те, що для
   * цієї адреси віддав сервер.
   */
  const rawSp = useSearchParams();
  // на чистій адресі (/condos-for-sale/roatan) угода, тип і місто сидять у шляху, а не в ?query
  const sp = catalogParams(stripLang(usePathname()).path, rawSp);
  // сторінка теж частина адреси: перехід за посиланням ?page=N — така сама чужа навігація
  const urlQs = `${toQuery(fromParams(Object.fromEntries(sp.entries())))}|${pageIndex(sp.get('page'))}`;
  // остання адреса, яку записали ми самі — щоб не приймати свій же фільтр за навігацію
  // стартує з поточної адреси: перший прохід ефекту нижче — не навігація
  const ownQs = useRef(urlQs);

  /*
   * Повернення «Назад» з оголошення: відновлюємо каталог таким, яким його лишили —
   * фільтри (зокрема видиму область карти), уже завантажені картки, режим
   * «Карта / Список», положення карти й прокрутку. Карту монтуємо лише після
   * цього, щоб вона одразу стала на збережене місце, а не стрибала.
   */
  const viewKey = useRef('');
  const camRef = useRef<MapCam | null>(null);
  const [savedCam, setSavedCam] = useState<MapCam | null>(null);
  const [boot, setBoot] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const scrollTo = useRef<{ list: number; win: number } | null>(null);
  useLayoutEffect(() => {
    viewKey.current = `catalog:${window.location.pathname}`;
    const snap = restoreView<Snapshot>(viewKey.current);
    if (snap && snap.url === urlQs) {
      fetchedQs.current = toQuery(snap.filters);
      setFilters(snap.filters);
      setItems(snap.items);
      setPins(snap.pins);
      setTotal(snap.total);
      setHasMore(snap.hasMore);
      setFirst(snap.first);
      setPage(snap.page);
      setMobileView(snap.mobileView);
      setSavedCam(snap.cam);
      camRef.current = snap.cam;
      scrollTo.current = { list: snap.listTop, win: snap.winTop };
    } else if (urlQs !== `${toQuery(initialFilters)}|${initialPage}`) {
      // роутер віддав закешовану сторінку з іншими фільтрами, ніж в адресі
      // (адресу ми міняли самі через replaceState) — правда за адресою
      setFilters(fromParams(Object.fromEntries(sp.entries())));
    }
    setBoot(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // прокрутку повертаємо, коли картки вже на місці
  useEffect(() => {
    const to = scrollTo.current;
    if (!boot || !to) return;
    scrollTo.current = null;
    requestAnimationFrame(() => {
      if (listRef.current) listRef.current.scrollTop = to.list;
      if (to.win) window.scrollTo(0, to.win);
    });
  }, [boot]);

  // знімок пишемо, коли йдемо зі сторінки (перехід усередині сайту — це розмонтування)
  const snapRef = useRef<Omit<Snapshot, 'cam' | 'listTop' | 'winTop'> | null>(null);
  useEffect(() => {
    snapRef.current = { url: ownQs.current, filters, items, pins, total, hasMore, first, page, mobileView };
  });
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
    if (urlQs === ownQs.current) return;

    const incoming = toQuery(initialFilters);
    ownQs.current = `${incoming}|${initialPage}`;
    fetchedQs.current = incoming;
    setFilters(initialFilters);
    setItems(initialItems);
    setPins(initialPins);
    setTotal(initialTotal);
    setHasMore(initialHasMore);
    setFirst(initialPage);
    setPage(initialPage);
    setActiveId(null);
    setMovedTo(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlQs]);

  useEffect(() => {
    if (fetchedQs.current === qs) return;
    fetchedQs.current = qs;

    let cancelled = false;
    setLoading(true);
    setFirst(0);
    setPage(0);
    // нова вибірка переставить карту сама — стара пропозиція шукати тут уже ні до чого
    setMovedTo(null);

    // список — першою сторінкою, карта — всіма збігами одразу
    Promise.all([
      fetch(`/api/listings?${qs}&page=0`).then((r) => r.json()),
      fetch(`/api/listings?${qs}&mode=pins`).then((r) => r.json()),
    ])
      .then(([list, pinData]) => {
        if (cancelled) return;
        setItems(list.items);
        setTotal(list.total);
        setHasMore(list.hasMore);
        setPins(pinData.pins);
      })
      .finally(() => { if (!cancelled) setLoading(false); });

    ownQs.current = `${qs}|0`;
    window.history.replaceState(null, '', lp(catalogHref(qs, 1)));
    return () => { cancelled = true; };
  }, [qs, lp]);

  async function loadMore() {
    setLoadingMore(true);
    const next = page + 1;
    const d = await fetch(`/api/listings?${qs}&page=${next}`).then((r) => r.json());
    // запасний захист: картка, що вже є в списку, вдруге не додається (дубль ключа ламає сітку)
    setItems((prev) => {
      const seen = new Set(prev.map((l) => l.id));
      return [...prev, ...(d.items as Listing[]).filter((l) => !seen.has(l.id))];
    });
    setPage(next);
    setHasMore(d.hasMore);
    setLoadingMore(false);
    // адреса показує, докуди догорнули: оновлення сторінки чи «назад» не скидають на початок
    ownQs.current = `${qs}|${next}`;
    window.history.replaceState(null, '', lp(catalogHref(qs, next + 1)));
  }

  const set = (patch: Partial<Filters>) => setFilters((f) => ({ ...f, ...patch }));

  /*
   * Текстовий пошук: поле живе окремим станом, а у фільтри (і в запит) текст іде після
   * паузи ~300 мс — раніше кожна літера була окремим походом в API. Скидання фільтрів,
   * модалка й навігація міняють filters.q ззовні — тоді поле підхоплює нове значення.
   */
  const [qDraft, setQDraft] = useState(filters.q);
  const [seenQ, setSeenQ] = useState(filters.q);
  if (filters.q !== seenQ) { setSeenQ(filters.q); setQDraft(filters.q); }
  const qTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(qTimer.current), []);
  const typeQ = (v: string) => {
    setQDraft(v);
    clearTimeout(qTimer.current);
    qTimer.current = setTimeout(() => set({ q: v }), 300);
  };
  const flushQ = () => { clearTimeout(qTimer.current); if (qDraft !== filters.q) set({ q: qDraft }); };

  const onSelect = useCallback((id: string) => {
    setActiveId(id);
    document.getElementById(`card-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, []);

  async function saveSearch() {
    const title = [
      filters.deal === 'rent' ? t('Rentals') : t('For sale'),
      filters.oceanfront && t('oceanfront'),
      filters.beds.length && t('{n} bd', { n: filters.beds.join('/') }),
      filters.neighborhoods[0] || filters.island,
      filters.priceMax && t('under {price}', { price: money.amount(Number(filters.priceMax)) }),
    ].filter(Boolean).join(', ');
    // гість підписується лише email-ом, з листом-підтвердженням (0058)
    if (!authed) return setGuestAlert({ title: title || t('All listings'), query: qs });
    const res = await fetch('/api/saved-searches', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: title || t('All listings'), query: qs }),
    });
    toast(res.ok ? t('Search saved to your account') : t('Could not save the search'));
  }

  const searchArea = () => {
    if (!movedTo) return;
    set({ bbox: formatBbox(movedTo) });
    setMovedTo(null);
  };

  // кілька кліків «+», прокруток колеса чи ривків поспіль — один запит, коли карта
  // постояла спокійно MOVE_DELAY; новий рух скасовує запит, що ще не пішов
  const moveTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(moveTimer.current), []);
  const autoRef = useRef(autoSearch);
  useEffect(() => { autoRef.current = autoSearch; }, [autoSearch]);
  const onMoved = useCallback((b: Bbox) => {
    clearTimeout(moveTimer.current);
    if (!autoRef.current) { setMovedTo(b); return; }
    moveTimer.current = setTimeout(() => {
      setFilters((f) => ({ ...f, bbox: formatBbox(b) }));
      setMovedTo(null);
    }, MOVE_DELAY);
  }, []);
  const onMoveStart = useCallback(() => clearTimeout(moveTimer.current), []);

  const active = countActive(filters);
  // на кнопці «Filters» — лише те, що вмикається в модалці: пошук, місто, тип і Oceanfront видно й так
  const inModal = active - [filters.q, filters.island, filters.type, filters.oceanfront, filters.type === 'land' && filters.ready]
    .filter(Boolean).length;
  const reset = () => setFilters({ ...EMPTY_FILTERS, deal: filters.deal });

  return (
    <>
      {/* Як на ЛУН: уся панель (пошук, фільтри, заголовок, картки) — в одній колонці,
          карта — на всю висоту поруч, тож панель фільтрів більше не налазить на карту. */}
      <div className={`split split--${mobileView}`}>
        <div className="split__list" ref={listRef}
          onScroll={(e) => { scrollRef.current.list = e.currentTarget.scrollTop; }}>
          {/* Шапка каталогу (як на ЛУН): місто й пошук в одному полі, «Filters» поруч;
              під ними — тип житла чипами й швидкі перемикачі; далі заголовок, лічильник і підписка. */}
          <div className="filters">
            <div className="filters__in">
              <div className="fbar" role="search">
                <label className="fbar__city">
                  <Icon name="pin" size={18} />
                  <Select className="fbar__sel" value={filters.island} aria-label={t('City')}
                    onChange={(e) => set({ island: e.target.value, bbox: '', neighborhoods: filters.neighborhoods.filter((n) => !e.target.value || islandFor(n) === e.target.value) })}>
                    <option value="">{t('All cities')}</option>
                    {REGIONS.map((r) => <option key={r.slug} value={r.name}>{r.name}</option>)}
                  </Select>
                </label>
                <input className="fbar__q" type="search" placeholder={t('Area, resort, street…')} aria-label={t('Search')}
                  value={qDraft} onChange={(e) => typeQ(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') flushQ(); }} />
              </div>

              <button type="button" className={`fbtn ${inModal > 0 ? 'is-on' : ''}`} onClick={() => setModal(true)}
                aria-label={t('Filters')}>
                <Icon name="sliders" size={18} /> <span className="fbtn__t">{t('Filters')}</span>
                {inModal > 0 && <span className="fbtn__n">{inModal}</span>}
              </button>
            </div>
          </div>

          <div className="qrow">
            {TYPES.map(([v, label]) => (
              <button key={v} type="button" className={`chip-btn qchip ${filters.type === v ? 'is-on' : ''}`} aria-pressed={filters.type === v}
                onClick={() => set(filters.type === v ? { type: '', ready: false } : { type: v })}>{t(label)}</button>
            ))}
            <span className="qrow__sep" aria-hidden="true" />
            <button type="button" className={`chip-btn qchip ${filters.oceanfront ? 'is-on' : ''}`} aria-pressed={filters.oceanfront}
              onClick={() => set({ oceanfront: !filters.oceanfront })}><Icon name="wave" size={16} /> {t('Oceanfront')}</button>
            {/* лише в режимі Land: титул + дорога + світло + вода на місці */}
            {filters.type === 'land' && (
              <button type="button" className={`chip-btn qchip ${filters.ready ? 'is-on' : ''}`} aria-pressed={filters.ready}
                onClick={() => set({ ready: !filters.ready })}><Icon name="check" size={16} /> {t('Ready to build')}</button>
            )}
          </div>

          {/* увімкнене в модалці — чипами з хрестиком; пошук, місто, тип і перемикачі видно вище */}
          <FilterChips filters={filters} onChange={set} onReset={reset} skip={SHOWN_ABOVE} resetFrom={1} />

          {/* H1 = заголовок добірки з фільтрів, той самий, що в <title>: «Condos for sale in West Bay» */}
          <h1 className="list-title">{catalogTitle(filters, lang)}</h1>
          <div className="list-meta">
            <span className="list-meta__count">{loading ? <SkInline width={90} /> : nListings(total, lang)}</span>
            <label className="list-sort">
              <span className="sr-only">{t('Sort')}</span>
              <Select className="input input--sm" value={filters.sort} onChange={(e) => set({ sort: e.target.value })}>
                {SORTS.map((s) => <option key={s.v} value={s.v}>{t(s.label)}</option>)}
              </Select>
            </label>
            <button type="button" className="btn btn--sm btn--ghost list-save" onClick={saveSearch}
              aria-label={t('Save search')} title={t('Save search')}>
              <Icon name="bell" size={16} /> <span className="btn__t">{t('Save search')}</span>
            </button>
          </div>

          {first > 0 && !loading && (
            <p className="cpager__back small">
              {t('Page {n} of the results.', { n: first + 1 })}{' '}
              <Link className="link-accent" href={lp(catalogHref(qs, first))} rel="prev">{t('Show earlier listings')}</Link>
            </p>
          )}

          {total === 0 && !loading ? (
            <div className="empty">
              <div className="empty__ico"><Icon name="island" size={40} /></div>
              {filters.bbox
                ? t('Nothing in this part of the map. Zoom out or move the map.')
                : active > 0
                ? t('Nothing matches these filters. Drop one of them and try again.')
                : filters.deal === 'rent'
                  ? t('Nothing for rent in {place} in this section yet.', { place: filters.island || 'Honduras' })
                  : t('Nothing for sale in {place} in this section yet.', { place: filters.island || 'Honduras' })}
              {/* пуста видача — найкращий момент попросити email: людина вже сказала, що шукає */}
              <div className="empty__acts">
                <button className="btn btn--primary" onClick={saveSearch}>
                  <Icon name="bell" size={17} /> {t('Email me when something matches')}
                </button>
                {active > 0 && (
                  <button className="btn btn--ghost" onClick={() => setFilters({ ...EMPTY_FILTERS, deal: filters.deal, island: filters.island })}>
                    {t('Clear filters')}
                  </button>
                )}
                {filters.island && (
                  <button className="btn btn--ghost" onClick={() => set({ island: '', neighborhoods: [], bbox: '' })}>
                    {t('Search all cities')}
                  </button>
                )}
                {(CONTACT_WHATSAPP || CONTACT_EMAIL) && (
                  <a className="btn btn--ghost" target="_blank" rel="noreferrer"
                    href={CONTACT_WHATSAPP
                      ? `https://wa.me/${CONTACT_WHATSAPP}?text=${encodeURIComponent(t('Hi! I am looking for a property and found nothing on the site. What I need:'))}`
                      : `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(t('Help me find a property'))}`}>
                    <Icon name="chat" size={17} /> {t('Tell us what you need — we will look for you')}
                  </a>
                )}
              </div>
              {filters.neighborhoods.length > 0 && nearbyAreas(filters.neighborhoods).length > 0 && (
                <div className="empty__near">
                  <span className="small muted">{t('Try nearby areas:')}</span>
                  <div className="chip-row">
                    {nearbyAreas(filters.neighborhoods).map((n) => (
                      <button key={n} type="button" className="chip-btn" onClick={() => set({ neighborhoods: [n], bbox: '' })}>{n}</button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="grid grid--list">
              {items.map((l, i) => (
                <Fragment key={l.id}>
                  <div id={`card-${l.id}`}>
                    <ListingCard
                      listing={l}
                      eager={i < EAGER_CARDS}
                      isFav={favIds.includes(l.id)}
                      highlighted={activeId === l.id}
                      onMouseEnter={() => setActiveId(l.id)}
                      onMouseLeave={() => setActiveId(null)}
                    />
                  </div>
                  {/* статистика цін — після перших карток: на телефоні вона відсувала перше оголошення за екран */}
                  {i === Math.min(STATS_AFTER, items.length) - 1 && (filters.deal === 'sale' || filters.deal === 'rent') && (
                    <div className="grid__full">
                      <RoomPriceStats deal={filters.deal} stats={roomStats} onPick={(beds) => set({ beds })} />
                    </div>
                  )}
                </Fragment>
              ))}
            </div>
          )}

          {!loading && total > 0 && (
            <CatalogPager qs={qs} first={first + 1} last={page + 1} pages={Math.ceil(total / pageSize)}
              left={Math.max(0, total - items.length)} more={hasMore} loading={loadingMore} onMore={loadMore} />
          )}

          <RecentlyViewed favIds={favIds} variant="list" />
          {/* посилання зібрані під серверні фільтри — після зміни фільтрів у браузері вони вже не про те */}
          {qs === toQuery(initialFilters) && related}
        </div>

        <div className="split__map">
          {boot ? (
            <MapView items={pins} activeId={activeId} onSelect={onSelect} onHover={setActiveId} layer
              area={area} onMoved={onMoved} onMoveStart={onMoveStart} center={regionByName(filters.island)?.centre}
              view={savedCam} onView={onView} />
          ) : <MapLoading />}
          {movedTo && !autoSearch ? (
            <button className="btn btn--sm map-area-btn" onClick={searchArea} disabled={loading}>
              <Icon name="search" size={16} /> {t('Search this area')}
            </button>
          ) : (
            <label className="btn btn--sm map-area-btn map-auto">
              <input type="checkbox" checked={autoSearch} onChange={toggleAuto} />
              {t('Search as I move the map')}
            </label>
          )}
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

      <FiltersModal
        open={modal}
        filters={filters}
        onClose={() => setModal(false)}
        onApply={(f) => setFilters(f)}
      />
      {guestAlert && <GuestSearchAlert {...guestAlert} onClose={() => setGuestAlert(null)} />}
    </>
  );
}
