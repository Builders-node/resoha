import { Sk } from '@/components/Skeleton';

/** Новобудови: картки ЖК ліворуч, карта праворуч — та сама сітка й та сама шапка, що й у пошуку. */
export default function DevelopmentsLoading() {
  return (
    <div className="split split--list">
      <div className="split__list">
        <div className="filters">
          <div className="filters__in">
            <Sk className="sk--pill" style={{ flex: 1, height: 52 }} />
            <Sk className="sk--pill" style={{ flex: 'none', width: 52, height: 52 }} />
          </div>
        </div>
        <div className="qrow">
          {[112, 92, 92].map((w, i) => (
            <Sk key={i} className="sk--pill" style={{ width: w, height: 40, flex: 'none' }} />
          ))}
        </div>
        <Sk className="sk--h1" style={{ margin: '4px 0 8px' }} />
        <Sk className="sk--line" style={{ maxWidth: 420, marginBottom: 16 }} />
        <div className="grid grid--list">
          {Array.from({ length: 4 }, (_, i) => (
            <Sk key={i} className="sk--card" style={{ animationDelay: `${i * 60}ms` }} />
          ))}
        </div>
      </div>
      <div className="split__map"><Sk className="sk--map" style={{ height: '100%' }} /></div>
    </div>
  );
}
