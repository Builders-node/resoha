import { NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { currentUser } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { CONTENT_TAG } from '@/lib/content/store';
import { authorOptions, cleanSave, getContent, listContent, myAuthorId, setAuthor, viewCounts } from '@/lib/content/editor';

/**
 * Редактор блогу й гайдів (міграція 0124): автор бачить свої тексти, адмін — усі.
 * Права ще раз перевіряє база (RLS): автор не змінить чужого тексту, навіть якщо підробить запит.
 */
export async function GET(req: Request) {
  const user = await currentUser();
  if (!user || !(user.isAdmin || user.isAuthor)) return NextResponse.json({ error: 'Authors only' }, { status: 403 });
  const db = await supabaseServer();
  // /write — робоче місце автора: лише свої тексти, навіть у адміна-автора
  const mineOnly = new URL(req.url).searchParams.get('mine') === '1';
  try {
    const [items, authors, mine, views] = await Promise.all([
      listContent(db, user, mineOnly),
      user.isAdmin ? authorOptions(db) : Promise.resolve([]),
      myAuthorId(db, user.id),
      viewCounts(db),
    ]);
    const withViews = items.map((i) => ({ ...i, views: views ? views.get(i.id) ?? 0 : null }));
    return NextResponse.json({ items: withViews, authors, myAuthorId: mine });
  } catch {
    return NextResponse.json({ error: 'The blog editor needs the latest database update (0124)' }, { status: 400 });
  }
}

export async function POST(req: Request) {
  const user = await currentUser();
  if (!user || !(user.isAdmin || user.isAuthor)) return NextResponse.json({ error: 'Authors only' }, { status: 403 });
  const clean = cleanSave(await req.json().catch(() => ({})), null);
  if (typeof clean === 'string') return NextResponse.json({ error: clean }, { status: 400 });
  const db = await supabaseServer();
  const mine = await myAuthorId(db, user.id);
  // автор підписує лише себе; адмін — кого вибрав (або себе, якщо в нього є сторінка автора)
  const authorId = user.isAdmin ? (clean.authorId !== undefined ? clean.authorId : mine) : mine;
  if (!user.isAdmin && !mine) return NextResponse.json({ error: 'Your author page is not set up yet. Ask an admin to grant the Author role again.' }, { status: 400 });
  const { data, error } = await db.from('content_posts')
    .insert({ ...clean.row, created_by: user.id, updated_by: user.id }).select('id').single();
  if (error) {
    const msg = error.code === '23505' ? 'Another text already uses this address. Change the address.' : error.message;
    return NextResponse.json({ error: msg }, { status: 400 });
  }
  await setAuthor(db, data.id, authorId ?? null);
  if (clean.row.status === 'published') revalidateTag(CONTENT_TAG, { expire: 0 });
  return NextResponse.json({ item: await getContent(db, data.id) }, { status: 201 });
}
