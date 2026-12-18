import QRCode from 'qrcode';
import { LOGO_PATHS, LOGO_TONES, LOGO_VIEWBOX } from './logo';

/**
 * QR-код у стилі Hogarli для електронної візитки агента: модулі — квадрати з м'якими кутами,
 * три «очі» — заокруглені рамки з помаранчевою серединкою, у центрі — знак Hogarli на білій плашці.
 * Рівень корекції H (30%): знак у центрі закриває ~4% площі, тож код читається з запасом.
 * Одна матриця на SVG (сторінка, кабінет, PNG через sharp) і PDF-візитку (lib/agentCardPdf.ts).
 */

export type QrTone = 'orange' | 'ink';

export type QrMatrix = {
  size: number;
  /** Чи темний модуль (рядок, колонка); «очі» й центр під знак тут уже вимкнені */
  dark: (r: number, c: number) => boolean;
  /** Ліві верхні кути трьох «очей» */
  eyes: [number, number][];
  /** Квадрат під знак: перший модуль і сторона в модулях */
  logo: { at: number; span: number };
};

export function qrMatrix(text: string): QrMatrix {
  const qr = QRCode.create(text, { errorCorrectionLevel: 'H' });
  const size = qr.modules.size;
  const data = qr.modules.data;
  const eyes: [number, number][] = [[0, 0], [0, size - 7], [size - 7, 0]];
  const inEye = (r: number, c: number) => eyes.some(([er, ec]) => r >= er && r < er + 7 && c >= ec && c < ec + 7);
  // знак — приблизно п'ята частина сторони, непарна кількість модулів, щоб стати рівно по центру
  let span = Math.round(size * 0.22);
  if (span % 2 === 0) span += 1;
  const at = (size - span) / 2;
  const inLogo = (r: number, c: number) => r >= at && r < at + span && c >= at && c < at + span;
  return {
    size,
    eyes,
    logo: { at, span },
    dark: (r, c) => !!data[r * size + c] && !inEye(r, c) && !inLogo(r, c),
  };
}

const INK = '#0f0f10';
const ORANGE = '#ff4800';

/** SVG із тихою зоною 4 модулі (як вимагає стандарт) — для сторінки, кабінету й PNG. */
export function qrSvg(text: string, { tone = 'orange', px = 1024 }: { tone?: QrTone; px?: number } = {}): string {
  const m = qrMatrix(text);
  const q = 4;
  const total = m.size + q * 2;
  const accent = tone === 'orange' ? ORANGE : INK;
  const parts: string[] = [];

  for (let r = 0; r < m.size; r++) {
    for (let c = 0; c < m.size; c++) {
      if (m.dark(r, c)) parts.push(`M${c + q + 0.06} ${r + q + 0.06}h0.88v0.88h-0.88z`);
    }
  }
  const dots = `<path fill="${INK}" d="${parts.join('')}"/>`;

  // «очі»: рамка 7×7 товщиною в модуль і серединка 3×3, обидві із заокругленням
  const eyes = m.eyes.map(([r, c]) => {
    const x = c + q, y = r + q;
    return `<rect x="${x + 0.5}" y="${y + 0.5}" width="6" height="6" rx="1.8" fill="none" stroke="${INK}" stroke-width="1"/>`
      + `<rect x="${x + 2}" y="${y + 2}" width="3" height="3" rx="0.9" fill="${accent}"/>`;
  }).join('');

  // знак Hogarli на білій плашці з відступом у пів модуля
  const { at, span } = m.logo;
  const [vx, vy, vw, vh] = LOGO_VIEWBOX.split(' ').map(Number);
  const box = span - 1.2;
  const scale = box / Math.max(vw, vh);
  const lx = at + q + (span - vw * scale) / 2 - vx * scale;
  const ly = at + q + (span - vh * scale) / 2 - vy * scale;
  const tones = tone === 'orange' ? LOGO_TONES.orange : LOGO_TONES.dark;
  const logo = `<rect x="${at + q}" y="${at + q}" width="${span}" height="${span}" rx="${span * 0.24}" fill="#fff"/>`
    + `<g transform="translate(${lx} ${ly}) scale(${scale})">${LOGO_PATHS.map((d, i) => `<path d="${d}" fill="${tones[i]}"/>`).join('')}</g>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="${px}" height="${px}" shape-rendering="geometricPrecision">`
    + `<rect width="${total}" height="${total}" fill="#fff"/>${dots}${eyes}${logo}</svg>`;
}
