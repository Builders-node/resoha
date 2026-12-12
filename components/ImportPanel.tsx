'use client';
import { useT } from './LangProvider';
import { useEffect, useMemo, useRef, useState } from 'react';
import Icon from './Icon';
import AdminModal from './AdminModal';
import ApiKeys from './ApiKeys';
import ExportPanel from './ExportPanel';
import FeedSync from './FeedSync';
import { usePaged } from './usePaged';
import { toast } from './Toaster';
import { parseCsv } from '@/lib/csv';
import { fmtUsd } from '@/lib/format';
import {
  CSV_TEMPLATE, IMPORT_CHUNK, MAP_FIELDS, guessColumns, headSignature, planImport, rowsFromKyero, rowsFromTable,
  type ColumnMap, type ImportPlan, type ImportRow, type ImportedListing, type MapField,
} from '@/lib/listingImport';
import { readXlsx } from '@/lib/xlsx';
import { downloadBlob, writeXlsx } from '@/lib/xlsxWrite';
import Select from './Select';

type Source = 'csv' | 'feed' | 'api' | 'export';
type Kind = ImportPlan['kind'];
type Result = { line: number; externalId: string; ok: boolean; action: Kind; review?: string; error?: string };

const FEED_KEY = 'resoha:import-feed';
const MAP_KEY = 'resoha:import-map:';
const KIND_LABEL: Record<Kind, string> = { new: 'New', update: 'Updated', same: 'Unchanged', error: 'Error' };
const KIND_PILL: Record<Kind, string> = { new: 'pill--on', update: 'pill--warn', same: 'pill--off', error: 'imp-pill--err' };
const FIELD_LABEL: Record<string, string> = {
  title: 'title', deal: 'deal', type: 'type', price: 'price', beds: 'beds', baths: 'baths', sqft: 'area',
  lotAcres: 'lot', year: 'year', hoa: 'HOA', neighborhood: 'area name', address: 'address', lat: 'pin', lng: 'pin',
  text: 'description', photos: 'photos', oceanfront: 'oceanfront', tags: 'features', sourceUrl: 'link',
};

/** Файл фіда може бути не в UTF-8: кодування беремо з XML-декларації */
function decodeXml(buf: ArrayBuffer) {
  const head = new TextDecoder('latin1').decode(buf.slice(0, 200));
  const enc = head.match(/encoding=["']([\w-]+)["']/i)?.[1] ?? 'utf-8';
  try { return new TextDecoder(enc).decode(buf); } catch { return new TextDecoder().decode(buf); }
}

/**
 * Імпорт оголошень агенції: CSV або фід Kyero v3 (посилання чи файл).
 * Спершу попередній перегляд — нові / оновлені / без змін / помилки, — потім запис
 * порціями через звичайне збереження оголошення (модерація й пошук дублів працюють).
 */
/** Збережена ручна привязка для цього набору заголовків (той самий експорт CRM щоразу) */
function savedMap(head: string[]): ColumnMap | null {
  try {
    const v = JSON.parse(localStorage.getItem(MAP_KEY + headSignature(head)) ?? 'null');
    return v && typeof v === 'object' ? v : null;
  } catch { return null; }
}

export default function ImportPanel({ onDone, canAgency = false, isAdmin = false, initial = 'csv' }: {
  onDone: () => void;
  /** може вивантажити всю агенцію */
  canAgency?: boolean;
  isAdmin?: boolean;
  initial?: Source;
}) {
  const t = useT();
  const [source, setSource] = useState<Source>(initial);
  // таблиця чекає на крок «Match columns»
  const [mapping, setMapping] = useState<{ name: string; table: string[][]; map: ColumnMap } | null>(null);
  const [lastTable, setLastTable] = useState<{ name: string; table: string[][]; map: ColumnMap } | null>(null);
  // кабінет рендериться лише в браузері (спершу «Loading dashboard…»), тож localStorage тут доступний
  const [feedUrl, setFeedUrl] = useState(() => {
    try { return typeof window === 'undefined' ? '' : localStorage.getItem(FEED_KEY) ?? ''; } catch { return ''; }
  });
  const [busy, setBusy] = useState(false);
  const [existing, setExisting] = useState<ImportedListing[] | null>(null);
  const [setupError, setSetupError] = useState('');
  const [loaded, setLoaded] = useState<{ name: string; rows: ImportRow[]; full: boolean; note?: string } | null>(null);
  const [filter, setFilter] = useState<Kind | 'all'>('all');
  const [unpublish, setUnpublish] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [results, setResults] = useState<Result[] | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const loadExisting = () => fetch('/api/listings/import')
    .then(async (res) => {
      const d = await res.json().catch(() => ({}));
      if (!res.ok) setSetupError(d.error ?? t('Import is not available'));
      else setExisting(d.existing);
    })
    .catch(() => setSetupError(t('Import is not available')));
  useEffect(() => { loadExisting(); }, []);

  const plans = useMemo(() => (loaded && existing ? planImport(loaded.rows, existing) : []), [loaded, existing]);
  const counts = useMemo(() => {
    const c: Record<Kind, number> = { new: 0, update: 0, same: 0, error: 0 };
    for (const p of plans) c[p.kind]++;
    return c;
  }, [plans]);
  // фід — повний список агенції: чого в ньому немає, те, мабуть, продано або знято
  const missing = useMemo(() => {
    if (!loaded?.full || !existing) return [];
    const refs = new Set(loaded.rows.map((r) => r.externalId));
    return existing.filter((e) => e.active && !refs.has(e.externalId));
  }, [loaded, existing]);

  function showRows(name: string, rows: ImportRow[], full: boolean, note?: string) {
    setResults(null); setFilter('all'); setUnpublish(false);
    if (!rows.length) { setLoaded(null); return toast(t('No listings found in this file')); }
    setLoaded({ name, rows, full, note });
  }

  function readXml(text: string, name: string) {
    const doc = new DOMParser().parseFromString(text, 'application/xml');
    if (doc.getElementsByTagName('parsererror').length) return toast(t('This is not a valid XML file'));
    const { rows, currencyErrors } = rowsFromKyero(doc.getElementsByTagName('property'));
    showRows(name, rows, true, currencyErrors ? t('{n} listings are priced in another currency — only USD prices are imported.', { n: currencyErrors }) : undefined);
  }

  async function pickFile(file: File) {
    try {
      const buf = await file.arrayBuffer();
      if (/\.xml$/i.test(file.name)) return readXml(decodeXml(buf), file.name);
      const table = /\.xlsx$/i.test(file.name) ? await readXlsx(buf) : parseCsv(new TextDecoder().decode(buf));
      const head = table[0];
      if (!head?.length || table.length < 2) return toast(t('No listings found in this file'));
      const map = savedMap(head) ?? guessColumns(head);
      // всё угадалось — не спрашиваем; иначе крок «Match columns»
      if (map.externalId !== undefined && savedMap(head)) return applyMap(file.name, table, map);
      setMapping({ name: file.name, table, map });
    } catch (e) {
      toast(`${t('Could not read {name}', { name: file.name })}: ${(e as Error).message}`);
    }
  }

  function applyMap(name: string, table: string[][], map: ColumnMap) {
    if (map.externalId === undefined) return toast(t('Choose the column with the reference (external ID)'));
    try { localStorage.setItem(MAP_KEY + headSignature(table[0]), JSON.stringify(map)); } catch { /* приватне вікно */ }
    setMapping(null);
    setLastTable({ name, table, map });
    showRows(name, rowsFromTable(table, map).rows, false);
  }

  async function loadFeed() {
    const url = feedUrl.trim();
    if (!/^https?:\/\//i.test(url)) return toast(t('Paste the full link to the feed, starting with https://'));
    try { localStorage.setItem(FEED_KEY, url); } catch { /* приватне вікно */ }
    setBusy(true);
    const res = await fetch(`/api/listings/import/feed?url=${encodeURIComponent(url)}`).catch(() => null);
    if (!res?.ok) {
      setBusy(false);
      const d = await res?.json().catch(() => ({}));
      return toast(d?.error ?? t('Could not download the feed'));
    }
    const text = decodeXml(await res.arrayBuffer());
    setBusy(false);
    readXml(text, new URL(url).hostname);
  }

  async function apply() {
    if (!loaded) return;
    const todo = plans.filter((p) => p.kind === 'new' || p.kind === 'update').map((p) => p.row as ImportRow);
    if (!todo.length && !(unpublish && missing.length)) return;
    setBusy(true); setResults(null);
    const out: Result[] = [];
    setProgress({ done: 0, total: todo.length });
    for (let i = 0; i < todo.length; i += IMPORT_CHUNK) {
      const chunk = todo.slice(i, i + IMPORT_CHUNK);
      const res = await fetch('/api/listings/import', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'apply', rows: chunk }),
      }).catch(() => null);
      const d = await res?.json().catch(() => ({}));
      if (!res?.ok) {
        out.push(...chunk.map((r) => ({ line: r.line, externalId: r.externalId, ok: false, action: 'error' as const, error: d?.error ?? t('Request failed') })));
      } else out.push(...d.results);
      setProgress({ done: Math.min(todo.length, i + chunk.length), total: todo.length });
    }
    let unpublished = 0;
    if (unpublish && missing.length) {
      const res = await fetch('/api/listings/import', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'unpublish', ids: missing.map((m) => m.id) }),
      });
      unpublished = (await res.json().catch(() => ({}))).unpublished ?? 0;
    }
    setBusy(false); setProgress(null); setResults(out);
    const ok = out.filter((r) => r.ok);
    toast(t('Import finished: {n} new, {u} updated', { n: ok.filter((r) => r.action === 'new').length, u: ok.filter((r) => r.action === 'update').length })
      + (unpublished ? `, ${t('{n} unpublished', { n: unpublished })}` : ''));
    await loadExisting();
    onDone();
  }

  function downloadTemplate(kind: 'csv' | 'xlsx') {
    if (kind === 'csv') return downloadBlob(new Blob([CSV_TEMPLATE], { type: 'text/csv' }), 'hogarli-listings-template.csv');
    const table = parseCsv(CSV_TEMPLATE).map((r) => r.map((c) => (/^-?\d+(\.\d+)?$/.test(c) ? Number(c) : c)));
    downloadBlob(writeXlsx(table, 'Listings'), 'hogarli-listings-template.xlsx');
  }

  // попередній перегляд файлу — сторінками, а не обрізаний до 500 рядків
  const pgPlans = usePaged(plans.filter((p) => filter === 'all' || p.kind === filter), filter);

  if (setupError) return <div className="panel"><h3>{t('Import listings')}</h3><p className="muted">{setupError}</p></div>;

  const shown = pgPlans.rows;
  const pending = counts.new + counts.update;
  const failed = results?.filter((r) => !r.ok) ?? [];
  const sentForReview = results?.filter((r) => r.ok && r.action === 'new' && r.review === 'pending').length ?? 0;

  return (
    <div className="panel imp">
      <h3 style={{ marginBottom: 4 }}>{t('Import & export')}</h3>
      <p className="muted small" style={{ marginBottom: 14 }}>
        {t('Load your listings from Excel, CSV or a Kyero v3 XML feed. Each listing is matched by its reference (external ID): new references become new listings, known ones are updated. Run it again any time — nothing is duplicated.')}
        {existing && existing.length > 0 && ` ${t('You have {n} imported listings.', { n: existing.length })}`}
      </p>

      <div className="crm-tabs dash-scope" role="tablist">
        <button type="button" role="tab" aria-selected={source === 'csv'} className={`crm-tab ${source === 'csv' ? 'is-on' : ''}`} onClick={() => setSource('csv')}>{t('Upload file')}</button>
        <button type="button" role="tab" aria-selected={source === 'feed'} className={`crm-tab ${source === 'feed' ? 'is-on' : ''}`} onClick={() => setSource('feed')}>{t('Feeds')}</button>
        <button type="button" role="tab" aria-selected={source === 'api'} className={`crm-tab ${source === 'api' ? 'is-on' : ''}`} onClick={() => setSource('api')}>{t('API')}</button>
        <span className="crm-tabs__sep" aria-hidden />
        <button type="button" role="tab" aria-selected={source === 'export'} className={`crm-tab ${source === 'export' ? 'is-on' : ''}`} onClick={() => setSource('export')}>{t('Export')}</button>
      </div>

      {source === 'export' ? <ExportPanel canAgency={canAgency} isAdmin={isAdmin} /> : source === 'api' ? <ApiKeys isAdmin={isAdmin} /> : source === 'csv' ? (
        <div className="imp-source">
          <button type="button" className="btn btn--ghost" disabled={busy} onClick={() => fileInput.current?.click()}>
            <Icon name="plus" size={16} /> {t('Choose file')}
          </button>
          <button type="button" className="link-btn small" onClick={() => downloadTemplate('xlsx')}>
            <Icon name="download" size={14} /> {t('Excel template')}
          </button>
          <button type="button" className="link-btn small" onClick={() => downloadTemplate('csv')}>
            <Icon name="download" size={14} /> {t('CSV template')}
          </button>
          <input ref={fileInput} type="file" hidden accept=".csv,.xlsx,.xml,text/csv,text/xml,application/xml,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            onChange={(e) => { const f = e.target.files?.[0]; if (f) pickFile(f); e.target.value = ''; }} />
          <span className="tiny muted" style={{ flexBasis: '100%' }}>
            {t('Excel (.xlsx), CSV or Kyero XML. Any column names work — you match them to Hogarli fields in the next step, and we remember your choice. Empty cells leave the current value alone.')}
          </span>
        </div>
      ) : (
        <>
        <FeedSync isAdmin={isAdmin} />
        <h4 className="feeds__title feeds__once">{t('Check a feed once')}</h4>
        <div className="imp-source">
          <input className="input" type="url" value={feedUrl} onChange={(e) => setFeedUrl(e.target.value)}
            placeholder="https://your-crm.com/feeds/kyero.xml" style={{ flex: 1, minWidth: 220 }} />
          <button type="button" className="btn" disabled={busy || !feedUrl.trim()} onClick={loadFeed}>
            {t(busy && !progress ? 'Loading…' : 'Load feed')}
          </button>
          <span className="tiny muted" style={{ flexBasis: '100%' }}>
            {t('Load a feed to preview what would change and import it by hand, without connecting it.')}
          </span>
        </div>
        </>
      )}

      {source !== 'export' && source !== 'api' && loaded && existing && (
        <div className="imp-preview">
          <div className="imp-sum">
            <b className="small">{loaded.name}</b>
            {lastTable && lastTable.name === loaded.name && (
              <button type="button" className="link-under small" disabled={busy} onClick={() => setMapping(lastTable)}>{t('Change columns')}</button>
            )}
            {(['all', 'new', 'update', 'same', 'error'] as const).map((k) => (
              <button key={k} type="button" className={`chip-btn ${filter === k ? 'is-on' : ''}`} onClick={() => setFilter(k)}>
                {k === 'all' ? t('All {n}', { n: plans.length }) : `${t(KIND_LABEL[k])} ${counts[k]}`}
              </button>
            ))}
          </div>
          {loaded.note && <p className="small imp-warn">{loaded.note}</p>}

          <div className="imp-table-wrap">
            <table className="table imp-table">
              <thead><tr><th>{t('Ref')}</th><th>{t('Listing')}</th><th>{t('Price')}</th><th>{t('Result')}</th></tr></thead>
              <tbody>
                {shown.map((p) => (
                  <tr key={`${p.row.line}-${p.row.externalId}`}>
                    <td className="tiny">{p.row.externalId || `row ${p.row.line}`}</td>
                    <td>
                      <div className="imp-title">{p.row.title || '—'}</div>
                      <div className="tiny muted">
                        {[p.row.neighborhood, p.row.type, p.row.deal, p.row.photos && t('{n} photos', { n: p.row.photos.length })].filter(Boolean).join(' · ')}
                      </div>
                    </td>
                    <td className="small">{p.row.price ? fmtUsd(p.row.price) : '—'}</td>
                    <td>
                      <span className={`pill ${KIND_PILL[p.kind]}`}>{t(KIND_LABEL[p.kind])}</span>
                      {p.kind === 'update' && (
                        <div className="tiny muted">{[...new Set(p.fields.map((f) => FIELD_LABEL[f]))].join(', ')}</div>
                      )}
                      {p.kind === 'error' && <div className="tiny imp-err">{p.message && t(p.message)}</div>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {pgPlans.pager}
          </div>

          {missing.length > 0 && (
            <label className="imp-check small">
              <input type="checkbox" checked={unpublish} onChange={(e) => setUnpublish(e.target.checked)} />
              Unpublish {missing.length} imported {missing.length === 1 ? 'listing that is' : 'listings that are'} no longer in this feed
            </label>
          )}

          <p className="tiny muted">
            {t('New listings go through the usual check: verified agents publish straight away, others after a quick review. Rows with errors are skipped.')}
          </p>
          <div className="chip-row">
            <button type="button" className="btn btn--primary" disabled={busy || (!pending && !(unpublish && missing.length))} onClick={apply}>
              {progress ? t('Saving {done} of {total}…', { done: progress.done, total: progress.total })
                : pending ? t(pending === 1 ? 'Import {n} listing' : 'Import {n} listings', { n: pending }) : t(unpublish && missing.length ? 'Unpublish' : 'Nothing to import')}
            </button>
            <button type="button" className="btn btn--ghost" disabled={busy} onClick={() => { setLoaded(null); setResults(null); }}>{t('Clear')}</button>
          </div>
          {progress && (
            <div className="imp-bar" role="progressbar" aria-valuenow={progress.done} aria-valuemax={progress.total}>
              <span style={{ width: `${progress.total ? (100 * progress.done) / progress.total : 100}%` }} />
            </div>
          )}
        </div>
      )}

      {mapping && (
        <ColumnMapper name={mapping.name} table={mapping.table} initial={mapping.map}
          onClose={() => setMapping(null)} onApply={(map) => applyMap(mapping.name, mapping.table, map)} />
      )}

      {source !== 'export' && results && (
        <div className="imp-result">
          <p className="small">
            <b>{t('Done.')}</b> {t('{n} created', { n: results.filter((r) => r.ok && r.action === 'new').length })}
            {sentForReview > 0 && ` (${t('{n} waiting for review', { n: sentForReview })})`}, {t('{n} updated', { n: results.filter((r) => r.ok && r.action === 'update').length })}
            {failed.length > 0 && `, ${t('{n} failed', { n: failed.length })}`}.
          </p>
          {failed.length > 0 && (
            <ul className="imp-errors small">
              {failed.slice(0, 100).map((r, i) => <li key={i}><b>{r.externalId || t('row {n}', { n: r.line })}</b>: {r.error}</li>)}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * Крок «Match columns»: колонка файлу (з прикладами значень) → поле Hogarli.
 * Угадане за назвою вже вибране; одна колонка — одне поле.
 */
function ColumnMapper({ name, table, initial, onClose, onApply }: {
  name: string;
  table: string[][];
  initial: ColumnMap;
  onClose: () => void;
  onApply: (map: ColumnMap) => void;
}) {
  const t = useT();
  const head = table[0];
  // індекс колонки → поле
  const [byCol, setByCol] = useState<Record<number, MapField | ''>>(() => {
    const out: Record<number, MapField | ''> = {};
    for (const [f, i] of Object.entries(initial)) if (i !== undefined) out[i as number] = f as MapField;
    return out;
  });
  const used = new Set(Object.values(byCol).filter(Boolean));
  const samples = (i: number) => table.slice(1).map((r) => r[i] ?? '').filter(Boolean).slice(0, 3);
  const pg = usePaged(head.map((h, i) => ({ h, i })), name);

  function apply() {
    const map: ColumnMap = {};
    for (const [i, f] of Object.entries(byCol)) if (f) map[f] = Number(i);
    onApply(map);
  }

  return (
    <AdminModal title={t('Match columns')} sub={t('{name} · {n} rows', { name, n: table.length - 1 })} onClose={onClose} wide>
      <p className="small muted" style={{ marginTop: 0 }}>
        {t('Tell us what each column of your file means. Columns set to “Skip” are not imported. The reference (external ID) is required: it is how we recognise the listing next time.')}
      </p>
      <table className="table imp-map">
        <thead><tr><th>{t('Column in your file')}</th><th>{t('Examples')}</th><th>{t('Hogarli field')}</th></tr></thead>
        <tbody>
          {pg.rows.map(({ h, i }) => (
            <tr key={i}>
              <td><b>{h || t('Column {n}', { n: i + 1 })}</b></td>
              <td data-label={t('Examples')} className="small muted"><span className="imp-map__ex">{samples(i).join(' · ') || '—'}</span></td>
              <td data-label={t('Hogarli field')}>
                <Select className="input input--sm" value={byCol[i] ?? ''} aria-label={t('Hogarli field for {col}', { col: h })}
                  onChange={(e) => setByCol((m) => ({ ...m, [i]: e.target.value as MapField | '' }))}>
                  <option value="">{t('Skip')}</option>
                  {MAP_FIELDS.map((f) => (
                    <option key={f.field} value={f.field} disabled={used.has(f.field) && byCol[i] !== f.field}>
                      {t(f.label)}{f.required ? ' *' : ''}
                    </option>
                  ))}
                </Select>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {pg.pager}
      {!used.has('externalId') && <p className="small imp-warn">{t('Choose the column with the reference (external ID)')}</p>}
      <div className="adm-modal__foot">
        <button type="button" className="link-under" onClick={onClose}>{t('Cancel')}</button>
        <button type="button" className="btn btn--primary" disabled={!used.has('externalId')} onClick={apply}>{t('Continue')}</button>
      </div>
    </AdminModal>
  );
}
