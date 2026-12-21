import { NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { currentUser } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { CONTENT_TAG } from '@/lib/content/store';
import { cleanSave, getContent, setAuthor } from '@/lib/content/editor';

type Ctx = { params: Promise<{ id: string }> };

async function gate() {
  const user = await currentUser();
  return user && (user.isAdmin || user.isAuthor) ? user : null;
}

export async function GET(_req: Request, { params }: Ctx) {
  if (!await gate()) return NextResponse.json({ error: 'Authors only' }, { status: 403 });
  const { id } = await params;
  const item = await getContent(await supabaseServer(), id);
  return item ? NextResponse.json({ item }) : NextResponse.json({ error: 'Not found' }, { status: 404 });
}

export async function PATCH(req: Request, { params }: Ctx) {
  const user = await gate();
  if (!user) return NextResponse.json({ error: 'Authors only' }, { status: 403 });
  const { id } = await params;
  const db = await supabaseServer();
  const prev = await getContent(db, id);
  if (!prev) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  const clean = cleanSave(await req.json().catch(() => ({})), prev);
  if (typeof clean === 'string') return NextResponse.json({ error: clean }, { status: 400 });
  const { data, error } = await db.from('content_posts').update(clean.row).eq('id', id).select('id').maybeSingle();
  if (error) {
    const msg = error.code === '23505' ? 'Another text already uses this address. Change the address.' : error.message;
    return NextResponse.json({ error: msg }, { status: 400 });
  }
  // RLS не дав змінити — це чужий текст
  if (!data) return NextResponse.json({ error: 'You can only edit your own texts' }, { status: 403 });
  // підпис змінює лише адмін
  if (user.isAdmin && clean.authorId !== undefined && clean.authorId !== (prev.author?.id ?? null)) await setAuthor(db, id, clean.authorId);
  if (prev.status === 'published' || clean.row.status === 'published') revalidateTag(CONTENT_TAG, { expire: 0 });
  return NextResponse.json({ item: await getContent(db, id) });
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const user = await gate();
  if (!user) return NextResponse.json({ error: 'Authors only' }, { status: 403 });
  const { id } = await params;
  const db = await supabaseServer();
  const prev = await getContent(db, id);
  if (!prev) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  if (!user.isAdmin && prev.status !== 'draft') {
    return NextResponse.json({ error: 'Only drafts can be deleted. Move a published text to the archive instead.' }, { status: 400 });
  }
  const { data, error } = await db.from('content_posts').delete().eq('id', id).select('id');
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  if (!data?.length) return NextResponse.json({ error: 'You can only delete your own drafts' }, { status: 403 });
  if (prev.status === 'published') revalidateTag(CONTENT_TAG, { expire: 0 });
  return NextResponse.json({ ok: true });
}
