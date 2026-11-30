import { Sk } from '@/components/Skeleton';

/**
 * Пошук: фільтри і список ліворуч, карта праворуч на всю висоту — та сама сітка.
 * Каркас повторює справжню шапку (поле «місто | пошук» + «Filters», чипи типів,
 * заголовок, лічильник), щоб після завантаження нічого не стрибало.
 */
export default function ListingsLoading() {
  return (
    <>
      <div className="split split--list">
        <div className="split__list">
          <div className="filters">
            <div className="filters__in">
              <Sk className="sk--pill" style={{ flex: 1, height: 52 }} />
              <Sk className="sk--pill" style={{ flex: 'none', width: 52, height: 52 }} />
            </div>
          </div>
          <div className="qrow">
            {[84, 132, 64, 112, 128].map((w, i) => (
              <Sk key={i} className="sk--pill" style={{ width: w, height: 40, flex: 'none' }} />
            ))}
          </div>
          <Sk className="sk--h1" style={{ margin: '4px 0 8px' }} />
          <div className="list-meta">
            <Sk className="sk--line" style={{ width: 90, marginRight: 'auto' }} />
            <Sk className="sk--pill" style={{ width: 150, height: 36 }} />
          </div>
          <div className="grid grid--list">
            {Array.from({ length: 6 }, (_, i) => (
              <Sk key={i} className="sk--card" style={{ animationDelay: `${i * 60}ms` }} />
            ))}
          </div>
        </div>
        <div className="split__map"><Sk className="sk--map" style={{ height: '100%' }} /></div>
      </div>
    </>
  );
}
