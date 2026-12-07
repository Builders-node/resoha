import { NextResponse } from 'next/server';
import { readFirstTouch } from '@/lib/firstTouch';
import { supabaseServer } from '@/lib/supabase/server';
import { currentUser } from '@/lib/session';
import { withinLimit } from '@/lib/guard';
import { LANG_COOKIE } from '@/lib/i18n';
import { acceptInvite, openInvite } from '@/lib/accountInvites';
import { dashboardFor } from '@/lib/accountInvitesShared';

type Body = { token?: string; action?: 'accept' | 'signup' | 'login'; password?: string };

const OPEN = new Set(['draft', 'sent', 'opened']);

/**
 * Активація акаунта, який завів адмін (/claim/<token>). Пошту бере з запрошення, а не з форми:
 * пароль задається лише для тієї адреси, куди пішов лист. Ключа service-role тут немає.
 */
export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as Body;
  const token = String(b.token ?? '');
  if (!(await withinLimit(req, 'claim', 20, 3600))) {
    return NextResponse.json({ error: 'Too many attempts. Please try again in an hour.' }, { status: 429 });
  }
  const invite = await openInvite(token);
  if (!invite) return NextResponse.json({ error: 'Link not found' }, { status: 404 });

  const supabase = await supabaseServer();

  if (b.action === 'signup' || b.action === 'login') {
    if (!OPEN.has(invite.status)) return NextResponse.json({ error: 'This link is no longer active' }, { status: 410 });
    const password = String(b.password ?? '');
    if (password.length < 8) return NextResponse.json({ error: 'Password must be at least 8 characters' }, { status: 400 });

    if (b.action === 'signup') {
      const origin = new URL(req.url).origin;
      const { data, error } = await supabase.auth.signUp({
        email: invite.email, password,
        options: {
          data: {
            name: invite.name || invite.email.split('@')[0], role: 'agent', phone: '',
            signup_source: readFirstTouch(req.headers.get('cookie'), 'invite'),
            lang: invite.lang,
          },
          emailRedirectTo: `${origin}/auth/callback?next=${encodeURIComponent(`/claim/${token}`)}`,
        },
      });
      if (error) {
        if (/already registered|already exists/i.test(error.message)) {
          return NextResponse.json({ error: 'An account with this email already exists. Sign in instead.', exists: true }, { status: 409 });
        }
        return NextResponse.json({ error: error.message }, { status: 400 });
      }
      // з увімкненим «Confirm email» сесії ще немає: лист Supabase поверне людину сюди ж
      if (!data.session) return NextResponse.json({ pendingConfirmation: true, email: invite.email }, { status: 202 });
    } else {
      const { error } = await supabase.auth.signInWithPassword({ email: invite.email, password });
      if (error) return NextResponse.json({ error: 'Wrong password' }, { status: 401 });
    }
  }

  const user = await currentUser();
  if (!user) return NextResponse.json({ error: 'Sign in to activate the account' }, { status: 401 });

  const res = await acceptInvite(token);
  if ('error' in res) return NextResponse.json({ error: res.error }, { status: 400 });
  const out = NextResponse.json({ ...res.done, redirect: `${dashboardFor(res.done.kind)}?welcome=1` });
  // кабінет одразу мовою листа
  out.cookies.set(LANG_COOKIE, invite.lang, { path: '/', maxAge: 60 * 60 * 24 * 365, sameSite: 'lax' });
  return out;
}
