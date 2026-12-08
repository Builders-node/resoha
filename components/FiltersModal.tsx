'use client';
import { useEffect, useMemo, useState } from 'react';
import Icon from './Icon';
import RangeSlider from './RangeSlider';
import { AMENITIES, EMPTY_FILTERS, type Filters, SORTS, toQuery } from '@/lib/filters';
import { fmtNumber, nListings, sqftToM2 } from '@/lib/format';
import { REGIONS, islandFor } from '@/lib/regions';
import { useLang, useT } from './LangProvider';
import { useMoney } from './CurrencyProvider';
import CurrencySwitch from './CurrencySwitch';

type Facets = {
  total: number;
  price: { min: number; max: number; histogram: number[] };
  sqft: { min: number; max: number };
  lot: { min: number; max: number };
  tags: { name: string; count: number }[];
  areas: { name: string; count: number; island?: string }[];
  islands?: { name: string; count: number }[];
  oceanfront: number; titled: number; ownerFinancing: number; noHoa: number;
};

const TYPES = [
  { v: '', label: 'All' },
  { v: 'condo', label: 'Condos' },
  { v: 'house', label: 'Houses & villas' },
  { v: 'land', label: 'Land' },
  { v: 'commercial', label: 'Commercial' },
];
const HOA = [
  { v: '', label: 'Any' },
  { v: '0', label: 'No HOA' },
  { v: '300', label: 'under $300' },
  { v: '600', label: 'under $600' },
];
const YEARS = [
  { v: '', label: 'Any' },
  { v: '2020', label: '2020 and newer' },
  { v: '2010', label: '2010 and newer' },
  { v: '2000', label: '2000 and newer' },
];
const BUILD = [
  { v: '', label: 'Any' },
  { v: 'new', label: 'New build' },
  { v: 'resale', label: 'Resale' },
];
const ADDED = [
  { v: '', label: 'Any time' },
  { v: '1', label: 'Today' },
  { v: '7', label: 'This week' },
  { v: '30', label: 'This month' },
];

export default function FiltersModal({
  open, filters, onClose, onApply,
}: { open: boolean; filters: Filters; onClose: () => void; onApply: (f: Filters) => void }) {
  const t = useT();
  const lang = useLang();
  const [draft, setDraft] = useState<Filters>(filters);
  const [facets, setFacets] = useState<Facets | null>(null);
  const [count, setCount] = useState<number | null>(null);
  // ціни у фільтрі — в обраній на сайті валюті; у запит ідуть долари
  const money = useMoney();

  useEffect(() => { if (open) setDraft(filters); }, [open, filters]);

  /* межі та гістограма — з /api/facets під поточну угоду й тип */
  useEffect(() => {
    if (!open) return;
    const p = new URLSearchParams();
    if (draft.deal) p.set('deal', draft.deal);
    if (draft.type) p.set('type', draft.type);
    if (draft.agentId) p.set('agentId', draft.agentId);
    if (draft.agencyId) p.set('agencyId', draft.agencyId);
    fetch(`/api/facets?${p}`).then((r) => r.json()).then(setFacets);
  }, [open, draft.deal, draft.type, draft.agentId, draft.agencyId]);

  /* живий лічильник «Show N listings» */
  const qs = useMemo(() => toQuery(draft), [draft]);
  useEffect(() => {
    if (!open) return;
    let dead = false;
    const timer = setTimeout(() => {
      fetch(`/api/listings?${qs}&countOnly=1`)
        .then((r) => r.json())
        .then((d) => { if (!dead) setCount(d.total); });
    }, 180);
    return () => { dead = true; clearTimeout(timer); };
  }, [qs, open]);

  const scoped = Boolean(draft.agentId || draft.agencyId);
  const islandCount = (name: string) => facets?.islands?.find((i) => i.name === name)?.count ?? 0;
  const regions = scoped ? REGIONS.filter((r) => islandCount(r.name) > 0) : REGIONS;

  const set = (patch: Partial<Filters>) => setDraft((d) => ({ ...d, ...patch }));
  const toggleIn = (list: string[], v: string) =>
    list.includes(v) ? list.filter((x) => x !== v) : [...list, v];

  const price = facets?.price ?? { min: 0, max: 0, histogram: [] };
  const priceStep = Math.max(500, Math.round((price.max - price.min) / 400 / 500) * 500);
  const lo = Number(draft.priceMin) || price.min;
  const hi = Number(draft.priceMax) || price.max;

  const sqft = facets?.sqft ?? { min: 0, max: 0 };
  const sqLo = Number(draft.sqftMin) || sqft.min;
  const sqHi = Number(draft.sqftMax) || sqft.max;

  const lot = facets?.lot ?? { min: 0, max: 0 };
  const lotLo = Number(draft.lotMin) || lot.min;
  const lotHi = Number(draft.lotMax) || lot.max;

  const showPrice = (v: number) => `${money.symbol}${fmtNumber(Math.round(money.fromUsd(v)))}`;
  const parsePrice = (raw: string) => {
    const n = Number(raw.replace(/\D/g, ''));
    if (!n) return '';
    return String(Math.round(money.toUsd(n)));
  };

  return (
    <div className={`modal ${open ? 'is-open' : ''}`} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal__box">
        <div className="modal__head">
          <h3>{t('Filters')}</h3>
          <button className="modal__close" onClick={onClose} aria-label={t('Close')}><Icon name="close" size={20} /></button>
        </div>

        <div className="modal__body">
          {/* ——— Sorting ——— */}
          <section className="fsec">
            <div className="fsec__head"><span className="fsec__ico"><Icon name="sort" size={19} /></span><h4>{t('Sorting')}</h4></div>
            <div className="chip-row">
              {SORTS.map((s) => (
                <button key={s.v} className={`chip-btn ${draft.sort === s.v ? 'is-on' : ''}`}
                  onClick={() => set({ sort: s.v })}>{t(s.label)}</button>
              ))}
            </div>
          </section>

          {/* ——— Main ——— */}
          <section className="fsec">
            <div className="fsec__head"><span className="fsec__ico"><Icon name="sliders" size={19} /></span><h4>{t('Main filters')}</h4></div>

            <div className="fgroup">
              <h5>{t('Property type')}</h5>
              <div className="chip-row">
                {TYPES.map((ty) => (
                  <button key={ty.v} className={`chip-btn ${draft.type === ty.v ? 'is-on' : ''}`}
                    onClick={() => set({ type: ty.v })}>{t(ty.label)}</button>
                ))}
              </div>
            </div>

            <div className="fgroup">
              <div className="fgroup__head">
                <h5>{t('Price')}</h5>
                <div className="cur-toggle">
                  {money.converted && <span className="tiny muted">{t('≈ daily rate')}</span>}
                  <CurrencySwitch />
                </div>
              </div>
              <div className="range-inputs">
                <input className="input" inputMode="numeric" value={showPrice(lo)}
                  onChange={(e) => set({ priceMin: parsePrice(e.target.value) })} />
                <span>—</span>
                <input className="input" inputMode="numeric" value={`${showPrice(hi)}${hi >= price.max ? ' +' : ''}`}
                  onChange={(e) => set({ priceMax: parsePrice(e.target.value) })} />
              </div>
              <RangeSlider
                min={price.min} max={price.max} step={priceStep}
                value={[lo, hi]} histogram={price.histogram}
                onChange={([a, b]) => set({
                  priceMin: a <= price.min ? '' : String(a),
                  priceMax: b >= price.max ? '' : String(b),
                })}
              />
            </div>

            <div className="fgroup">
              <h5>{t('Bedrooms')}</h5>
              <div className="chip-row">
                {['1', '2', '3', '4'].map((b) => (
                  <button key={b} className={`chip-btn ${draft.beds.includes(b) ? 'is-on' : ''}`}
                    onClick={() => set({ beds: toggleIn(draft.beds, b) })}>{b === '4' ? '4+' : b}</button>
                ))}
              </div>
            </div>

            <div className="fgroup">
              <h5>{t('Bathrooms')}</h5>
              <div className="chip-row">
                {['', '1', '2', '3'].map((b) => (
                  <button key={b || 'any'} className={`chip-btn ${draft.bathsMin === b ? 'is-on' : ''}`}
                    onClick={() => set({ bathsMin: b })}>{b ? `${b}+` : t('Any')}</button>
                ))}
              </div>
            </div>
          </section>

          {/* ——— Listing ——— */}
          <section className="fsec">
            <div className="fsec__head"><span className="fsec__ico"><Icon name="clock" size={19} /></span><h4>{t('Listing')}</h4></div>

            <div className="fgroup">
              <h5>{t('New build or resale')}</h5>
              <div className="chip-row">
                {BUILD.map((b) => (
                  <button key={b.v || 'any'} className={`chip-btn ${draft.build === b.v ? 'is-on' : ''}`}
                    onClick={() => set({ build: b.v })}>{t(b.label)}</button>
                ))}
              </div>
            </div>

            <div className="fgroup">
              <h5>{t('Added')}</h5>
              <div className="chip-row">
                {ADDED.map((d) => (
                  <button key={d.v || 'any'} className={`chip-btn ${draft.days === d.v ? 'is-on' : ''}`}
                    onClick={() => set({ days: d.v })}>{t(d.label)}</button>
                ))}
              </div>
            </div>

            <div className="switch-row">
              <span className="switch-row__label">{t('Price reduced')}</span>
              <button className={`switch ${draft.reduced ? 'is-on' : ''}`}
                onClick={() => set({ reduced: !draft.reduced })} aria-label={t('Price reduced')} />
            </div>
            <div className="switch-row">
              <span className="switch-row__label">{t('Video or 3D tour')}</span>
              <button className={`switch ${draft.media ? 'is-on' : ''}`}
                onClick={() => set({ media: !draft.media })} aria-label={t('Video or 3D tour')} />
            </div>
          </section>

          {/* ——— Living: для оренди ще меблі й тварини ——— */}
          {draft.type !== 'land' && (
            <section className="fsec">
              <div className="fsec__head"><span className="fsec__ico"><Icon name="sofa" size={19} /></span><h4>{t('Living')}</h4></div>
              {([
                ...(draft.deal === 'rent' ? [['furnished', 'Furnished'], ['pets', 'Pets allowed']] as const : []),
                ['parking', 'Parking'],
                ['ac', 'Air conditioning'],
              ] as const).map(([k, label]) => (
                <div className="switch-row" key={k}>
                  <span className="switch-row__label">{t(label)}</span>
                  <button className={`switch ${draft[k] ? 'is-on' : ''}`}
                    onClick={() => set({ [k]: !draft[k] })} aria-label={t(label)} />
                </div>
              ))}
            </section>
          )}

          {/* ——— Property ——— */}
          <section className="fsec">
            <div className="fsec__head"><span className="fsec__ico"><Icon name="home" size={19} /></span><h4>{t('About the property')}</h4></div>

            {sqft.max > 0 && (
              <div className="fgroup">
                <h5>{t('Interior size, ft²')}</h5>
                <div className="range-inputs">
                  <input className="input" inputMode="numeric" value={`${fmtNumber(sqLo)} ft²`}
                    onChange={(e) => set({ sqftMin: e.target.value.replace(/\D/g, '') })} />
                  <span>—</span>
                  <input className="input" inputMode="numeric" value={`${fmtNumber(sqHi)} ft²`}
                    onChange={(e) => set({ sqftMax: e.target.value.replace(/\D/g, '') })} />
                </div>
                <RangeSlider
                  min={sqft.min} max={sqft.max} step={10} value={[sqLo, sqHi]}
                  onChange={([a, b]) => set({
                    sqftMin: a <= sqft.min ? '' : String(a),
                    sqftMax: b >= sqft.max ? '' : String(b),
                  })}
                />
                <p className="small"><b>{fmtNumber(sqftToM2(sqLo))} – {fmtNumber(sqftToM2(sqHi))} m²</b></p>
              </div>
            )}

            {lot.max > 0 && (
              <div className="fgroup">
                <h5>{t('Lot size, acres')}</h5>
                <div className="range-inputs">
                  <input className="input" inputMode="decimal" value={t('{n} ac', { n: lotLo })}
                    onChange={(e) => set({ lotMin: e.target.value.replace(/[^\d.]/g, '') })} />
                  <span>—</span>
                  <input className="input" inputMode="decimal" value={t('{n} ac', { n: lotHi })}
                    onChange={(e) => set({ lotMax: e.target.value.replace(/[^\d.]/g, '') })} />
                </div>
                <RangeSlider
                  min={0} max={Math.ceil(lot.max)} step={0.05} value={[lotLo, lotHi]}
                  onChange={([a, b]) => set({
                    lotMin: a <= 0 ? '' : String(a),
                    lotMax: b >= Math.ceil(lot.max) ? '' : String(b),
                  })}
                />
              </div>
            )}

            <div className="fgroup">
              <h5>{t('Must have')}</h5>
              <div className="switch-row">
                <span className="switch-row__label">{t('Oceanfront')} <span className="muted small">({facets?.oceanfront ?? 0})</span></span>
                <button className={`switch ${draft.oceanfront ? 'is-on' : ''}`}
                  onClick={() => set({ oceanfront: !draft.oceanfront })} aria-label={t('Oceanfront')} />
              </div>
              {(facets?.tags.length
                  ? facets.tags.filter((tag) => tag.count > 0).slice(0, 12).map((tag) => tag.name)
                  : AMENITIES
                ).map((a) => {
                const c = facets?.tags.find((tag) => tag.name === a)?.count ?? 0;
                return (
                  <div className="switch-row" key={a}>
                    <span className="switch-row__label">{t(a)} <span className="muted small">({c})</span></span>
                    <button className={`switch ${draft.tags.includes(a) ? 'is-on' : ''}`}
                      onClick={() => set({ tags: toggleIn(draft.tags, a) })} aria-label={t(a)} />
                  </div>
                );
              })}
            </div>
          </section>

          {/* ——— Title & fees ——— */}
          <section className="fsec">
            <div className="fsec__head"><span className="fsec__ico"><Icon name="deed" size={19} /></span><h4>{t('Title & fees')}</h4></div>

            <div className="fgroup">
              <div className="switch-row">
                <span className="switch-row__label">
                  {t('Free & clear title')} <span className="muted small">({facets?.titled ?? 0})</span>
                </span>
                <button className={`switch ${draft.titled ? 'is-on' : ''}`}
                  onClick={() => set({ titled: !draft.titled })} aria-label={t('Titled')} />
              </div>
              {draft.type === 'land' && (
                <div className="switch-row">
                  <span className="switch-row__label">
                    {t('Ready to build')} <span className="muted small">{t('title, road, power and water in place')}</span>
                  </span>
                  <button className={`switch ${draft.ready ? 'is-on' : ''}`}
                    onClick={() => set({ ready: !draft.ready })} aria-label={t('Ready to build')} />
                </div>
              )}
              <div className="switch-row">
                <span className="switch-row__label">
                  {t('Owner financing')} <span className="muted small">({facets?.ownerFinancing ?? 0})</span>
                </span>
                <button className={`switch ${draft.ownerFinancing ? 'is-on' : ''}`}
                  onClick={() => set({ ownerFinancing: !draft.ownerFinancing })} aria-label={t('Owner financing')} />
              </div>
            </div>

            <div className="fgroup">
              <h5>{t('HOA fee')}</h5>
              <div className="chip-row">
                {HOA.map((h) => (
                  <button key={h.v || 'any'} className={`chip-btn ${draft.hoaMax === h.v ? 'is-on' : ''}`}
                    onClick={() => set({ hoaMax: h.v })}>
                    {Number(h.v) > 0 ? t('under {price}', { price: money.amount(Number(h.v)) }) : t(h.label)}</button>
                ))}
              </div>
            </div>

            <div className="fgroup">
              <h5>{t('Year built')}</h5>
              <div className="chip-row">
                {YEARS.map((y) => (
                  <button key={y.v || 'any'} className={`chip-btn ${draft.yearMin === y.v ? 'is-on' : ''}`}
                    onClick={() => set({ yearMin: y.v })}>{t(y.label)}</button>
                ))}
              </div>
            </div>
          </section>

          {/* ——— City and areas ——— */}
          <section className="fsec">
            <div className="fsec__head"><span className="fsec__ico"><Icon name="pin" size={19} /></span><h4>{t('City and area')}</h4></div>
            {/* на сторінці агенції чи ріелтора — лише міста, де в них щось є; одне місто — вибирати нічого */}
            {(!scoped || regions.length > 1) && (
            <div className="chip-row" style={{ marginBottom: 12 }}>
              <button className={`chip-btn ${!draft.island ? 'is-on' : ''}`} onClick={() => set({ island: '' })}>{t('All of Honduras')}</button>
              {regions.map((r) => (
                <button key={r.slug} className={`chip-btn ${draft.island === r.name ? 'is-on' : ''}`}
                  onClick={() => set({
                    island: r.name,
                    // районів іншого міста в новому місті не буває — прибираємо, щоб не отримати нуль результатів
                    neighborhoods: draft.neighborhoods.filter((n) => islandFor(n) === r.name),
                  })}>
                  {r.name} <span className="muted" style={{ marginLeft: 4 }}>{islandCount(r.name)}</span>
                </button>
              ))}
            </div>
            )}
            <div className="chip-row">
              {(facets?.areas ?? []).filter((a) => !draft.island || (a.island ?? islandFor(a.name)) === draft.island).map((a) => (
                <button key={a.name} className={`chip-btn ${draft.neighborhoods.includes(a.name) ? 'is-on' : ''}`}
                  onClick={() => set({ neighborhoods: toggleIn(draft.neighborhoods, a.name) })}>
                  {a.name} <span className="muted" style={{ marginLeft: 4 }}>{a.count}</span>
                </button>
              ))}
            </div>
          </section>
        </div>

        <div className="modal__foot">
          <button className="btn btn--ghost btn--lg" onClick={() => setDraft({ ...EMPTY_FILTERS, deal: draft.deal, agentId: draft.agentId, agencyId: draft.agencyId })}>
            {t('Reset')}
          </button>
          <button className="btn btn--primary btn--lg" onClick={() => { onApply(draft); onClose(); }}>
            {count === null ? t('Show results') : t('Show {listings}', { listings: nListings(count, lang) })}
          </button>
        </div>
      </div>
    </div>
  );
}
