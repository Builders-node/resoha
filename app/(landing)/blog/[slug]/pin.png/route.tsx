import { ImageResponse } from 'next/og';
import { readingMinutes, topicBySlug } from '@/lib/content/blog';
import { getPost, getPosts } from '@/lib/content/store';
import Logo from '@/components/Logo';

const size = { width: 1000, height: 1500 };
export const generateStaticParams = async () => (await getPosts()).map((p) => ({ slug: p.slug }));

/** Той самий фон рубрики, що й у cover.png */
const BG: Record<string, string> = {
  buying: '#fdd892',
  'new-builds': '#a9c4f5',
  living: '#9fdccf',
  market: '#f7b9b2',
};

/**
 * Вертикальна картка 2:3 для Pinterest-стрічки (/feeds/pinterest/blog.xml): горизонтальну cover.png
 * Pinterest показує дрібною. Англійською, як і cover.png.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const p = await getPost((await params).slug);
  if (!p) return new Response('Not found', { status: 404 });
  const topic = topicBySlug(p.topic)?.name ?? '';
  const long = p.title.length > 80;
  return new ImageResponse(
    (
      <div style={{
        width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between',
        padding: 80, background: BG[p.topic] ?? BG['new-builds'], color: '#0f0f10', fontFamily: 'sans-serif',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 18, fontSize: 34, fontWeight: 700 }}>
          <Logo size={60} />
          <span>Hogarli Blog</span>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 36 }}>
          <div style={{ display: 'flex', fontSize: 30, fontWeight: 600, textTransform: 'uppercase', letterSpacing: 2, opacity: 0.7 }}>
            {topic}
          </div>
          <div style={{ display: 'flex', fontSize: long ? 76 : 88, fontWeight: 500, letterSpacing: -2.5, lineHeight: 1.06 }}>
            {p.title}
          </div>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 30, opacity: 0.8 }}>
          <span>{readingMinutes(p)} min read</span>
          <span>hogarli.com</span>
        </div>
      </div>
    ),
    size,
  );
}
