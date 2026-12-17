'use client';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import Icon from './Icon';
import { toast } from './Toaster';
import { fmtDate } from '@/lib/format';
import { LEAD_STAGES, LOST_REASONS, leadCode, leadStageLabel, leadsCsv, leadsTable, stageTone } from '@/lib/leadFunnel';
import { downloadBlob, writeXlsx } from '@/lib/xlsxWrite';
import { contactPrefShort, fmtVisit } from '@/lib/visits';
import type { Agent, Lead, LeadEvent, LeadStatus } from '@/lib/types';
import { useT } from './LangProvider';
import type { T } from '@/lib/i18n';
import { QuickReply, RemindButton, RemindPill } from './LeadQuickActions';
import { SkRows } from './Skeleton';
import { usePaged } from './usePaged';
import EmptyState from './EmptyState';
import Select from './Select';
import { formatPhone, telLink } from '@/lib/phone';

const DAY = 24 * 60 * 60 * 1000;
const CHANNELS: [Lead['channel'], string][] = [['form', 'Form'], ['whatsapp', 'WhatsApp'], ['visit', 'Visit or viewing']];

/**
 * Заявки ріелтора як маленька CRM: воронка зі стадіями, фільтри й пошук, історія з нотатками,
 * перепризначення в агенції та вивантаження в CSV. Фільтрує на клієнті — кабінет і так
 * вантажить усі заявки (RLS віддає ріелтору його, власнику — по агенції).
 */
export default function LeadsCrm({ leads, meId, meName = '', isOwner, agencyId, members, onChanged }: {
  leads: Lead[];
  meId: string;
  meName?: string;
  isOwner: boolean;
  /** активна команда: перепризначати можна лише її заявки і лише на її ріелторів */
  agencyId: string | null;
  members: Agent[];
  onChanged: () => void;
}) {
  const t = useT();
  const [q, setQ] = useState('');
  const [stage, setStage] = useState<'' | 'open' | LeadStatus>('');
  const [channel, setChannel] = useState('');
  const [agent, setAgent] = useState('');
  const [object, setObject] = useState('');
  const [period, setPeriod] = useState('');
  // межа періоду рахується в момент вибору, а не на кожен рендер
  const [since, setSince] = useState(0);
  const [openId, setOpenId] = useState<string | null>(null);
  // «перезвонить сегодня»: нагадування до кінця дня, ще не закриті заявки
  const [dueOnly, setDueOnly] = useState(false);
  const [dayEnd] = useState(() => { const d = new Date(); d.setHours(23, 59, 59, 999); return d.getTime(); });
  const isDue = (l: Lead) => !!l.remindAt && l.status !== 'deal' && l.status !== 'lost' && Date.parse(l.remindAt) <= dayEnd;

  const agentName = (id: string) =>
    id === meId ? t('Me') : members.find((m) => m.id === id)?.name || leads.find((l) => l.agentId === id)?.agentName || '—';

  const counts = useMemo(() => {
    const c = Object.fromEntries(LEAD_STAGES.map(([k]) => [k, 0])) as Record<LeadStatus, number>;
    for (const l of leads) c[l.status] = (c[l.status] ?? 0) + 1;
    return c;
  }, [leads]);

  const agents = useMemo(() => [...new Set(leads.map((l) => l.agentId))], [leads]);
  // обʼєкт фільтра: ЖК цілком або окреме оголошення
  const objects = useMemo(() => {
    const m = new Map<string, string>();
    for (const l of leads) {
      if (l.developmentSlug) m.set(`d:${l.developmentSlug}`, l.developmentName);
      else m.set(`l:${l.listingId}`, l.listingTitle || t('Listing'));
    }
    return [...m].sort((a, b) => a[1].localeCompare(b[1]));
  }, [leads, t]);

  const filtering = Boolean(q || stage || channel || agent || object || period || dueOnly);
  const dueCount = leads.filter(isDue).length;

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const digits = needle.replace(/[^\d]/g, '');
    return leads.filter((l) => {
      if (dueOnly && !isDue(l)) return false;
      if (stage === 'open' ? l.status === 'deal' || l.status === 'lost' : stage && l.status !== stage) return false;
      if (channel && l.channel !== channel) return false;
      if (agent && l.agentId !== agent) return false;
      if (object && object !== (l.developmentSlug ? `d:${l.developmentSlug}` : `l:${l.listingId}`)) return false;
      if (period && Date.parse(l.createdAt) < since) return false;
      if (needle) {
        const hay = [l.name, l.email, l.message, l.listingTitle, l.developmentName, l.lostReason, leadCode(l.id)].join(' ').toLowerCase();
        const phoneHit = digits.length >= 3 && l.phone.replace(/[^\d]/g, '').includes(digits);
        if (!hay.includes(needle) && !phoneHit) return false;
      }
      return true;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leads, q, stage, channel, agent, object, period, since, dueOnly, dayEnd]);
  const { rows: pageRows, pager } = usePaged(shown, [q, stage, channel, agent, object, period, dueOnly].join('|'));

  function reset() {
    setQ(''); setStage(''); setChannel(''); setAgent(''); setObject(''); setPeriod(''); setDueOnly(false);
  }

  function exportCsv() {
    downloadBlob(new Blob([leadsCsv(shown, agentName)], { type: 'text/csv;charset=utf-8' }), `enquiries-${new Date().toISOString().slice(0, 10)}.csv`);
  }
  function exportXlsx() {
    downloadBlob(writeXlsx(leadsTable(shown, agentName), 'Enquiries'), `enquiries-${new Date().toISOString().slice(0, 10)}.xlsx`);
  }

  const open = leads.length - counts.deal - counts.lost;

  return (
    <div className="panel">
      <div className="fgroup__head">
        <div>
          <h3 style={{ marginBottom: 4 }}>{t('Buyer enquiries')}</h3>
          <p className="muted small" style={{ margin: 0 }}>
            {t(isOwner ? 'Everything that came in for your agency. Reassign an enquiry to the right agent from its card.' : 'Enquiries assigned to you.')}
          </p>
        </div>
        {leads.length > 0 && (
          <div className="chip-row">
            <button type="button" className="btn btn--sm btn--ghost" onClick={exportXlsx} title={t('Download the enquiries shown below as an Excel file')}>
              <Icon name="download" size={16} /> {t('Excel')}
            </button>
            <button type="button" className="btn btn--sm btn--ghost" onClick={exportCsv}>
              <Icon name="download" size={16} /> {t('CSV')}
            </button>
          </div>
        )}
      </div>

      {leads.length === 0 ? (
        <EmptyState icon={<Icon name="inbox" size={32} />} title={t('No enquiries yet')} />
      ) : (
        <>
          {/* стадії як вкладки: один рядок замість окремої плитки на кожну стадію */}
          <div className="crm-tabs" role="group" aria-label={t('Pipeline')}>
            <button type="button" className={`crm-tab ${!stage ? 'is-on' : ''}`} aria-pressed={!stage} onClick={() => setStage('')}>
              {t('All')} <span className="crm-tab__n">{leads.length}</span>
            </button>
            <button type="button" className={`crm-tab ${stage === 'open' ? 'is-on' : ''}`} aria-pressed={stage === 'open'}
              onClick={() => setStage(stage === 'open' ? '' : 'open')}>
              {t('In progress')} <span className="crm-tab__n">{open}</span>
            </button>
            <span className="crm-tabs__sep" aria-hidden />
            {LEAD_STAGES.map(([k, label]) => (
              <button key={k} type="button" aria-pressed={stage === k}
                className={`crm-tab crm-tab--${k} ${stage === k ? 'is-on' : ''} ${counts[k] ? '' : 'is-zero'}`}
                onClick={() => setStage(stage === k ? '' : k)}>
                {t(label)} <span className="crm-tab__n">{counts[k]}</span>
              </button>
            ))}
            {dueCount > 0 && (
              <button type="button" className={`crm-due ${dueOnly ? 'is-on' : ''}`} aria-pressed={dueOnly} onClick={() => setDueOnly(!dueOnly)}>
                <Icon name="bell" size={15} /> {t(dueCount === 1 ? '{n} call back today' : '{n} call backs today', { n: dueCount })}
              </button>
            )}
          </div>

          <div className="dash-filters">
            <div className="dash-filters__search">
              <Icon name="search" size={17} />
              <input className="input" type="search" value={q} onChange={(e) => setQ(e.target.value)}
                placeholder={t('Search by name, phone, email, property or message')} aria-label={t('Search enquiries')} />
            </div>
            <Select className="input" value={channel} onChange={(e) => setChannel(e.target.value)} aria-label={t('Channel')}>
              <option value="">{t('Any channel')}</option>
              {CHANNELS.map(([k, label]) => <option key={k} value={k}>{t(label)}</option>)}
            </Select>
            {objects.length > 1 && (
              <Select className="input" value={object} onChange={(e) => setObject(e.target.value)} aria-label={t('Property')}>
                <option value="">{t('All properties')}</option>
                {objects.map(([k, name]) => <option key={k} value={k}>{k.startsWith('d:') ? t('{name} (development)', { name }) : name}</option>)}
              </Select>
            )}
            {agents.length > 1 && (
              <Select className="input" value={agent} onChange={(e) => setAgent(e.target.value)} aria-label={t('Agent')}>
                <option value="">{t('All agents')}</option>
                {agents.map((id) => <option key={id} value={id}>{agentName(id)}</option>)}
              </Select>
            )}
            <Select className="input" value={period} aria-label={t('Period')}
              onChange={(e) => { setPeriod(e.target.value); setSince(Date.now() - Number(e.target.value) * DAY); }}>
              <option value="">{t('Any time')}</option>
              <option value="7">{t('Last 7 days')}</option>
              <option value="30">{t('Last 30 days')}</option>
              <option value="90">{t('Last 90 days')}</option>
            </Select>
          </div>
          <div className="dash-filters__sum small muted">
            {filtering ? t('{n} of {total} enquiries', { n: shown.length, total: leads.length }) : t('{total} enquiries', { total: leads.length })}
            {filtering && <> · <button type="button" className="link-btn" onClick={reset}>{t('Clear filters')}</button></>}
          </div>

          {shown.length === 0 ? (
            <EmptyState icon={<Icon name="search" size={32} />} title={t('Nothing matches these filters.')}><button type="button" className="btn" onClick={reset}>{t('Clear filters')}</button></EmptyState>
          ) : (
            <div className="crm-list">
              <div className="crm-head" aria-hidden>
                <span>{t('Buyer')}</span><span>{t('Interested in')}</span><span>{t('Received')}</span><span>{t('Stage')}</span><span />
              </div>
              {pageRows.map((l) => (
                <LeadRow key={l.id} lead={l} meId={meId} meName={meName} agentName={agentName}
                  canAssign={isOwner && !!agencyId && l.agencyId === agencyId}
                  members={members} expanded={openId === l.id}
                  onToggle={() => setOpenId(openId === l.id ? null : l.id)} onChanged={onChanged} />
              ))}
            </div>
          )}
          {pager}
        </>
      )}
    </div>
  );
}

async function patchLead(id: string, patch: Record<string, unknown>, t: T) {
  const res = await fetch(`/api/leads/${id}`, {
    method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(patch),
  });
  const d = await res.json().catch(() => ({}));
  if (!res.ok) toast(d.error ?? t('Not allowed'));
  return res.ok;
}

function LeadRow({ lead: l, meId, meName, agentName, canAssign, members, expanded, onToggle, onChanged }: {
  lead: Lead; meId: string; meName: string; agentName: (id: string) => string; canAssign: boolean; members: Agent[];
  expanded: boolean; onToggle: () => void; onChanged: () => void;
}) {
  const t = useT();
  // «Lost» спершу питає причину і лише тоді зберігає
  const [askLost, setAskLost] = useState(false);

  async function setStage(status: LeadStatus) {
    if (status === l.status) return;
    if (status === 'lost') { setAskLost(true); return; }
    if (await patchLead(l.id, { status }, t)) { toast(t('Moved to {stage}', { stage: t(leadStageLabel(status)) })); onChanged(); }
  }

  const live = l.status !== 'deal' && l.status !== 'lost';
  const initials = l.name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?';
  const hasExtra = Boolean(l.message || l.visitAt || (l.remindAt && live) || (l.status === 'lost' && l.lostReason));

  return (
    <div className={`crm-row ${expanded ? 'is-open' : ''}`}>
      <div className="crm-row__main">
        <div className="crm-row__who">
          <span className="crm-ava" aria-hidden>{initials}</span>
          <div style={{ minWidth: 0 }}>
            <div className="crm-row__name">
              <b>{l.name}</b>
              {l.channel === 'whatsapp' && <span className="pill pill--off">{t('WhatsApp')}</span>}
              {l.source === 'widget' && <span className="pill pill--off">{t('Website widget')}</span>}
            </div>
            <div className="crm-row__contact tiny muted">
              {l.phone && <a href={telLink(l.phone)}>{formatPhone(l.phone)}</a>}
              {l.phone && l.email && ' · '}
              {l.email && <a href={`mailto:${l.email}`}>{l.email}</a>}
            </div>
          </div>
        </div>

        <div className="crm-row__obj small">
          {l.channel === 'visit' && l.developmentSlug
            ? <Link href={`/developments/${l.developmentSlug}`}>{l.developmentName}</Link>
            : <Link href={`/listings/${l.listingId}`}>{l.listingTitle || t('the listing')}</Link>}
          {l.agentId !== meId && <div className="tiny muted">{t('agent: {name}', { name: agentName(l.agentId) })}</div>}
        </div>

        <div className="crm-row__date small muted">
          {fmtDate(l.createdAt)}
          <div className="tiny" title={t('Hogarli code: the buyer names it at the sales office')}>{leadCode(l.id)}</div>
        </div>

        <div className="crm-row__stage">
          <Select className={`crm-stage ${stageTone(l.status)}`} value={l.status} aria-label={t('Stage')}
            onChange={(e) => setStage(e.target.value as LeadStatus)}>
            {LEAD_STAGES.map(([k, label]) => <option key={k} value={k}>{t(label)}</option>)}
          </Select>
        </div>

        <div className="crm-row__act">
          {/* анонімний перехід у WhatsApp номера не лишає — дзвонити нікуди */}
          {l.phone && (
            <>
              <QuickReply lead={l} agentName={agentName(l.agentId) === t('Me') ? meName : agentName(l.agentId)} />
              <a className="btn btn--sm btn--ghost btn--icon" title={t('Call')} aria-label={t('Call')} href={telLink(l.phone)}>
                <Icon name="phone" size={16} />
              </a>
            </>
          )}
          <RemindButton lead={l} onChanged={onChanged} />
          <button type="button" className={`btn btn--sm btn--ghost btn--icon crm-row__more ${expanded ? 'is-on' : ''}`}
            aria-expanded={expanded} onClick={onToggle} title={t('Notes & history')} aria-label={t('Notes & history')}>
            <Icon name="chevron" size={16} />
          </button>
        </div>
      </div>

      {hasExtra && (
        <div className="crm-row__extra">
          {(l.remindAt && live || (l.status === 'lost' && l.lostReason)) && (
            <div className="crm-row__flags">
              {l.remindAt && live && <RemindPill at={l.remindAt} />}
              {l.status === 'lost' && l.lostReason && <span className="pill pill--warn">{l.lostReason}</span>}
            </div>
          )}
          {l.visitAt && <VisitLine lead={l} />}
          {l.message && <p className={`crm-row__msg small ${expanded ? 'is-full' : ''}`}>{l.message}</p>}
        </div>
      )}

      {askLost && (
        <LostForm onCancel={() => setAskLost(false)} onSave={async (reason) => {
          if (await patchLead(l.id, { status: 'lost', lostReason: reason }, t)) {
            setAskLost(false); toast(t('Marked as lost')); onChanged();
          }
        }} />
      )}

      {expanded && <LeadDetail lead={l} canAssign={canAssign} members={members} agentName={agentName} onChanged={onChanged} />}
    </div>
  );
}

function LostForm({ initial = '', onSave, onCancel }: { initial?: string; onSave: (r: string) => void; onCancel: () => void }) {
  const t = useT();
  const preset = LOST_REASONS.includes(initial) ? initial : initial ? 'other' : '';
  const [pick, setPick] = useState(preset);
  const [other, setOther] = useState(preset === 'other' ? initial : '');
  const reason = pick === 'other' ? other.trim() : pick;
  return (
    <form className="crm-lost" onSubmit={(e) => { e.preventDefault(); if (reason) onSave(reason); }}>
      <span className="small"><b>{t('Why was it lost?')}</b></span>
      <Select className="input input--sm" value={pick} onChange={(e) => setPick(e.target.value)} aria-label={t('Reason')} autoFocus>
        <option value="">{t('Choose a reason…')}</option>
        {LOST_REASONS.map((r) => <option key={r} value={r}>{t(r)}</option>)}
        <option value="other">{t('Other…')}</option>
      </Select>
      {pick === 'other' && (
        <input className="input input--sm" value={other} maxLength={300} placeholder={t('Reason')}
          onChange={(e) => setOther(e.target.value)} aria-label={t('Other reason')} />
      )}
      <button className="btn btn--sm btn--primary" disabled={!reason}>{t('Save')}</button>
      <button type="button" className="btn btn--sm btn--ghost" onClick={onCancel}>{t('Cancel')}</button>
    </form>
  );
}

/** Розгорнута заявка: відповідальний, причина програшу, нотатка й історія */
function LeadDetail({ lead: l, canAssign, members, agentName, onChanged }: {
  lead: Lead; canAssign: boolean; members: Agent[]; agentName: (id: string) => string; onChanged: () => void;
}) {
  const t = useT();
  const [events, setEvents] = useState<LeadEvent[] | null>(null);
  const [available, setAvailable] = useState(true);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [editLost, setEditLost] = useState(false);
  const [tick, setTick] = useState(0);

  // історія перечитується після кожної зміни заявки (стадія, агент) і після нотатки
  const stamp = `${l.status}|${l.agentId}|${l.lostReason}|${tick}`;
  useEffect(() => {
    let live = true;
    fetch(`/api/leads/${l.id}/events`).then((r) => r.json()).then((d) => {
      if (!live) return;
      setEvents(d.items ?? []);
      setAvailable(d.available !== false);
    }).catch(() => live && setEvents([]));
    return () => { live = false; };
  }, [l.id, stamp]);

  async function addNote(e: React.FormEvent) {
    e.preventDefault();
    if (!note.trim()) return;
    setBusy(true);
    const res = await fetch(`/api/leads/${l.id}/events`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ body: note }),
    });
    setBusy(false);
    const d = await res.json().catch(() => ({}));
    if (!res.ok) return toast(d.error ?? t('Could not save the note'));
    setNote(''); setTick((t) => t + 1);
  }

  async function reassign(agentId: string) {
    if (!agentId || agentId === l.agentId) return;
    if (await patchLead(l.id, { agentId }, t)) { toast(t('Assigned to {name}', { name: agentName(agentId) })); onChanged(); }
  }

  const team = members.filter((m) => m.active !== false);

  return (
    <div className="crm-detail">
      <div className="crm-detail__side">
        {canAssign && team.length > 1 && (
          <label className="field">
            <span className="small muted">{t('Assigned agent')}</span>
            <Select className="input input--sm" value={l.agentId} onChange={(e) => reassign(e.target.value)}>
              {!team.some((m) => m.id === l.agentId) && <option value={l.agentId}>{agentName(l.agentId)}</option>}
              {team.map((m) => <option key={m.id} value={m.id}>{m.name || t('Agent')}{m.isOwner ? ` (${t('owner')})` : ''}</option>)}
            </Select>
          </label>
        )}
        {l.status === 'lost' && (editLost
          ? <LostForm initial={l.lostReason} onCancel={() => setEditLost(false)} onSave={async (reason) => {
              if (await patchLead(l.id, { status: 'lost', lostReason: reason }, t)) { setEditLost(false); onChanged(); }
            }} />
          : <div className="small">
              <span className="muted">{t('Lost reason:')} </span>{l.lostReason || '—'}{' '}
              <button type="button" className="link-btn small" onClick={() => setEditLost(true)}>{t('Edit')}</button>
            </div>)}
      </div>

      {available ? (
        <form className="crm-note" onSubmit={addNote}>
          <textarea className="input" rows={2} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)}
            placeholder={t('Add a note: what you discussed, next step, budget…')} aria-label={t('Note')} />
          <button className="btn btn--sm btn--primary" disabled={busy || !note.trim()}>{t('Add note')}</button>
        </form>
      ) : (
        <p className="tiny muted">{t('Notes and history will appear once the database update is applied.')}</p>
      )}

      <ol className="crm-timeline">
        {[...(events ?? [])].reverse().map((e) => (
          <li key={e.id} className={`crm-timeline__item crm-timeline__item--${e.kind}`}>
            <div className="small">{describe(e, agentName, t)}</div>
            {e.kind === 'note' && <p className="small" style={{ margin: '2px 0 0', whiteSpace: 'pre-line' }}>{e.body}</p>}
            <div className="tiny muted">
              {fmtStamp(e.createdAt)}{e.actorName && ` · ${e.actorName}`}{!e.actorId && e.kind === 'assign' && ' · automatic'}
            </div>
          </li>
        ))}
        <li className="crm-timeline__item">
          <div className="small">{t(l.channel === 'whatsapp' ? 'Enquiry received via WhatsApp' : l.channel === 'visit' ? (l.developmentName ? 'Enquiry received (office visit booking)' : 'Enquiry received (viewing booking)') : 'Enquiry received')}</div>
          <div className="tiny muted">{fmtStamp(l.createdAt)}</div>
        </li>
        {events === null && <li><SkRows n={2} title={false} /></li>}
      </ol>
    </div>
  );
}

function describe(e: LeadEvent, agentName: (id: string) => string, t: T) {
  if (e.kind === 'note') return <b>{t('Note')}</b>;
  if (e.kind === 'assign') {
    return <>{t('Reassigned from')} <b>{agentName(e.from)}</b> {t('to')} <b>{agentName(e.to)}</b>{e.body === 'Round-robin' && ` (${t('round-robin')})`}</>;
  }
  return <>{t('Stage:')} {t(leadStageLabel(e.from))} → <b>{t(leadStageLabel(e.to))}</b>{e.to === 'lost' && e.body && ` · ${e.body}`}</>;
}

const fmtStamp = (iso: string) =>
  new Date(iso).toLocaleString('en-US', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

/** Запис на візит: коли прийде, що цікавить і як зручніше звʼязатись */
function VisitLine({ lead }: { lead: Lead }) {
  const t = useT();
  const past = new Date(lead.visitAt!) < new Date();
  return (
    <div className="lead__visit">
      <span className={`pill ${past ? 'pill--off' : 'pill--on'}`}>
        <Icon name="calendar" size={14} /> {t(lead.developmentName ? 'Office visit' : 'Viewing')} · {fmtVisit(lead.visitAt!)}
      </span>
      {lead.contactVia && <span className="tiny muted">{t('Prefers {via}', { via: t(contactPrefShort(lead.contactVia)) })}</span>}
      {lead.interests.length > 0 && (
        <div className="lead__tags">{lead.interests.map((x) => <span key={x} className="tag">{x}</span>)}</div>
      )}
    </div>
  );
}
