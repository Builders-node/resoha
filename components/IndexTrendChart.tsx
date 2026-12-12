'use client';
import { useEffect, useRef, useState } from 'react';

export type TrendSeries = { name: string; color: string; values: (number | null)[] };

/**
 * Ціна за m² по містах, місяць за місяцем («Індекс Hogarli»). Лінії 2px, точки 8px з білим кільцем,
 * легенда над графіком, наведення — вертикальна лінія на найближчий місяць і підказка з усіма містами.
 * Ті самі цифри — у таблиці «Show numbers» під графіком, тож підказка нічого не ховає.
 */
export default function IndexTrendChart({ months, series, locale, label }: {
  months: string[];
  series: TrendSeries[];
  locale: string;
  label: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(720);
  const [hover, setHover] = useState<number | null>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(280, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const usd = (n: number) => new Intl.NumberFormat(locale, { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(n);
  const compact = (n: number) => (n >= 10000 ? `$${Math.round(n / 1000)}K` : usd(n));
  const h = w < 560 ? 240 : 300;
  const pad = { l: 64, r: 24, t: 16, b: 36 };
  const all = series.flatMap((s) => s.values.filter((v): v is number => v !== null));
  if (!all.length) return null;
  // «круглі» поділки: крок 1/2/5 × 10^n, 4–5 ліній
  const lo0 = Math.min(...all), hi0 = Math.max(...all);
  const raw = Math.max(1, (hi0 - lo0) / 4);
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((k) => k * mag).find((s) => s >= raw) ?? raw;
  const lo = Math.max(0, Math.floor((lo0 - step / 2) / step) * step);
  const hi = Math.ceil((hi0 + step / 2) / step) * step;
  const ticks: number[] = [];
  for (let v = lo; v <= hi + 1e-9; v += step) ticks.push(v);

  const n = months.length;
  const x = (i: number) => (n === 1 ? (pad.l + w - pad.r) / 2 : pad.l + (i * (w - pad.l - pad.r)) / (n - 1));
  const y = (v: number) => pad.t + ((hi - v) / (hi - lo || 1)) * (h - pad.t - pad.b);
  const path = (vals: (number | null)[]) => {
    let d = '';
    let pen = false;
    vals.forEach((v, i) => {
      if (v === null) { pen = false; return; }
      d += `${pen ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`;
      pen = true;
    });
    return d;
  };
  const pick = (clientX: number) => {
    const r = box.current?.getBoundingClientRect();
    if (!r) return;
    const px = clientX - r.left;
    let best = 0;
    for (let i = 1; i < n; i++) if (Math.abs(x(i) - px) < Math.abs(x(best) - px)) best = i;
    setHover(best);
  };
  const rows = hover === null ? [] : series
    .map((s) => ({ s, v: s.values[hover] }))
    .filter((r): r is { s: TrendSeries; v: number } => r.v !== null)
    .sort((a, b) => b.v - a.v);
  const tipLeft = hover === null ? 0 : Math.min(Math.max(x(hover) + 12, 8), w - 200);

  return (
    <div className="ixc">
      {series.length > 1 && (
        <ul className="ixc__legend" aria-hidden="true">
          {series.map((s) => <li key={s.name}><i style={{ background: s.color }} />{s.name}</li>)}
        </ul>
      )}
      <div ref={box} className="ixc__plot"
        tabIndex={0} role="img" aria-label={label}
        onPointerMove={(e) => pick(e.clientX)} onPointerLeave={() => setHover(null)}
        onFocus={() => setHover(n - 1)} onBlur={() => setHover(null)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowLeft') setHover((v) => Math.max(0, (v ?? n - 1) - 1));
          if (e.key === 'ArrowRight') setHover((v) => Math.min(n - 1, (v ?? 0) + 1));
        }}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`}>
          {ticks.map((v) => (
            <g key={v}>
              <line x1={pad.l} x2={w - pad.r} y1={y(v)} y2={y(v)} className="ixc__grid" />
              <text x={pad.l - 10} y={y(v)} className="ixc__tick" textAnchor="end" dominantBaseline="middle">{compact(v)}</text>
            </g>
          ))}
          {months.map((m, i) => (
            <text key={m} x={x(i)} y={h - 10} className="ixc__tick" textAnchor={n > 1 && i === 0 ? 'start' : n > 1 && i === n - 1 ? 'end' : 'middle'}>{m}</text>
          ))}
          {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={h - pad.b} className="ixc__cross" />}
          {series.map((s) => (
            <g key={s.name}>
              <path d={path(s.values)} fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
              {s.values.map((v, i) => v !== null && (
                <circle key={i} cx={x(i)} cy={y(v)} r={hover === i ? 5 : 4} fill={s.color} stroke="#fff" strokeWidth={2} />
              ))}
            </g>
          ))}
        </svg>
        {hover !== null && rows.length > 0 && (
          <div className="ixc__tip" style={{ left: tipLeft }}>
            <span className="ixc__tip-m">{months[hover]}</span>
            {rows.map(({ s, v }) => (
              <span key={s.name} className="ixc__tip-row"><i style={{ background: s.color }} /><b>{usd(v)}</b><span>{s.name}</span></span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
