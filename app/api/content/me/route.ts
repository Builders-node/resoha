import { NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { currentUser } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { CONTENT_TAG } from '@/lib/content/store';
import { cleanAuthorSelf, getAuthorSelf } from '@/lib/content/editor';

/** Сторінка автора /authors/<slug>: імʼя, роль, «про себе» й профілі автор править сам (міграція 0124). */
export async function GET() {
  const user = await currentUser();
  if (!user || !(user.isAdmin || user.isAuthor)) return NextResponse.json({ error: 'Authors only' }, { status: 403 });
  return NextResponse.json({ author: await getAuthorSelf(await supabaseServer(), user.id) });
}

export async function PATCH(req: Request) {
  const user = await currentUser();
  if (!user || !(user.isAdmin || user.isAuthor)) return NextResponse.json({ error: 'Authors only' }, { status: 403 });
  const row = cleanAuthorSelf(await req.json().catch(() => ({})));
  if (typeof row === 'string') return NextResponse.json({ error: row }, { status: 400 });
  const db = await supabaseServer();
  const { data, error } = await db.from('content_authors').update(row).eq('user_id', user.id).select('id').maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  if (!data) return NextResponse.json({ error: 'Your author page is not set up yet' }, { status: 404 });
  revalidateTag(CONTENT_TAG, { expire: 0 });
  return NextResponse.json({ author: await getAuthorSelf(db, user.id) });
}
