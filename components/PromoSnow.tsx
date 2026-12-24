/**
 * «Сніг» у темному героїні головної на зимові свята (lib/season.ts): рідкі білі крапки 1.5–3.5px.
 * Позиції сталі (простий генератор із зерном), щоб сервер і браузер малювали те саме і верстка не стрибала.
 */
const DOTS = (() => {
  let s = 7;
  const r = () => (s = (s * 9301 + 49297) % 233280) / 233280;
  return Array.from({ length: 46 }, () => ({
    left: (r() * 100).toFixed(1), top: (r() * 100).toFixed(1), size: (r() * 2 + 1.5).toFixed(1), o: (0.15 + r() * 0.5).toFixed(2),
  }));
})();

export default function PromoSnow() {
  return (
    <span className="promo__snow" aria-hidden="true">
      {DOTS.map((d, i) => (
        <i key={i} style={{ left: `${d.left}%`, top: `${d.top}%`, width: `${d.size}px`, height: `${d.size}px`, opacity: d.o }} />
      ))}
    </span>
  );
}
