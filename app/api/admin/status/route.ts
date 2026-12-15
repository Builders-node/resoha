import { NextResponse } from 'next/server';
import { currentUser } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { cleanIncident } from '@/lib/statusAdmin';
import { mapIncident } from '@/lib/status';

/** Admin → Status: инциденты и плановые работы страницы /status (миграция 0114). Права ещё раз проверяет RLS. */
export async function GET() {
  const user = await currentUser();
  if (!user?.isAdmin) return NextResponse.json({ error: 'Admins only' }, { status: 403 });
  const db = await supabaseServer();
  const [inc, svc] = await Promise.all([
    db.from('status_incidents').select('*').order('started_at', { ascending: false }).limit(1000),
    db.from('status_services').select('key,name').eq('active', true).order('sort'),
  ]);
  if (inc.error) return NextResponse.json({ error: 'The status page needs the latest database update (0114)' }, { status: 400 });
  return NextResponse.json({ incidents: (inc.data ?? []).map(mapIncident), services: svc.data ?? [] });
}

export async function POST(req: Request) {
  const user = await currentUser();
  if (!user?.isAdmin) return NextResponse.json({ error: 'Admins only' }, { status: 403 });
  const row = cleanIncident(await req.json().catch(() => ({})));
  if (typeof row === 'string') return NextResponse.json({ error: row }, { status: 400 });
  const db = await supabaseServer();
  const { data, error } = await db.from('status_incidents').insert(row).select('*').single();
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ incident: mapIncident(data) }, { status: 201 });
}
