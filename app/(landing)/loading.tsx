import { Sk, SkCards, SkSectionHead } from '@/components/Skeleton';

/**
 * Контентные страницы (блог, гайды, районы, рынок, «для агентов»…): шапка и футер `.lp` остаются,
 * а вместо содержимого сразу виден каркас наполненного лендинга — герой по центру, плитки, карточки.
 * Раньше здесь не было loading.tsx, и клик по ссылке «замирал», пока сервер не ответит.
 */
export default function LandingLoading() {
  return (
    <div className="wrap sk-lp" role="status" aria-busy="true" aria-label="Loading">
      <div className="sk-lp__hero">
        <Sk className="sk--pill" />
        <Sk className="sk-lp__h1" />
        <Sk className="sk-lp__h1 sk-lp__h1--2" />
        <Sk className="sk--line" />
        <Sk className="sk--line" />
        <div className="sk-lp__acts"><Sk /><Sk /></div>
      </div>
      <div className="sk-lp__tiles">
        {Array.from({ length: 4 }, (_, i) => <Sk key={i} style={{ animationDelay: `${i * 60}ms` }} />)}
      </div>
      <SkSectionHead />
      <SkCards cols={3} n={3} />
    </div>
  );
}
