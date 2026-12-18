import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import { qrMatrix, type QrTone } from './qr';
import { LOGO_PATHS, LOGO_TONES, LOGO_VIEWBOX } from './logo';
import { formatPhone, intlDigits } from './phone';
import { SITE_NAME } from './site';
import type { Agent } from './types';
import type { T } from './i18n';

/**
 * Друкована візитка агента для друкарні: 85×55 мм + 3 мм під обріз з кожного боку, дві сторінки.
 * Лицьова — біла: ім'я, роль і агенція, контакти, QR електронної візитки. Зворот — темний `--dark` зі знаком Hogarli.
 * Усе векторне (QR і знак — контури), тож друкується чітко в будь-якому розмірі.
 */

const MM = 72 / 25.4;
const BLEED = 3 * MM;
const W = 85 * MM + 2 * BLEED;
const H = 55 * MM + 2 * BLEED;
const SAFE = BLEED + 5 * MM;

const INK = rgb(15 / 255, 15 / 255, 16 / 255);
const INK2 = rgb(107 / 255, 107 / 255, 104 / 255);
const INK3 = rgb(154 / 255, 154 / 255, 150 / 255);
const DARK = rgb(19 / 255, 19 / 255, 22 / 255);
const ORANGE = rgb(1, 72 / 255, 0);
const WHITE = rgb(1, 1, 1);
const hex = (h: string) => rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);

/** Заокруглений прямокутник як SVG-шлях (y — вниз, як в SVG) */
const rr = (x: number, y: number, w: number, h: number, r: number) =>
  `M${x + r} ${y}H${x + w - r}A${r} ${r} 0 0 1 ${x + w} ${y + r}V${y + h - r}A${r} ${r} 0 0 1 ${x + w - r} ${y + h}`
  + `H${x + r}A${r} ${r} 0 0 1 ${x} ${y + h - r}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z`;

/** Знак Hogarli висотою h із лівим верхнім кутом у (x, top) — координати PDF (y вгору) */
function drawMark(page: PDFPage, x: number, top: number, h: number, tones: readonly string[]) {
  const [vx, vy, , vh] = LOGO_VIEWBOX.split(' ').map(Number);
  const s = h / vh;
  LOGO_PATHS.forEach((d, i) => page.drawSvgPath(d, { x: x - vx * s, y: top + vy * s, scale: s, color: hex(tones[i]) }));
}

/** QR зі стилем сторінки: квадрати модулів, заокруглені «очі», знак у центрі; (x, top) — лівий верхній кут */
function drawQr(page: PDFPage, text: string, x: number, top: number, side: number, tone: QrTone) {
  const m = qrMatrix(text);
  const u = side / m.size;
  const at = (p: string, color: ReturnType<typeof rgb>) => page.drawSvgPath(p, { x, y: top, scale: u, color });
  let dots = '';
  for (let r = 0; r < m.size; r++) for (let c = 0; c < m.size; c++) {
    if (m.dark(r, c)) dots += `M${c} ${r}h1v1h-1z`; // на папері без проміжків: друк «з'їдає» тонкі лінії
  }
  at(dots, INK);
  for (const [r, c] of m.eyes) {
    at(rr(c, r, 7, 7, 2.2), INK);
    at(rr(c + 1, r + 1, 5, 5, 1.4), WHITE);
    at(rr(c + 2, r + 2, 3, 3, 0.9), tone === 'orange' ? ORANGE : INK);
  }
  const { at: la, span } = m.logo;
  at(rr(la, la, span, span, span * 0.24), WHITE);
  const pad = 0.6 * u;
  const [, , vw, vh] = LOGO_VIEWBOX.split(' ').map(Number);
  const box = span * u - 2 * pad;
  const mh = vw > vh ? box * (vh / vw) : box;
  const mw = mh * (vw / vh);
  drawMark(page, x + la * u + (span * u - mw) / 2, top - la * u - (span * u - mh) / 2, mh, tone === 'orange' ? LOGO_TONES.orange : LOGO_TONES.dark);
}

export async function agentCardPdf(a: Agent, opts: { url: string; displayUrl: string; t: T; tone?: QrTone }): Promise<Uint8Array> {
  const { url, displayUrl, t, tone = 'orange' } = opts;
  const pdf = await PDFDocument.create();
  pdf.setTitle(`${a.name} — ${t('Business card')}`);
  pdf.setAuthor(SITE_NAME);
  pdf.setCreator(SITE_NAME);
  const [reg, bold] = await Promise.all([pdf.embedFont(StandardFonts.Helvetica), pdf.embedFont(StandardFonts.HelveticaBold)]);
  const chars = new Set(reg.getCharacterSet());
  // стандартні шрифти PDF знають лише WinAnsi (латиниця з наголосами є, кирилиці немає)
  const safe = (s: string) => {
    let out = '';
    for (const ch of s.replace(/[–—]/g, '-').replace(/[“”«»]/g, '"').replace(/[‘’]/g, "'")) out += chars.has(ch.codePointAt(0)!) ? ch : '';
    return out.trim();
  };
  /** Найбільший кегль до max, з яким рядок влазить у ширину */
  const fit = (s: string, font: PDFFont, max: number, width: number, min = 6) => {
    let size = max;
    while (size > min && font.widthOfTextAtSize(s, size) > width) size -= 0.25;
    return size;
  };
  const clip = (s: string, font: PDFFont, size: number, width: number) => {
    if (font.widthOfTextAtSize(s, size) <= width) return s;
    let out = s;
    while (out.length > 1 && font.widthOfTextAtSize(`${out}...`, size) > width) out = out.slice(0, -1);
    return `${out.trimEnd()}...`;
  };

  /* ── Лицьова ─────────────────────────────────────────── */
  const front = pdf.addPage([W, H]);
  front.drawRectangle({ x: 0, y: 0, width: W, height: H, color: WHITE });

  const qrSide = 25 * MM;
  const qrX = W - SAFE - qrSide;
  const qrTop = H - SAFE - 2 * MM;
  drawQr(front, url, qrX, qrTop, qrSide, tone);
  const scan = safe(t('Scan to save my contact'));
  const scanSize = fit(scan, reg, 5.5, qrSide + 4 * MM, 4.5);
  front.drawText(scan, { x: qrX + (qrSide - reg.widthOfTextAtSize(scan, scanSize)) / 2, y: qrTop - qrSide - 3.2 * MM, size: scanSize, font: reg, color: INK2 });

  const textW = qrX - SAFE - 5 * MM;
  // знак і «Hogarli» зверху зліва
  drawMark(front, SAFE, H - SAFE, 4.2 * MM, LOGO_TONES.orange);
  front.drawText('Hogarli', { x: SAFE + 4.8 * MM, y: H - SAFE - 3.3 * MM, size: 8, font: bold, color: INK });

  const name = safe(a.name) || 'Hogarli';
  const nameSize = fit(name, bold, 13, textW, 8.5);
  let y = H - SAFE - 13 * MM;
  front.drawText(clip(name, bold, nameSize, textW), { x: SAFE, y, size: nameSize, font: bold, color: INK });
  y -= 4.2 * MM;
  const role = safe([t('Real estate agent'), a.agencyId ? a.agency : ''].filter(Boolean).join(' · '));
  const roleSize = fit(role, reg, 7, textW, 5.5);
  front.drawText(clip(role, reg, roleSize, textW), { x: SAFE, y, size: roleSize, font: reg, color: INK2 });
  // тонка помаранчева риска між ім'ям і контактами
  y -= 3.6 * MM;
  front.drawRectangle({ x: SAFE, y, width: 8 * MM, height: 0.5 * MM, color: ORANGE });

  const rows: [string, string][] = [];
  const phone = intlDigits(a.phone) ? formatPhone(a.phone) : '';
  const wa = intlDigits(a.whatsapp) ? formatPhone(a.whatsapp) : '';
  if (phone) rows.push([t('Phone'), phone]);
  if (wa && wa !== phone) rows.push(['WhatsApp', wa]);
  else if (wa) rows[0] = [`${t('Phone')} · WhatsApp`, phone];
  if (a.telegram) rows.push(['Telegram', a.telegram.startsWith('@') || /^\+?\d/.test(a.telegram) ? a.telegram : `@${a.telegram}`]);
  rows.push(['Web', displayUrl]);

  // колонка значень — за найдовшою підписом («Teléfono · WhatsApp» довша за 16 мм і наїжджала на номер)
  const shown = rows.slice(0, 4).map(([k, v]) => [safe(k), safe(v), k] as const);
  const labelCol = Math.max(13 * MM, ...shown.map(([l]) => reg.widthOfTextAtSize(l, 5.5))) + 3 * MM;
  const valW = textW - labelCol;
  let ry = SAFE + 1 * MM + (shown.length - 1) * 4.4 * MM;
  for (const [label, val, k] of shown) {
    front.drawText(label, { x: SAFE, y: ry, size: 5.5, font: reg, color: INK3 });
    const size = fit(val, bold, k === 'Web' ? 6.5 : 7, valW, 5);
    front.drawText(clip(val, bold, size, valW), { x: SAFE + labelCol, y: ry, size, font: bold, color: INK });
    ry -= 4.4 * MM;
  }

  /* ── Зворот ──────────────────────────────────────────── */
  const back = pdf.addPage([W, H]);
  back.drawRectangle({ x: 0, y: 0, width: W, height: H, color: DARK });
  // м'яке помаранчеве світіння в правому верхньому куті (кола з прозорістю, як `.lp-cta`)
  for (let i = 40; i >= 1; i--) {
    back.drawCircle({ x: W - BLEED, y: H - BLEED, size: i * 1.1 * MM, color: ORANGE, opacity: 0.012 });
  }
  const markH = 14 * MM;
  const [, , vw, vh] = LOGO_VIEWBOX.split(' ').map(Number);
  const markW = markH * (vw / vh);
  drawMark(back, (W - markW) / 2, H / 2 + markH / 2 + 3 * MM, markH, LOGO_TONES.orange);
  const brand = 'Hogarli';
  back.drawText(brand, { x: (W - bold.widthOfTextAtSize(brand, 14)) / 2, y: H / 2 - markH / 2 - 4 * MM, size: 14, font: bold, color: WHITE });
  const tag = safe(t('Property in Honduras · hogarli.com'));
  back.drawText(tag, { x: (W - reg.widthOfTextAtSize(tag, 6.5)) / 2, y: SAFE, size: 6.5, font: reg, color: rgb(0.72, 0.72, 0.74) });

  return pdf.save();
}
