/**
 * Автосинхронізація фіда агенції (міграція 0096). Працює на сервері без користувача:
 * тягне фід, порівнює з уже імпортованим (planImport — той самий, що в ручному імпорті),
 * пише через функції з секретом і записує звіт у import_runs.
 *
 * Захист від поламаного фіда: порожній фід нічого не змінює, а якщо зникло більше половини
 * оголошень цього фіда за раз — нові й оновлені пишемо, але нічого не знімаємо (статус guarded).
 */
import { parseXml, findAll } from './miniXml';
import { planImport, newListingInput, rowsFromKyero, type ImportField, type ImportRow, type ImportedListing } from './listingImport';
import { notifySecret } from './notify';
import { islandFor } from './regions';
import { decodeXml, fetchPublic, readCapped } from './safeFetch';
import { supabaseAnon } from './supabase/anon';

export type SyncTrigger = 'cron' | 'manual' | 'admin';
export type SyncStatus = 'ok' | 'partial' | 'failed' | 'guarded';
export interface SyncCounts {
  found: number; created: number; updated: number; same: number; errors: number; unpublished: number; restored: number;
}
export interface SyncResult { status: SyncStatus; counts: SyncCounts; message: string; errors: { ref: string; error: string }[] }

type Existing = ImportedListing & { sourceId: string | null; importOff: boolean };

/** Поле рядка імпорту → колонка таблиці listings */
const COLUMN: Record<ImportField, string> = {
  title: 'title', deal: 'deal', type: 'type', price: 'price', beds: 'beds', baths: 'baths', sqft: 'sqft',
  lotAcres: 'lot_acres', year: 'year', hoa: 'hoa', neighborhood: 'neighborhood', address: 'address',
  lat: 'lat', lng: 'lng', text: 'body', photos: 'photos', oceanfront: 'oceanfront', tags: 'tags', sourceUrl: 'source_url',
};

function columnsOf(row: Partial<ImportRow>, fields: ImportField[]) {
  const out: Record<string, unknown> = {};
  for (const f of fields) if (row[f] !== undefined) out[COLUMN[f]] = row[f];
  if (typeof row.neighborhood === 'string' && fields.includes('neighborhood')) out.island = islandFor(row.neighborhood);
  return out;
}

const NEW_FIELDS = Object.keys(COLUMN) as ImportField[];
const chunks = <T,>(list: T[], size: number) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));

class SyncFail extends Error {}

/** Один запуск одного фіда. Звіт завжди пишеться в журнал, навіть коли фід не відкрився. */
export async function runImportSource(sourceId: string, trigger: SyncTrigger): Promise<SyncResult> {
  const secret = notifySecret();
  if (!secret) throw new Error('NOTIFY_SECRET is not set');
  const client = supabaseAnon();
  const started = new Date().toISOString();
  const counts: SyncCounts = { found: 0, created: 0, updated: 0, same: 0, errors: 0, unpublished: 0, restored: 0 };
  const errors: { ref: string; error: string }[] = [];
  let status: SyncStatus = 'ok';
  let message = '';

  const { data: src, error: srcErr } = await client.rpc('import_source_get', { p_secret: secret, p_id: sourceId });
  if (srcErr) throw srcErr;
  if (!src) throw new Error('Feed not found');

  try {
    if (!src.agentOk) throw new SyncFail('The owner of this feed is no longer an active realtor account.');

    const res = await fetchPublic(src.url);
    if (!res) throw new SyncFail('Could not download the feed. Check that the link opens in a browser.');
    if (!res.ok) throw new SyncFail(`The feed answered ${res.status}.`);
    let root;
    try { root = parseXml(decodeXml(await readCapped(res))); } catch (e) {
      throw new SyncFail((e as Error).message.includes('30 MB') ? 'The feed is over 30 MB.' : 'This is not a valid XML file.');
    }
    const { rows, currencyErrors } = rowsFromKyero(findAll(root, 'property'));
    counts.found = rows.length;
    if (!rows.length) {
      status = 'guarded';
      message = 'The feed has no listings right now, so nothing was changed. If your CRM export is broken, it will be picked up on the next run.';
      return { status, counts, message, errors };
    }

    const { data: ex, error: exErr } = await client.rpc('import_existing', { p_secret: secret, p_agent: src.agentId });
    if (exErr) throw exErr;
    const existing = (ex ?? []) as Existing[];
    const plans = planImport(rows, existing);

    // зниклі з фіда: лише ті, що належать цьому фіду
    const refs = new Set(rows.map((r) => r.externalId));
    const mine = existing.filter((e) => e.sourceId === src.id && e.active);
    const missing = mine.filter((e) => !refs.has(e.externalId));
    const guarded = mine.length >= 5 && missing.length > mine.length / 2;
    const unpublish = src.unpublishMissing && !guarded ? missing.map((e) => e.id) : [];

    const newRows: Record<string, unknown>[] = [];
    const updates: { id: string; ref: string; set: Record<string, unknown> }[] = [];
    const seen: string[] = [];
    for (const p of plans) {
      if (p.kind === 'error') errors.push({ ref: p.row.externalId || `#${p.row.line}`, error: p.message });
      else if (p.kind === 'same') { counts.same++; seen.push(p.id); }
      else if (p.kind === 'update') {
        seen.push(p.id);
        updates.push({ id: p.id, ref: p.row.externalId, set: columnsOf(p.row, p.fields) });
      } else {
        const input = newListingInput(p.row);
        newRows.push({ external_id: p.row.externalId, ...columnsOf(input as Partial<ImportRow>, NEW_FIELDS) });
      }
    }
    if (currencyErrors) errors.push({ ref: '', error: `${currencyErrors} listings are priced in another currency — only USD prices are imported.` });

    // перший виклик несе й «є у фіді» / «зняти»; далі — частинами
    const batches = Math.max(1, Math.ceil(newRows.length / 50), Math.ceil(updates.length / 100));
    const newParts = chunks(newRows, 50);
    const updParts = chunks(updates, 100);
    for (let i = 0; i < batches; i++) {
      const { data, error } = await client.rpc('import_write', {
        p_secret: secret, p_source: src.id,
        p_new: newParts[i] ?? [], p_updates: updParts[i] ?? [],
        p_seen: i === 0 ? seen : [], p_unpublish: i === 0 ? unpublish : [],
      });
      if (error) throw error;
      counts.created += (data.created ?? []).length;
      counts.updated += data.updated ?? 0;
      counts.unpublished += data.unpublished ?? 0;
      counts.restored += data.restored ?? 0;
      for (const e of data.errors ?? []) errors.push({ ref: String(e.ref ?? ''), error: String(e.error ?? '') });
    }

    counts.errors = errors.length;
    if (guarded) {
      status = 'guarded';
      message = `${missing.length} of ${mine.length} listings disappeared from the feed at once, so none were unpublished. If they are really sold, unpublish them by hand.`;
    } else if (errors.length) {
      status = 'partial';
      message = `${errors.length} ${errors.length === 1 ? 'row was' : 'rows were'} skipped — see the details.`;
    }
    return { status, counts, message, errors };
  } catch (e) {
    status = 'failed';
    message = e instanceof SyncFail ? e.message : `Sync stopped: ${(e as Error).message ?? 'unknown error'}`;
    counts.errors = errors.length;
    return { status, counts, message, errors };
  } finally {
    await client.rpc('import_log', {
      p_secret: secret, p_source: src.id, p_trigger: trigger, p_status: status, p_started: started,
      p_counts: counts, p_errors: errors.slice(0, 500), p_message: message,
    });
  }
}

/** Фіди, яким час синхронізуватися (щодня) */
export async function dueSources(limit = 20): Promise<string[]> {
  const secret = notifySecret();
  if (!secret) throw new Error('NOTIFY_SECRET is not set');
  const { data, error } = await supabaseAnon().rpc('import_due_sources', { p_secret: secret, p_limit: limit });
  if (error) throw error;
  return (data ?? []) as string[];
}
