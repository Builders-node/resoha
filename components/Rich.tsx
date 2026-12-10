import Link from 'next/link';
import { Fragment } from 'react';
import { getLp } from '@/lib/i18n/server';

/**
 * Мінімальна розмітка для текстів гайдів: `[текст](/шлях)` і `**жирний**`.
 * Повноцінний markdown тут не потрібен, а з ним прийшла б зайва залежність.
 * Внутрішні посилання беруть мову сторінки: на /es/... `/areas/west-bay` веде на `/es/areas/west-bay`.
 */
const TOKEN = /\[([^\]]+)\]\(([^)]+)\)|\*\*([^*]+)\*\*/g;

/** Разбор с вложенностью: `**[ссылка](/путь)**` — жирная ссылка, а не сырой текст в жирном. */
function parse(text: string, lp: (href: string) => string, key = ''): React.ReactNode[] {
  const out: React.ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(TOKEN)) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const k = `${key}${m.index}`;
    if (m[1]) {
      const href = m[2];
      out.push(href.startsWith('/')
        ? <Link key={k} className="link-accent" href={lp(href)}>{m[1]}</Link>
        : <a key={k} className="link-accent" href={href} target="_blank" rel="noopener">{m[1]}</a>);
    } else {
      out.push(<b key={k}>{parse(m[3], lp, `${k}-`)}</b>);
    }
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

export default async function Rich({ text }: { text: string }) {
  const lp = await getLp();
  return <>{parse(text, lp).map((n, i) => <Fragment key={i}>{n}</Fragment>)}</>;
}

/** Той самий текст без розмітки — для meta description і JSON-LD. */
export const plain = (text: string): string => text.replace(TOKEN, (_, t, _h, b) => t ?? plain(b));
