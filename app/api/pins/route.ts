import { NextResponse } from 'next/server';
import { PIN_KINDS, getPins, setPin, type PinKind } from '@/lib/db';
import { currentUser } from '@/lib/session';

const UUID = /^[0-9a-f-]{36}$/i;
const kindOf = (v: unknown) => (PIN_KINDS.includes(v as PinKind) ? (v as PinKind) : null);

/** ?kind=developer|agency|development — що цей акаунт закріпив */
export async function GET(req: Request) {
  const user = await currentUser();
  const kind = kindOf(new URL(req.url).searchParams.get('kind'));
  if (!user || !kind) return NextResponse.json({ ids: [] });
  return NextResponse.json({ ids: await getPins(user.id, kind) });
}

/** { kind, id, on } — закріпити або відкріпити */
export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: 'Sign in first' }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const kind = kindOf(body.kind);
  if (!kind || !UUID.test(String(body.id ?? ''))) return NextResponse.json({ error: 'Bad request' }, { status: 400 });
  try {
    await setPin(user.id, kind, body.id, !!body.on);
    return NextResponse.json({ ids: await getPins(user.id, kind) });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}
