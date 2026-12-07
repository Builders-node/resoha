import { SITE_NAME } from '../site';
import { C, P, SMALL, button, esc, layout } from './emailKit';

/**
 * Листи входу й підтвердження (Supabase Auth). Supabase їх не шле сам: хук «Send Email» кличе
 * /api/auth/email-hook, а ми рендеримо тут і відправляємо через Resend, як і решту листів.
 * Мова — user_metadata.lang ('es' або 'en'), її пишуть /api/auth/signup і /api/claim.
 */
export type AuthAction = 'signup' | 'invite' | 'magiclink' | 'recovery' | 'email_change' | 'email' | 'reauthentication';
type Lang = 'en' | 'es';
type Vars = { url: string; email: string; newEmail?: string; token?: string; lang: Lang };
type Tpl = {
  subject: Record<Lang, string>;
  title: Record<Lang, string>;
  body: (v: Vars) => string;
  cta?: Record<Lang, string>;
  /** Код замість кнопки */
  code?: boolean;
  note: Record<Lang, string>;
};

const b = (s?: string) => `<b>${esc(s)}</b>`;

const T: Record<AuthAction, Tpl> = {
  signup: {
    subject: { en: 'Confirm your email on Hogarli', es: 'Confirme su correo en Hogarli' },
    title: { en: 'Confirm your email', es: 'Confirme su correo' },
    body: (v) => (v.lang === 'es'
      ? `Bienvenido a ${SITE_NAME}. Confirme ${b(v.email)} para terminar de crear su cuenta; después podrá guardar inmuebles, seguir proyectos y hablar con agentes.`
      : `Welcome to ${SITE_NAME}. Confirm ${b(v.email)} to finish creating your account — then you can save homes, follow projects and talk to agents.`),
    cta: { en: 'Confirm my email', es: 'Confirmar mi correo' },
    note: {
      en: 'If you didn’t create an account on Hogarli, ignore this email: nothing happens without your click.',
      es: 'Si no creó una cuenta en Hogarli, ignore este correo: sin su clic no pasa nada.',
    },
  },
  invite: {
    subject: { en: 'You’re invited to Hogarli', es: 'Le invitaron a Hogarli' },
    title: { en: 'You’re invited to Hogarli', es: 'Le invitaron a Hogarli' },
    body: (v) => (v.lang === 'es'
      ? `Se creó una cuenta en ${SITE_NAME} para ${b(v.email)}. Acepte la invitación y elija su contraseña para entrar.`
      : `An account on ${SITE_NAME} was created for ${b(v.email)}. Accept the invitation and choose your password to get in.`),
    cta: { en: 'Accept the invitation', es: 'Aceptar la invitación' },
    note: {
      en: 'If you didn’t expect this, ignore this email: nothing happens without your click.',
      es: 'Si no esperaba este correo, ignórelo: sin su clic no pasa nada.',
    },
  },
  magiclink: {
    subject: { en: 'Your Hogarli sign-in link', es: 'Su enlace para entrar en Hogarli' },
    title: { en: 'Sign in to Hogarli', es: 'Entre en Hogarli' },
    body: (v) => (v.lang === 'es'
      ? `Toque el botón para entrar como ${b(v.email)}. No hace falta contraseña.`
      : `Tap the button to sign in as ${b(v.email)}. No password needed.`),
    cta: { en: 'Sign in', es: 'Entrar' },
    note: {
      en: 'The link works once and expires soon. If you didn’t ask to sign in, ignore this email.',
      es: 'El enlace funciona una sola vez y vence pronto. Si no pidió entrar, ignore este correo.',
    },
  },
  recovery: {
    subject: { en: 'Reset your Hogarli password', es: 'Restablezca su contraseña de Hogarli' },
    title: { en: 'Reset your password', es: 'Restablezca su contraseña' },
    body: (v) => (v.lang === 'es'
      ? `Alguien pidió restablecer la contraseña de ${b(v.email)}. Si fue usted, elija una nueva.`
      : `Someone asked to reset the password for ${b(v.email)}. If it was you, choose a new one.`),
    cta: { en: 'Choose a new password', es: 'Elegir una nueva contraseña' },
    note: {
      en: 'The link works once and expires soon. If you didn’t ask for this, ignore this email: your password stays the same.',
      es: 'El enlace funciona una sola vez y vence pronto. Si no lo pidió, ignore este correo: su contraseña no cambia.',
    },
  },
  email_change: {
    subject: { en: 'Confirm your new email on Hogarli', es: 'Confirme su nuevo correo en Hogarli' },
    title: { en: 'Confirm the email change', es: 'Confirme el cambio de correo' },
    body: (v) => (v.lang === 'es'
      ? `Pidió cambiar el correo de su cuenta de ${SITE_NAME} de ${b(v.email)} a ${b(v.newEmail)}.`
      : `You asked to change the email of your ${SITE_NAME} account from ${b(v.email)} to ${b(v.newEmail)}.`),
    cta: { en: 'Confirm the change', es: 'Confirmar el cambio' },
    note: {
      en: 'If you didn’t ask for this, ignore this email and your email stays the same.',
      es: 'Si no lo pidió, ignore este correo y su correo no cambia.',
    },
  },
  email: {
    subject: { en: 'Your Hogarli sign-in code', es: 'Su código para entrar en Hogarli' },
    title: { en: 'Sign in to Hogarli', es: 'Entre en Hogarli' },
    body: (v) => (v.lang === 'es' ? 'Ingrese este código en Hogarli para entrar:' : 'Enter this code on Hogarli to sign in:'),
    code: true,
    note: {
      en: 'The code expires soon. If you didn’t ask for it, ignore this email.',
      es: 'El código vence pronto. Si no lo pidió, ignore este correo.',
    },
  },
  reauthentication: {
    subject: { en: 'Your Hogarli confirmation code', es: 'Su código de confirmación de Hogarli' },
    title: { en: 'Confirm it’s you', es: 'Confirme que es usted' },
    body: (v) => (v.lang === 'es' ? 'Ingrese este código en Hogarli para continuar:' : 'Enter this code on Hogarli to continue:'),
    code: true,
    note: {
      en: 'The code expires soon. If you didn’t ask for it, ignore this email.',
      es: 'El código vence pronto. Si no lo pidió, ignore este correo.',
    },
  },
};

const FOOT: Record<Lang, string> = {
  en: 'You get this because this email address was used on Hogarli.',
  es: 'Recibe este correo porque esta dirección se usó en Hogarli.',
};
const FALLBACK: Record<Lang, string> = {
  en: 'If the button doesn’t work, copy this link:',
  es: 'Si el botón no funciona, copie este enlace:',
};

export const isAuthAction = (a: unknown): a is AuthAction => typeof a === 'string' && a in T;

export function renderAuthEmail(action: AuthAction, v: Vars) {
  const t = T[action];
  const l = v.lang;
  const action_ = t.code
    ? `<div style="margin:20px 0 24px;padding:16px 20px;background:${C.panel};border-radius:16px;font-size:30px;font-weight:600;letter-spacing:.2em;text-align:center;color:${C.ink}">${esc(v.token)}</div>`
    : `<p style="margin:24px 0">${button(v.url, t.cta![l], 'orange')}</p>`
      + `<p style="${SMALL}">${FALLBACK[l]}<br><a href="${esc(v.url)}" style="color:${C.ink2};word-break:break-all">${esc(v.url)}</a></p>`;
  const html = layout(`<p style="${P}">${t.body(v)}</p>${action_}<p style="${SMALL};margin:0">${esc(t.note[l])}</p>`,
    esc(FOOT[l]), { title: t.title[l], preheader: t.title[l], lang: l });
  const plainBody = t.body(v).replace(/<[^>]+>/g, '');
  const text = [t.title[l], '', plainBody, '', t.code ? String(v.token ?? '') : `${t.cta![l]}: ${v.url}`, '', t.note[l]].join('\n');
  return { subject: t.subject[l], html, text };
}
