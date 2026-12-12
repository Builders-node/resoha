import { ImageResponse } from 'next/og';
import Logo from '@/components/Logo';

const size = { width: 1200, height: 630 };

/** Обрізаємо довгий текст з адреси: картка не повинна ламатись від чужого параметра. */
const clip = (s: string | null, max: number) => (s ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

/**
 * Картка для соцмереж і месенджерів для сторінок без власної (лендинги, гайди, райони, рейтинги):
 * назва сторінки великим білим на темному `--dark`, над нею розділ, внизу адреса сайту.
 * `?title=…&kicker=…` підставляє `localized()` у lib/seoMeta.ts. Адреса закінчується на .png,
 * тож proxy.ts її не чіпає, а CDN кешує кожен варіант окремо.
 */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const title = clip(q.get('title'), 120) || 'Property in Honduras';
  const kicker = clip(q.get('kicker'), 40);
  const res = new ImageResponse(
    (
      <div style={{
        width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between',
        padding: 72, background: '#131316', color: '#fff', fontFamily: 'sans-serif',
        // мʼяке оранжеве свічення справа зверху, як у .lp-cta
        backgroundImage: 'radial-gradient(circle at 90% 8%, rgba(255,72,0,.42) 0%, rgba(255,72,0,.12) 30%, rgba(255,72,0,0) 55%)',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 18, fontSize: 30, fontWeight: 600 }}>
          <Logo size={54} />
          <span>Hogarli</span>
          {kicker ? <span style={{ opacity: 0.5 }}>·</span> : null}
          {kicker ? <span style={{ opacity: 0.75 }}>{kicker}</span> : null}
        </div>
        <div style={{ display: 'flex', fontSize: title.length > 70 ? 56 : 68, fontWeight: 500, letterSpacing: -2, lineHeight: 1.08, maxWidth: 1000 }}>
          {title}
        </div>
        <div style={{ display: 'flex', fontSize: 28, opacity: 0.7 }}>hogarli.com · Property in Honduras</div>
      </div>
    ),
    size,
  );
  res.headers.set('Cache-Control', 'public, max-age=86400, s-maxage=31536000, immutable');
  return res;
}
