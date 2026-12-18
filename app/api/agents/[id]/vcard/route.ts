import sharp from 'sharp';
import { getAgent } from '@/lib/db';
import { photoUrl, telegramHref } from '@/lib/format';
import { intlDigits } from '@/lib/phone';
import { isLang, makeT } from '@/lib/i18n';
import { cardUrl, fileSlug } from '@/lib/agentCard';
import { SITE_URL } from '@/lib/site';

/** Екранування значень vCard 3.0: \ , ; і переноси рядків */
const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');

/** Рядки довші за 75 октетів переносимо (RFC 2425): продовження починається з пробілу */
function fold(line: string) {
  const out: string[] = [];
  let cur = '', bytes = 0;
  for (const ch of line) {
    const b = Buffer.byteLength(ch);
    if (bytes + b > (out.length ? 74 : 75)) { out.push(cur); cur = ''; bytes = 0; }
    cur += ch; bytes += b;
  }
  out.push(cur);
  return out.join('\r\n ');
}

/** Фото агента в контакт: квадрат 400px JPEG. Не відкрилось — контакт без фото. */
async function photo(src: string): Promise<string> {
  const url = photoUrl(src);
  if (!url) return '';
  try {
    const res = await fetch(url.startsWith('/') ? `${SITE_URL}${url}` : url, { signal: AbortSignal.timeout(4000) });
    if (!res.ok) return '';
    const jpg = await sharp(Buffer.from(await res.arrayBuffer())).rotate().resize(400, 400, { fit: 'cover' }).jpeg({ quality: 82 }).toBuffer();
    return jpg.toString('base64');
  } catch {
    return '';
  }
}

/**
 * «Save contact» з електронної візитки: файл .vcf, який телефон одразу пропонує додати в контакти —
 * ім'я, агенція, телефон, WhatsApp, Telegram, Viber, посилання на візитку й фото.
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const l = new URL(req.url).searchParams.get('lang');
  const lang = isLang(l) ? l : 'en';
  const t = makeT(lang);
  const a = await getAgent(id).catch(() => null);
  if (!a || a.role !== 'agent') return new Response('Not found', { status: 404 });

  const words = a.name.trim().split(/\s+/);
  const first = words.length > 1 ? words.slice(0, -1).join(' ') : a.name.trim();
  const last = words.length > 1 ? words[words.length - 1] : '';
  const phone = intlDigits(a.phone);
  const wa = intlDigits(a.whatsapp);
  const viber = intlDigits(a.viber);
  const tg = a.telegram ? telegramHref(a.telegram) : '';

  const lines = [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `N:${esc(last)};${esc(first)};;;`,
    `FN:${esc(a.name.trim())}`,
    a.agencyId && a.agency ? `ORG:${esc(a.agency)}` : '',
    `TITLE:${esc(t('Real estate agent'))}`,
    phone ? `TEL;TYPE=CELL,VOICE:+${phone}` : '',
    // WhatsApp окремим номером — лише якщо він не той самий, що телефон
    wa && wa !== phone ? `item1.TEL:+${wa}` : '',
    wa && wa !== phone ? 'item1.X-ABLabel:WhatsApp' : '',
    wa ? `X-SOCIALPROFILE;TYPE=whatsapp:https://wa.me/${wa}` : '',
    tg ? `X-SOCIALPROFILE;TYPE=telegram:${tg}` : '',
    viber ? `X-SOCIALPROFILE;TYPE=viber:viber://chat?number=%2B${viber}` : '',
    `item2.URL:${cardUrl(a.id, lang)}`,
    'item2.X-ABLabel:Hogarli',
    a.about ? `NOTE:${esc(a.about.trim().slice(0, 500))}` : '',
  ].filter(Boolean);

  const b64 = await photo(a.avatar);
  if (b64) lines.push(`PHOTO;ENCODING=b;TYPE=JPEG:${b64}`);
  lines.push('END:VCARD');

  const body = lines.map(fold).join('\r\n') + '\r\n';
  return new Response(body, {
    headers: {
      'Content-Type': 'text/vcard; charset=utf-8',
      'Content-Disposition': `attachment; filename="${fileSlug(a.name)}.vcf"`,
      'Cache-Control': 'public, max-age=300, s-maxage=3600',
    },
  });
}
