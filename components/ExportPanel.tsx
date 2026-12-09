'use client';
import { useState } from 'react';
import Icon from './Icon';
import { useT } from './LangProvider';
import { toast } from './Toaster';
import { goCabinetTab } from '@/lib/cabinetBus';
import { downloadBlob, writeCsv, writeXlsx } from '@/lib/xlsxWrite';

type Scope = 'own' | 'agency' | 'all';
type Format = 'xlsx' | 'csv';

/**
 * Експорт: оголошення в Excel / CSV (ті самі колонки, що читає імпорт) і перехід до заявок.
 * Дані — /api/listings/export, файл складає браузер.
 */
export default function ExportPanel({ canAgency, isAdmin }: { canAgency: boolean; isAdmin: boolean }) {
  const t = useT();
  const [scope, setScope] = useState<Scope>(canAgency ? 'agency' : 'own');
  const [busy, setBusy] = useState<Format | null>(null);

  async function download(format: Format) {
    setBusy(format);
    const res = await fetch(`/api/listings/export?scope=${scope}`).catch(() => null);
    const d = await res?.json().catch(() => ({}));
    setBusy(null);
    if (!res?.ok) return toast(d?.error ?? t('Could not export'));
    if (!d.rows?.length) return toast(t('No listings to export'));
    const table = [d.head as string[], ...(d.rows as (string | number | null)[][])];
    const name = `hogarli-listings-${scope === 'own' ? 'mine' : scope}-${new Date().toISOString().slice(0, 10)}`;
    downloadBlob(format === 'xlsx' ? writeXlsx(table, 'Listings') : writeCsv(table), `${name}.${format}`);
    toast(t('Exported {n} listings', { n: d.rows.length }));
  }

  const scopes: { key: Scope; label: string }[] = [
    { key: 'own', label: 'Mine' },
    ...(canAgency ? [{ key: 'agency' as const, label: 'Whole agency' }] : []),
    ...(isAdmin ? [{ key: 'all' as const, label: 'Everything on Hogarli' }] : []),
  ];

  return (
    <div className="exp">
      <section className="exp-card">
        <div className="exp-card__head">
          <span className="exp-card__ico"><Icon name="home" size={20} /></span>
          <div>
            <h4>{t('Listings')}</h4>
            <p className="small muted">
              {t('Every field, photos as links and the public page of each listing. The columns are the same as in the import: edit prices in Excel and upload the file back — listings with a reference (external ID) are updated, not duplicated.')}
            </p>
          </div>
        </div>
        {scopes.length > 1 && (
          <div className="crm-tabs" role="tablist">
            {scopes.map((s) => (
              <button key={s.key} type="button" role="tab" aria-selected={scope === s.key}
                className={`crm-tab ${scope === s.key ? 'is-on' : ''}`} onClick={() => setScope(s.key)}>{t(s.label)}</button>
            ))}
          </div>
        )}
        <div className="chip-row">
          <button type="button" className="btn btn--primary" disabled={!!busy} onClick={() => download('xlsx')}>
            <Icon name="download" size={18} /> {t(busy === 'xlsx' ? 'Preparing…' : 'Download Excel')}
          </button>
          <button type="button" className="btn btn--ghost" disabled={!!busy} onClick={() => download('csv')}>
            {t(busy === 'csv' ? 'Preparing…' : 'Download CSV')}
          </button>
        </div>
      </section>

      <section className="exp-card">
        <div className="exp-card__head">
          <span className="exp-card__ico"><Icon name="inbox" size={20} /></span>
          <div>
            <h4>{t('Enquiries')}</h4>
            <p className="small muted">
              {t('Download your buyer enquiries to Excel or CSV from the Leads tab. Filters there decide what goes into the file.')}
            </p>
          </div>
        </div>
        <div className="chip-row">
          <button type="button" className="btn btn--ghost" onClick={() => goCabinetTab('leads')}>{t('Open leads')}</button>
        </div>
      </section>
    </div>
  );
}
