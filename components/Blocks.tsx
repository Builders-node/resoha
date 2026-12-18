import Figure from './Figure';
import Icon from './Icon';
import Rich from './Rich';
import type { Block } from '@/lib/content/guides';

/** Тіло розділу гайда: абзаци, списки, таблиці, примітки, цитати експертів і фото. */
export default function Blocks({ body }: { body: Block[] }) {
  return (
    <>
      {body.map((b, i) => {
        if (typeof b === 'string') return <p key={i}><Rich text={b} /></p>;
        if ('image' in b) return <Figure key={i} fig={b.image} />;
        if ('quote' in b) {
          const q = b.quote;
          return (
            <figure key={i} className="prose__quote">
              <Icon name="quotes" size={22} />
              <blockquote cite={q.url}><p>{q.text}</p></blockquote>
              <figcaption><b>{q.by}</b>, {q.role} · <a href={q.url} target="_blank" rel="noopener">{q.via}</a></figcaption>
            </figure>
          );
        }
        if ('note' in b) return <p key={i} className="prose__note"><Rich text={b.note} /></p>;
        if ('list' in b) {
          const items = b.list.map((t) => <li key={t}><Rich text={t} /></li>);
          return b.ordered ? <ol key={i}>{items}</ol> : <ul key={i}>{items}</ul>;
        }
        return (
          <div key={i} className="prose__table">
            <table className="table">
              <thead><tr>{b.table.head.map((h) => <th key={h}><Rich text={h} /></th>)}</tr></thead>
              <tbody>
                {b.table.rows.map((r) => (
                  <tr key={r[0]}>{r.map((c, j) => <td key={j} data-label={j > 0 ? plain(b.table.head[j]) || undefined : undefined}><Rich text={c} /></td>)}</tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      })}
    </>
  );
}

/** Підпис колонки для картки рядка на телефоні: без **жирного** і [посилань](…). */
function plain(s = ''): string {
  return s.replace(/\*\*/g, '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').trim();
}
