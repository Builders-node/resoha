import type { CSSProperties } from 'react';

/**
 * Колір бренду забудовника (0090, лише VIP): «#rrggbb» або порожньо.
 * Текст поверх кольору — білий або чорний, той, що дає більший контраст (WCAG).
 */
export function cleanBrandColor(v: unknown): string {
  const s = String(v ?? '').trim().toLowerCase();
  const m = /^#?([0-9a-f]{6}|[0-9a-f]{3})$/.exec(s);
  if (!m) return '';
  const h = m[1].length === 3 ? m[1].split('').map((c) => c + c).join('') : m[1];
  return `#${h}`;
}

function luminance(hex: string) {
  const ch = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
}

/** Контраст двох кольорів за WCAG (1…21) */
export function contrast(a: string, b: string) {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

/** Білий текст, якщо він читається (≥ 4.5:1); інакше — той із білого й чорного --ink, що контрастніший */
export function brandOnWhiteText(hex: string) {
  const white = contrast(hex, '#ffffff');
  return white >= 4.5 || white >= contrast(hex, '#0f0f10');
}

/** CSS-змінні для inline style: --brand і --brand-ink (колір тексту поверх) */
export function brandVars(hex: string): CSSProperties | undefined {
  const c = cleanBrandColor(hex);
  if (!c) return undefined;
  return { ['--brand' as string]: c, ['--brand-ink' as string]: brandOnWhiteText(c) ? '#fff' : '#0f0f10' } as CSSProperties;
}

/** Готові кольори в пікері — усі тримають білий текст ≥ 4.5:1 */
export const BRAND_SWATCHES = ['#c62828', '#ad1457', '#6a1b9a', '#283593', '#1565c0', '#00695c', '#2e7d32', '#5d4037', '#37474f', '#131316'];
