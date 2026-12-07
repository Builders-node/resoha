import { createHmac, timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';
import { sendEmail } from '@/lib/notify';
import { isAuthAction, renderAuthEmail } from '@/lib/notify/authEmails';

/**
 * Хук Supabase Auth «Send Email»: Supabase не шле листи сам, а кличе цю адресу з даними листа.
 * Ми рендеримо його своїм шаблоном (lib/notify/authEmails.ts) і відправляємо через Resend.
 * Запит підписаний за Standard Webhooks; секрет — SEND_EMAIL_HOOK_SECRET (рядок «v1,whsec_…» з дашборду).
 */
export const dynamic = 'force-dynamic';

type Payload = {
  user: { email: string; new_email?: string; user_metadata?: Record<string, unknown> };
  email_data: {
    token: string; token_hash: string; redirect_to: string; email_action_type: string; site_url: string;
    token_new?: string; token_hash_new?: string;
  };
};

const fail = (status: number, message: string) =>
  NextResponse.json({ error: { http_code: status, message } }, { status });

/** Перевірка підпису Standard Webhooks: HMAC-SHA256 від «id.timestamp.body» ключем із секрету. */
function verify(req: Request, body: string): boolean {
  const secret = process.env.SEND_EMAIL_HOOK_SECRET ?? '';
  if (!secret) return false;
  const id = req.headers.get('webhook-id');
  const ts = req.headers.get('webhook-timestamp');
  const sigs = req.headers.get('webhook-signature');
  if (!id || !ts || !sigs) return false;
  // старі запити не приймаємо (захист від повтору)
  if (Math.abs(Date.now() / 1000 - Number(ts)) > 5 * 60) return false;
  const key = Buffer.from(secret.replace(/^v1,/, '').replace(/^whsec_/, ''), 'base64');
  const expected = createHmac('sha256', key).update(`${id}.${ts}.${body}`).digest();
  return sigs.split(' ').some((s) => {
    const [, sig] = s.split(',');
    if (!sig) return false;
    const got = Buffer.from(sig, 'base64');
    return got.length === expected.length && timingSafeEqual(got, expected);
  });
}

export async function POST(req: Request) {
  const raw = await req.text();
  if (!verify(req, raw)) return fail(401, 'Invalid signature');

  let p: Payload;
  try { p = JSON.parse(raw) as Payload; } catch { return fail(400, 'Bad payload'); }
  const d = p.email_data;
  const action = d?.email_action_type;
  if (!p.user?.email || !isAuthAction(action)) return fail(400, `Unsupported email type: ${String(action)}`);

  const lang = p.user.user_metadata?.lang === 'es' ? 'es' : 'en';
  const base = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').replace(/\/$/, '');
  const link = (hash: string) => `${base}/auth/v1/verify?${new URLSearchParams({
    token: hash, type: action, redirect_to: d.redirect_to || d.site_url,
  })}`;

  // Зміна пошти з підтвердженням обох адрес: Supabase дає два токени.
  // Для зворотної сумісності token_hash_new — для поточної адреси, token_hash — для нової.
  const sends: { to: string; hash: string; token: string }[] = [];
  if (action === 'email_change' && p.user.new_email) {
    if (d.token_hash_new) sends.push({ to: p.user.email, hash: d.token_hash_new, token: d.token_new ?? '' });
    sends.push({ to: p.user.new_email, hash: d.token_hash, token: d.token });
  } else {
    sends.push({ to: p.user.email, hash: d.token_hash, token: d.token });
  }

  for (const s of sends) {
    const msg = renderAuthEmail(action, {
      url: link(s.hash), email: p.user.email, newEmail: p.user.new_email, token: s.token, lang,
    });
    const err = await sendEmail(s.to, msg.subject, msg.html, msg.text);
    if (err) {
      console.error('auth email failed:', action, err);
      return fail(502, 'Could not send the email');
    }
  }
  return NextResponse.json({});
}
