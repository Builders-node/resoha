'use client';
import Link from 'next/link';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import Icon from './Icon';
import { fmtNumber } from '@/lib/format';
import { WEEKDAYS, fmtHours, hourLabel } from '@/lib/analytics';
import type { AdminAnalytics as Data } from '@/lib/adminAnalytics';
import { BarList, C, DayBars, DevTable, Funnel, Heatmap, Kpi, ListingTable, TrendChart } from './AnalyticsPanel';
import { AnalyticsSkeleton } from './Skeleton';
import { Paged } from './usePaged';
import EmptyState from './EmptyState';

/**
 * Вкладка «Analytics» в адмінці: уся платформа. Поділена на вкладки-питання —
 * Overview (усе гаразд?), Traffic (звідки люди), Demand (що шукають і чого бракує),
 * Leads (чи відповідають агенти), Partners (хто дає результат). Кожна цифра живе в одному місці.
 * Графіки ті самі, що в кабінеті агенції (AnalyticsPanel), дані — /api/admin/analytics.
 */

type View = 'overview' | 'traffic' | 'demand' | 'leads' | 'partners';
const VIEWS: { v: View; label: string }[] = [
  { v: 'overview', label: 'Overview' },
  { v: 'traffic', label: 'Traffic' },
  { v: 'demand', label: 'Demand' },
  { v: 'leads', label: 'Leads' },
  { v: 'partners', label: 'Partners' },
];

const ADM_CACHE = new Map<number, { at: number; data: Data }>();

function Segment<T extends string | number>({ items, value, onChange, label }: {
  items: { v: T; label: string; n?: number }[]; value: T; onChange: (v: T) => void; label: string;
}) {
  return (
    <div className="crm-tabs" role="tablist" aria-label={label}>
      {items.map((i) => (
        <button key={String(i.v)} type="button" role="tab" aria-selected={value === i.v}
          className={`crm-tab ${value === i.v ? 'is-on' : ''}`} onClick={() => onChange(i.v)}>
          {i.label}{i.n !== undefined && <span className="crm-tab__n">{fmtNumber(i.n)}</span>}
        </button>
      ))}
    </div>
  );
}

export default function AdminAnalytics() {
  const [days, setDays] = useState(30);
  const [view, setViewState] = useState<View>('overview');
  const [data, setData] = useState<Data | null>(null);
  const [loaded, setLoaded] = useState(0);
  const loading = loaded !== days;

  // вкладка живе в адресі (?tab=analytics&view=leads): посилання можна переслати
  useEffect(() => {
    const v = new URLSearchParams(window.location.search).get('view') as View | null;
    if (v && VIEWS.some((x) => x.v === v)) Promise.resolve().then(() => setViewState(v));
  }, []);
  const setView = (v: View) => {
    setViewState(v);
    const u = new URL(window.location.href);
    if (v === 'overview') u.searchParams.delete('view'); else u.searchParams.set('view', v);
    window.history.replaceState(null, '', u);
  };

  useEffect(() => {
    let off = false;
    // уже відкритий період показуємо з памʼяті (5 хв)
    const hit = ADM_CACHE.get(days);
    if (hit && Date.now() - hit.at < 5 * 60000) { Promise.resolve().then(() => { if (!off) { setData(hit.data); setLoaded(days); } }); return () => { off = true; }; }
    fetch(`/api/admin/analytics?days=${days}`).then((r) => r.json()).then((d) => {
      const v = d.totals ? d : null;
      if (v) ADM_CACHE.set(days, { at: Date.now(), data: v });
      if (!off) { setData(v); setLoaded(days); }
    }).catch(() => { if (!off) setLoaded(days); });
    return () => { off = true; };
  }, [days]);

  const agentName = useMemo(() => {
    const m = new Map((data?.agents ?? []).map((a) => [a.id, a.name]));
    return (id: string) => m.get(id) ?? '—';
  }, [data]);

  const period = (
    <div className="an-top__right">
      <Segment label="Period" value={days} onChange={setDays}
        items={[7, 30, 90].map((d) => ({ v: d, label: `${d} days` }))} />
      <a className="btn btn--sm btn--ghost" href={`/api/admin/analytics/report?days=${days}`} download
        title="Traffic, countries, sources and demand for this period. No names, contacts or lead details.">
        <Icon name="download" size={16} /> Download PDF
      </a>
    </div>
  );
  const top = (
    <div className="an-top an-top--adm">
      <Segment label="Analytics sections" value={view} onChange={setView} items={VIEWS} />
      {period}
    </div>
  );

  if (!data) {
    return (
      <div className="an">
        {top}
        {loading ? <AnalyticsSkeleton /> : <EmptyState icon={<Icon name="chart" size={32} />} title="Could not load analytics" text="Try again in a minute." />}
      </div>
    );
  }

  return (
    <div className={`an ${loading ? 'is-loading' : ''}`}>
      {top}
      <p className="muted small an-note">All agencies and agents · last {data.days} days, compared with the {data.days} days before</p>
      {view === 'overview' && <Overview data={data} go={setView} />}
      {view === 'traffic' && <Traffic data={data} />}
      {view === 'demand' && <Demand data={data} />}
      {view === 'leads' && <Leads data={data} />}
      {view === 'partners' && <Partners data={data} agentName={agentName} />}
    </div>
  );
}

/* ---------- Overview: 4 головні цифри, підказки з переходом, воронка ---------- */

function Overview({ data, go }: { data: Data; go: (v: View) => void }) {
  const { totals, prev, series, supply } = data;
  const spark = (k: 'visitors' | 'leads') => series.map((d) => d[k]);
  const tile = (v: View, node: ReactNode) => (
    <button type="button" className="an-kpi-btn" onClick={() => go(v)}>{node}</button>
  );
  return (
    <>
      <div className="an-kpis an-kpis--4">
        {tile('traffic', <Kpi label="Visitors" value={fmtNumber(totals.visitors)} cur={totals.visitors} prev={prev.visitors}
          spark={spark('visitors')} color={C.visitors} hint="Unique visitors. Open Traffic for sources, countries and devices" />)}
        {tile('leads', <Kpi label="Leads" value={fmtNumber(totals.leads)} cur={totals.leads} prev={prev.leads}
          spark={spark('leads')} color={C.leads} hint="Enquiries sent to agents. Open Leads for reply times" />)}
        {tile('leads', <Kpi label="Conversion" value={`${totals.conversion}%`} cur={totals.conversion} prev={prev.conversion} suffix="pp"
          hint="Leads ÷ unique visitors" />)}
        {tile('demand', <Kpi label="Live listings" value={fmtNumber(supply.active)} cur={supply.newListings} prev={supply.newListingsPrev}
          spark={data.growth.map((g) => g.listings)} color={C.views}
          hint={`${fmtNumber(supply.newListings)} added by agents and ${fmtNumber(supply.imported ?? 0)} imported in this period · the change is for listings added by agents`} />)}
      </div>

      <div className="panel an-insights">
        <h4><Icon name="sparkle" size={18} /> Worth a look</h4>
        {data.insights.length ? (
          <ul>
            {data.insights.map((i) => (
              <li key={i.text} className={`an-ins an-ins--${i.tone}`}>
                <span className="an-ins__ico"><Icon name={i.tone === 'good' ? 'trendUp' : i.tone === 'warn' ? 'warning' : 'info'} size={18} /></span>
                <span className="an-ins__t">{i.text}</span>
                {i.tab && <button type="button" className="link-under an-ins__go" onClick={() => go(i.tab === 'listings' || i.tab === 'team' ? 'partners' : i.tab!)}>Open</button>}
              </li>
            ))}
          </ul>
        ) : <p className="muted small">Nothing stands out in this period.</p>}
      </div>

      <div className="panel">
        <h4>Funnel</h4>
        <p className="muted tiny an-cap">From a visit to an enquiry, across every listing and development</p>
        <Funnel steps={data.funnel} />
      </div>
    </>
  );
}

/* ---------- Traffic: звідки люди і коли ---------- */

function Traffic({ data }: { data: Data }) {
  const devTotal = data.devices.mobile + data.devices.desktop;
  const mobilePct = devTotal ? Math.round((data.devices.mobile / devTotal) * 100) : 0;
  const { totals, prev } = data;
  return (
    <>
      <div className="an-kpis an-kpis--4">
        <Kpi label="Unique visitors" value={fmtNumber(totals.visitors)} cur={totals.visitors} prev={prev.visitors} />
        <Kpi label="Page views" value={fmtNumber(totals.views)} cur={totals.views} prev={prev.views} hint="Listing pages plus development pages" />
        <Kpi label="Views per visitor" value={totals.visitors ? (totals.views / totals.visitors).toFixed(1) : '—'} cur={0} prev={0} />
        <Kpi label="On a phone" value={devTotal ? `${mobilePct}%` : '—'} cur={0} prev={0} hint="Share of views from phones" />
      </div>

      <div className="panel">
        <div className="an-head">
          <h4>Visitors and views</h4>
          <div className="an-legend tiny">
            <span><i style={{ background: C.views }} />Views</span>
            <span><i style={{ background: C.visitors }} />Unique visitors</span>
          </div>
        </div>
        <TrendChart series={data.series} />
      </div>

      <div className="an-grid2">
        <div className="panel">
          <h4>Where visitors come from</h4>
          <p className="muted tiny an-cap">Links tagged with <code>?utm_source=…</code> are counted by their tag</p>
          <BarList items={data.sources} color={C.views} empty="No tracked visits yet." />
          {devTotal > 0 && (
            <div className="an-device">
              <div className="an-device__bar">
                <span style={{ width: `${mobilePct}%`, background: C.views }} />
                <span style={{ width: `${100 - mobilePct}%`, background: C.visitors }} />
              </div>
              <div className="an-legend tiny">
                <span><i style={{ background: C.views }} />Phone {mobilePct}%</span>
                <span><i style={{ background: C.visitors }} />Computer {100 - mobilePct}%</span>
              </div>
            </div>
          )}
        </div>
        <div className="panel">
          <h4>Countries</h4>
          <p className="muted tiny an-cap">Unique visitors by country, from the visitor’s connection</p>
          <BarList items={data.countries ?? []} color={C.visitors} empty="Countries are recorded from December 16, 2026. They appear here with the next visits." />
        </div>
      </div>

      <Bots data={data} />

      <div className="panel">
        <h4>When buyers look</h4>
        <p className="muted tiny an-cap">
          {data.peak ? `Peak: ${WEEKDAYS[data.peak.day]}s around ${hourLabel(data.peak.hour)}` : 'Views by weekday and hour'}
        </p>
        <Heatmap grid={data.heatmap} />
      </div>
    </>
  );
}

/* ---------- Боти: хто відкриває сторінки, але не є людиною ---------- */

const fmtDay = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'long', day: 'numeric' });

function Bots({ data }: { data: Data }) {
  const b = data.bots;
  const startsInPeriod = b?.since && new Date(b.since).getTime() > new Date(data.from).getTime();
  return (
    <div className="panel">
      <div className="an-head">
        <h4>Bots</h4>
        {b?.tracking && <span className="muted tiny">{b.botShare}% of page opens</span>}
      </div>
      <p className="muted tiny an-cap">
        Search engines, link previews and scrapers. A visit counts only when a real browser runs the page; everything else is listed here and left out of visitors and views.
      </p>
      {!b?.tracking ? (
        <EmptyState icon={<Icon name="robot" size={32} />} title="Bot tracking starts with the next visits"
          text="Until now every page open was counted, so bots are mixed into earlier visitors and views." />
      ) : (
        <>
          {startsInPeriod && (
            <p className="an-bots__note small">
              <Icon name="info" size={16} />
              Bots are counted from {fmtDay(b.since!)}. Before that, visitors and views include them.
            </p>
          )}
          <div className="an-kpis an-kpis--3">
            <Kpi label="Bot page opens" value={fmtNumber(b.pages)} cur={0} prev={0} hint={`${fmtNumber(b.pagesPrev)} in the previous ${data.days} days`} />
            <Kpi label="People page opens" value={fmtNumber(b.humanPages)} cur={0} prev={0} hint="The browser ran the page" />
            <Kpi label="Bot share" value={`${b.botShare}%`} cur={0} prev={0} />
          </div>
          <div className="an-grid2">
            <div>
              <h4 className="an-bots__h">Who they are</h4>
              {b.rows.length ? (
                <Paged list={b.rows}>{(rows) => (
                  <div className="an-scroll">
                    <table className="table an-table">
                      <thead><tr><th>Bot</th><th>Page opens</th><th>Addresses</th></tr></thead>
                      <tbody>
                        {rows.map((r) => (
                          <tr key={r.key}>
                            <td><b>{r.label}</b></td>
                            <td data-label="Page opens">{fmtNumber(r.pages)}</td>
                            <td data-label="Addresses">{fmtNumber(r.visitors)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}</Paged>
              ) : <EmptyState icon={<Icon name="robot" size={32} />} title="No bots in this period" text="Every page open came from a real browser." />}
            </div>
            <div>
              <h4 className="an-bots__h">Where bots come from</h4>
              <BarList items={b.countries} color={C.visitors} empty="No bot visits yet." />
            </div>
          </div>
        </>
      )}
    </div>
  );
}

/* ---------- Demand: що шукають, чого бракує, що є ---------- */

type FilterKey = 'types' | 'prices' | 'beds' | 'deals';

function Demand({ data }: { data: Data }) {
  const { demand, supply, growth } = data;
  const [f, setF] = useState<FilterKey>('types');
  const zeroPct = demand.searches ? Math.round((demand.zeroResults / demand.searches) * 100) : 0;
  // райони з дефіцитом — першими: спершу «нічого немає», далі за співвідношенням попиту
  const areas = useMemo(() => [...demand.areas].sort((a, b) =>
    (a.ratio === null ? -1 : 0) - (b.ratio === null ? -1 : 0) || (b.ratio ?? 0) - (a.ratio ?? 0) || b.searches - a.searches,
  ), [demand.areas]);
  const maxSearches = Math.max(1, ...demand.areas.map((a) => a.searches));
  const filterItems = { types: demand.types, prices: demand.prices, beds: demand.beds, deals: demand.deals }[f];
  return (
    <>
      <div className="an-kpis an-kpis--4">
        <Kpi label="Searches" value={fmtNumber(demand.searches)} cur={demand.searches} prev={demand.searchesPrev} />
        <Kpi label="People searching" value={fmtNumber(demand.visitors)} cur={0} prev={0} />
        <Kpi label="Found nothing" value={`${zeroPct}%`} cur={0} prev={0} hint={`${demand.zeroResults} searches with zero results`} />
        <Kpi label="New listings" value={fmtNumber(supply.newListings)} cur={supply.newListings} prev={supply.newListingsPrev}
          hint={`Added by agents. ${fmtNumber(supply.imported ?? 0)} more imported from sites and feeds · ${fmtNumber(supply.active)} live of ${fmtNumber(supply.listings)}`} />
      </div>

      <div className="panel">
        <h4>Demand vs supply by area</h4>
        <p className="muted tiny an-cap">Searches that filtered by an area, against live listings there. Areas short of stock come first.</p>
        {areas.length ? (
          <Paged list={areas}>{(rows) => (
            <div className="an-scroll">
              <table className="table an-table">
                <thead><tr><th>Area</th><th>Searches</th><th>Live listings</th><th>Demand</th></tr></thead>
                <tbody>
                  {rows.map((a) => (
                    <tr key={a.key}>
                      <td><b>{a.label}</b></td>
                      <td data-label="Searches">
                        <div className="an-inline">
                          <b>{fmtNumber(a.searches)}</b>
                          <span className="an-inline__bar"><span style={{ width: `${(a.searches / maxSearches) * 100}%`, background: C.search }} /></span>
                        </div>
                      </td>
                      <td data-label="Live listings">{a.supply ? fmtNumber(a.supply) : <span className="an-zero">0</span>}</td>
                      <td data-label="Demand">
                        {a.ratio === null ? <span className="pill pill--bad">Nothing listed</span>
                          : a.ratio >= 3 ? <span className="pill pill--warn">{a.ratio}× demand</span>
                            : <span className="muted">{a.ratio}×</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}</Paged>
        ) : <p className="muted small">No area searches yet. They appear as buyers use the area filter.</p>}
      </div>

      <div className="an-grid2">
        <div className="panel">
          <div className="an-head"><h4>What buyers filter by</h4></div>
          <Segment label="Filter" value={f} onChange={setF} items={[
            { v: 'types', label: 'Type' }, { v: 'prices', label: 'Budget' }, { v: 'beds', label: 'Bedrooms' }, { v: 'deals', label: 'Buy or rent' },
          ]} />
          <div className="an-seg-body">
            <BarList items={filterItems} color={C.search} empty={f === 'beds' ? 'Nobody filtered by bedrooms yet.' : 'No searches yet.'} />
            {f === 'prices' && <p className="muted tiny an-cap">Buying searches only</p>}
          </div>
        </div>
        <div className="panel">
          <h4>What people type</h4>
          <p className="muted tiny an-cap">Free-text searches</p>
          {demand.queries.length ? (
            <ol className="an-queries">
              {demand.queries.map((q) => (
                <li key={q.q}>
                  <span>“{q.q}”</span>
                  <span className="tiny"><b>{q.count}</b>{q.zero > 0 && <span className="an-bad"> · {q.zero} found nothing</span>}</span>
                </li>
              ))}
            </ol>
          ) : <p className="muted small">No text searches yet.</p>}
        </div>
      </div>

      <div className="an-grid2">
        <div className="panel">
          <h4>Searches with no results</h4>
          <p className="muted tiny an-cap">Missing stock: what buyers wanted and did not find</p>
          {demand.zeroCombos.length ? (
            <ol className="an-queries">
              {demand.zeroCombos.map((z) => (
                <li key={z.label}><span>{z.label}</span><span className="tiny"><b>{z.count}</b></span></li>
              ))}
            </ol>
          ) : <p className="muted small">Every search found something.</p>}
        </div>
        <div className="panel">
          <h4>Live stock by type</h4>
          <BarList items={supply.byType} color={C.views} empty="No live listings." />
        </div>
      </div>

      <div className="an-grid2">
        <div className="panel">
          <h4 className="small">Searches per day</h4>
          <DayBars points={growth.map((g) => ({ date: g.date, value: g.searches }))} color={C.search} label="Searches" />
        </div>
        <div className="panel">
          <h4 className="small">New listings per day</h4>
          <p className="muted tiny an-cap">Added by agents; imports are not counted</p>
          <DayBars points={growth.map((g) => ({ date: g.date, value: g.listings }))} color={C.views} label="Listings" />
        </div>
      </div>
    </>
  );
}

/* ---------- Leads: чи відповідають агенти ---------- */

function Leads({ data }: { data: Data }) {
  const { totals, prev, series, leadHealth } = data;
  const [who, setWho] = useState<'agencies' | 'agents'>('agencies');
  const within = leadHealth.total ? Math.round((leadHealth.within24h / leadHealth.total) * 100) : 0;
  const slow = (h: number | null) => (h === null ? -1 : h);
  const agencies = useMemo(() => data.agencies.filter((a) => a.leads > 0 || a.openLeads > 0)
    .sort((a, b) => b.openLeads - a.openLeads || slow(b.responseHours) - slow(a.responseHours)), [data.agencies]);
  const agents = useMemo(() => data.agents.filter((a) => a.leads > 0)
    .sort((a, b) => slow(b.responseHours) - slow(a.responseHours) || a.handledShare - b.handledShare), [data.agents]);
  return (
    <>
      <div className="an-kpis an-kpis--5">
        <Kpi label="Leads" value={fmtNumber(totals.leads)} cur={totals.leads} prev={prev.leads} />
        <Kpi label="Opened contacts" value={fmtNumber(totals.contacts)} cur={totals.contacts} prev={prev.contacts}
          hint="Buyers who opened a phone, WhatsApp or email" />
        <Kpi label="Median reply" value={data.responseHours === null ? '—' : fmtHours(data.responseHours)} cur={0} prev={0}
          hint="Median time from a lead arriving to the agent marking it handled" />
        <Kpi label="Answered in 24 h" value={`${within}%`} cur={0} prev={0} hint={`${data.handledShare}% of leads marked handled`} />
        <Link href="/admin?tab=leads" className="an-kpi-btn" title="Open enquiries">
          <Kpi label="Waiting now" value={fmtNumber(leadHealth.open)} cur={0} prev={0}
            hint={`${leadHealth.overdue} waiting over 24 hours. Click to open enquiries`} />
        </Link>
      </div>

      <div className="an-grid2">
        <div className="panel">
          <h4>Leads per day</h4>
          <DayBars points={series.map((s) => ({ date: s.date, value: s.leads }))} color={C.leads} label="Leads"
            tip={(i) => <span>Contacts opened <b>{series[i].contacts}</b></span>} />
        </div>
        <div className="panel">
          <h4>How buyers reach agents</h4>
          <p className="muted tiny an-cap">Contact actions and leads by channel</p>
          <BarList items={data.channels} color={C.leads} empty="No contacts yet in this period." />
        </div>
      </div>

      <div className="panel">
        <div className="an-head"><h4>Who keeps buyers waiting</h4></div>
        <p className="muted tiny an-cap">Most leads waiting first, then the slowest replies</p>
        <Segment label="Group" value={who} onChange={setWho} items={[
          { v: 'agencies', label: 'Agencies', n: agencies.length }, { v: 'agents', label: 'Agents', n: agents.length },
        ]} />
        <div className="an-seg-body">
          {who === 'agencies' ? (
            agencies.length ? (
              <Paged list={agencies}>{(rows) => (
                <div className="an-scroll">
                  <table className="table an-table">
                    <thead><tr><th>Agency</th><th>Leads</th><th>Waiting</th><th>Reply time</th><th>Handled</th></tr></thead>
                    <tbody>
                      {rows.map((a) => (
                        <tr key={a.id || 'independent'}>
                          <td>{a.id ? <Link href={`/agency/${a.id}`}><b>{a.name}</b></Link> : <b>{a.name}</b>}</td>
                          <td data-label="Leads">{a.leads}</td>
                          <td data-label="Waiting">{a.openLeads ? <span className="pill pill--bad">{a.openLeads}</span> : <span className="an-zero">0</span>}</td>
                          <td data-label="Reply time">{a.responseHours === null ? '—' : fmtHours(a.responseHours)}</td>
                          <td data-label="Handled">{a.leads ? `${a.handledShare}%` : '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}</Paged>
            ) : <EmptyState icon={<Icon name="inbox" size={28} />} title="No leads in this period" text="Agencies appear here once buyers send enquiries." />
          ) : (
            agents.length ? (
              <Paged list={agents}>{(rows) => (
                <div className="an-scroll">
                  <table className="table an-table">
                    <thead><tr><th>Agent</th><th>Leads</th><th>Reply time</th><th>Handled</th></tr></thead>
                    <tbody>
                      {rows.map((a) => (
                        <tr key={a.id}>
                          <td><Link href={`/agents/${a.id}`}><b>{a.name}</b></Link></td>
                          <td data-label="Leads">{a.leads}</td>
                          <td data-label="Reply time">{a.responseHours === null ? '—' : fmtHours(a.responseHours)}</td>
                          <td data-label="Handled">{`${a.handledShare}%`}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}</Paged>
            ) : <EmptyState icon={<Icon name="inbox" size={28} />} title="No leads in this period" text="Agents appear here once buyers send enquiries." />
          )}
        </div>
      </div>
    </>
  );
}

/* ---------- Partners: хто дає результат ---------- */

type PartnerView = 'agencies' | 'agents' | 'projects' | 'listings';

function Partners({ data, agentName }: { data: Data; agentName: (id: string) => string }) {
  const { people, growth } = data;
  const [p, setP] = useState<PartnerView>('agencies');
  const agents = data.agents.filter((a) => a.listings > 0 || a.leads > 0);
  const topLeads = Math.max(1, data.agencies[0]?.leads ?? 1);
  const items: { v: PartnerView; label: string; n: number }[] = [
    { v: 'agencies', label: 'Agencies', n: data.agencies.length },
    { v: 'agents', label: 'Agents', n: agents.length },
    ...(data.developments.length ? [{ v: 'projects' as const, label: 'Projects', n: data.developments.length }] : []),
    { v: 'listings', label: 'Listings', n: data.listings.length },
  ];
  return (
    <>
      <div className="an-kpis an-kpis--4">
        <Kpi label="New accounts" value={fmtNumber(people.newUsers)} cur={people.newUsers} prev={people.newUsersPrev}
          hint={`${fmtNumber(people.total)} accounts in total`} />
        <Kpi label="New agents" value={fmtNumber(people.newAgents)} cur={people.newAgents} prev={people.newAgentsPrev}
          hint={`${fmtNumber(people.agents)} agents in total`} />
        <Kpi label="Verified agents" value={fmtNumber(people.verifiedAgents)} cur={0} prev={0}
          hint={`${people.agents ? Math.round((people.verifiedAgents / people.agents) * 100) : 0}% of agents`} />
        <Kpi label="Buyer accounts" value={fmtNumber(people.buyers)} cur={0} prev={0} />
      </div>

      <div className="panel">
        <h4>New accounts per day</h4>
        <DayBars points={growth.map((g) => ({ date: g.date, value: g.signups }))} color={C.visitors} label="Accounts"
          tip={(i) => <span>of them agents <b>{growth[i].agents}</b></span>} />
      </div>

      <div className="panel">
        <div className="an-head"><h4>Results by partner</h4></div>
        <p className="muted tiny an-cap">Ranked by leads, then views. Independent agents are grouped in one agency row.</p>
        <Segment label="Partners" value={p} onChange={setP} items={items} />
        <div className="an-seg-body">
          {p === 'agencies' && (
            <Paged list={data.agencies}>{(agencies) => (
              <div className="an-scroll">
                <table className="table an-table">
                  <thead><tr><th>Agency</th><th>Agents</th><th>Listings</th><th>Views</th><th>Contacts</th><th>Leads</th><th>Conv.</th></tr></thead>
                  <tbody>
                    {agencies.map((a) => (
                      <tr key={a.id || 'independent'}>
                        <td>
                          {a.id ? <Link href={`/agency/${a.id}`}><b>{a.name}</b></Link> : <b>{a.name}</b>}
                          {a.verified && <Icon name="verified" size={16} className="ico ico--verified an-verified" />}
                        </td>
                        <td data-label="Agents">{a.agents}</td>
                        <td data-label="Listings">{a.active}<span className="muted tiny"> / {a.listings}</span></td>
                        <td data-label="Views">{fmtNumber(a.views)}</td>
                        <td data-label="Contacts">{fmtNumber(a.contacts)}</td>
                        <td data-label="Leads">
                          <div className="an-inline">
                            <b>{a.leads}</b>
                            <span className="an-inline__bar"><span style={{ width: `${(a.leads / topLeads) * 100}%`, background: C.leads }} /></span>
                          </div>
                        </td>
                        <td data-label="Conv.">{a.conversion}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}</Paged>
          )}
          {p === 'agents' && (
            <Paged list={agents}>{(rows, off) => (
              <div className="an-scroll">
                <table className="table an-table">
                  <thead><tr><th>#</th><th>Agent</th><th>Listings</th><th>Views</th><th>Contacts</th><th>Leads</th><th>Conv.</th></tr></thead>
                  <tbody>
                    {rows.map((a, i) => (
                      <tr key={a.id}>
                        <td className="an-td-rank">{off + i + 1}</td>
                        <td><Link href={`/agents/${a.id}`}><b>{a.name}</b></Link></td>
                        <td data-label="Listings">{a.active}<span className="muted tiny"> / {a.listings}</span></td>
                        <td data-label="Views">{fmtNumber(a.views)}</td>
                        <td data-label="Contacts">{fmtNumber(a.contacts)}</td>
                        <td data-label="Leads"><b>{a.leads}</b></td>
                        <td data-label="Conv.">{a.conversion}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}</Paged>
          )}
          {p === 'projects' && <DevTable rows={data.developments} />}
          {p === 'listings' && <ListingTable rows={data.listings} agentName={agentName} />}
        </div>
      </div>
    </>
  );
}
