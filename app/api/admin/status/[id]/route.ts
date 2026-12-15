import { NextResponse } from 'next/server';
import { currentUser } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { cleanIncident } from '@/lib/statusAdmin';
import { mapIncident } from '@/lib/status';

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, { params }: Ctx) {
  const user = await currentUser();
  if (!user?.isAdmin) return NextResponse.json({ error: 'Admins only' }, { status: 403 });
  const { id } = await params;
  const row = cleanIncident(await req.json().catch(() => ({})));
  if (typeof row === 'string') return NextResponse.json({ error: row }, { status: 400 });
  const db = await supabaseServer();
  const { data, error } = await db.from('status_incidents').update({ ...row, updated_at: new Date().toISOString() })
    .eq('id', Number(id)).select('*').maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  if (!data) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  return NextResponse.json({ incident: mapIncident(data) });
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const user = await currentUser();
  if (!user?.isAdmin) return NextResponse.json({ error: 'Admins only' }, { status: 403 });
  const { id } = await params;
  const db = await supabaseServer();
  const { error } = await db.from('status_incidents').delete().eq('id', Number(id));
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}
