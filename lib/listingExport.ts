/**
 * Експорт оголошень у таблицю (CSV / XLSX). Назви колонок збігаються з тими, що читає імпорт
 * (lib/listingImport.ts): файл можна поправити в Excel і завантажити назад — за external_id.
 */
import { SITE_URL } from './site';
import { SQFT_PER_M2 } from './format';
import { statusLabel } from './units';

type Row = Record<string, unknown>;
export type ExportCell = string | number | null;

export const LISTING_EXPORT_HEAD = [
  'external_id', 'hogarli_id', 'title', 'deal', 'type', 'status', 'published', 'review', 'price', 'beds', 'baths',
  'sqft', 'm2', 'lot_acres', 'year', 'hoa', 'island', 'neighborhood', 'address', 'latitude', 'longitude',
  'description', 'description_es', 'photos', 'photo_count', 'oceanfront', 'tags', 'video', 'tour',
  'development', 'unit_no', 'floor', 'agent', 'views', 'created_at', 'updated_at', 'hogarli_url', 'source_url',
] as const;

const num = (v: unknown) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
const pos = (v: unknown) => { const n = num(v); return n ? n : null; };
const str = (v: unknown) => (v === null || v === undefined ? '' : String(v));
const list = (v: unknown) => (Array.isArray(v) ? v.map(String).filter(Boolean) : []);

/** Рядок з бази (select *) → комірки в порядку LISTING_EXPORT_HEAD */
export function listingExportRow(r: Row): ExportCell[] {
  const sqft = pos(r.sqft);
  const photos = list(r.photos);
  const dev = r.development as { name?: string } | null;
  return [
    str(r.external_id), str(r.id), str(r.title), str(r.deal), str(r.type), statusLabel(str(r.status) || 'available'),
    r.active ? 'yes' : 'no', str(r.review || 'approved'), pos(r.price), num(r.beds), num(r.baths),
    sqft, sqft ? Math.round(sqft / SQFT_PER_M2) : null, pos(r.lot_acres), pos(r.year), pos(r.hoa),
    str(r.island), str(r.neighborhood), str(r.address), num(r.lat), num(r.lng),
    str(r.body), str(r.body_es), photos.join(' | '), photos.length, r.oceanfront ? 'yes' : 'no', list(r.tags).join(' | '),
    str(r.video), str(r.tour), str(dev?.name), str(r.unit_no), num(r.floor), str(r.agent_name), num(r.views) ?? 0,
    str(r.created_at).slice(0, 10), str(r.updated_at).slice(0, 10), `${SITE_URL}/listings/${str(r.id)}`, str(r.source_url),
  ];
}
