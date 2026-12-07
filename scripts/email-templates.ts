/**
 * Збирає шаблони листів Supabase Auth (supabase/templates/*.html) з того ж каркаса, що й листи сайту
 * (lib/notify/emailKit.ts), щоб вони не розходились. Мова — з user_metadata.lang ('es' або 'en'),
 * яку пишуть /api/auth/signup і /api/claim.
 *
 * Запуск: NEXT_PUBLIC_SITE_URL=https://hogarli.com npx esbuild scripts/email-templates.ts --bundle \
 *   --platform=node --outfile=/tmp/email-templates.js && node /tmp/email-templates.js
 * Потім кожен файл вставити в Supabase → Authentication → Emails → Templates (тема — у SUBJECTS нижче
 * і в supabase/templates/README.md).
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { C, P, SMALL, button, esc, layout } from '../lib/notify/emailKit';

type Lang = 'en' | 'es';
type Tpl = {
  title: Record<Lang, string>;
  subject: Record<Lang, string>;
  body: Record<Lang, string>;
  cta?: Record<Lang, string>;
  /** Замість кнопки — код (reauthentication) */
  code?: boolean;
  note: Record<Lang, string>;
};

const URL_ = '{{ .ConfirmationURL }}';

export const TEMPLATES: Record<string, Tpl> = {
  confirmation: {
    subject: { en: 'Confirm your email on Hogarli', es: 'Confirme su correo en Hogarli' },
    title: { en: 'Confirm your email', es: 'Confirme su correo' },
    body: {
      en: 'Welcome to Hogarli. Confirm <b>{{ .Email }}</b> to finish creating your account — then you can save homes, follow projects and talk to agents.',
      es: 'Bienvenido a Hogarli. Confirme <b>{{ .Email }}</b> para terminar de crear su cuenta; después podrá guardar inmuebles, seguir proyectos y hablar con agentes.',
    },
    cta: { en: 'Confirm my email', es: 'Confirmar mi correo' },
    note: {
      en: 'If you didn’t create an account on Hogarli, ignore this email: nothing happens without your click.',
      es: 'Si no creó una cuenta en Hogarli, ignore este correo: sin su clic no pasa nada.',
    },
  },
  invite: {
    subject: { en: 'You’re invited to Hogarli', es: 'Le invitaron a Hogarli' },
    title: { en: 'You’re invited to Hogarli', es: 'Le invitaron a Hogarli' },
    body: {
      en: 'An account on Hogarli was created for <b>{{ .Email }}</b>. Accept the invitation and choose your password to get in.',
      es: 'Se creó una cuenta en Hogarli para <b>{{ .Email }}</b>. Acepte la invitación y elija su contraseña para entrar.',
    },
    cta: { en: 'Accept the invitation', es: 'Aceptar la invitación' },
    note: {
      en: 'If you didn’t expect this, ignore this email: nothing happens without your click.',
      es: 'Si no esperaba este correo, ignórelo: sin su clic no pasa nada.',
    },
  },
  magic_link: {
    subject: { en: 'Your Hogarli sign-in link', es: 'Su enlace para entrar en Hogarli' },
    title: { en: 'Sign in to Hogarli', es: 'Entre en Hogarli' },
    body: {
      en: 'Tap the button to sign in as <b>{{ .Email }}</b>. No password needed.',
      es: 'Toque el botón para entrar como <b>{{ .Email }}</b>. No hace falta contraseña.',
    },
    cta: { en: 'Sign in', es: 'Entrar' },
    note: {
      en: 'The link works once and expires soon. If you didn’t ask to sign in, ignore this email.',
      es: 'El enlace funciona una sola vez y vence pronto. Si no pidió entrar, ignore este correo.',
    },
  },
  recovery: {
    subject: { en: 'Reset your Hogarli password', es: 'Restablezca su contraseña de Hogarli' },
    title: { en: 'Reset your password', es: 'Restablezca su contraseña' },
    body: {
      en: 'Someone asked to reset the password for <b>{{ .Email }}</b>. If it was you, choose a new one.',
      es: 'Alguien pidió restablecer la contraseña de <b>{{ .Email }}</b>. Si fue usted, elija una nueva.',
    },
    cta: { en: 'Choose a new password', es: 'Elegir una nueva contraseña' },
    note: {
      en: 'The link works once and expires soon. If you didn’t ask for this, ignore this email: your password stays the same.',
      es: 'El enlace funciona una sola vez y vence pronto. Si no lo pidió, ignore este correo: su contraseña no cambia.',
    },
  },
  email_change: {
    subject: { en: 'Confirm your new email on Hogarli', es: 'Confirme su nuevo correo en Hogarli' },
    title: { en: 'Confirm your new email', es: 'Confirme su nuevo correo' },
    body: {
      en: 'You asked to change the email of your Hogarli account from <b>{{ .Email }}</b> to <b>{{ .NewEmail }}</b>.',
      es: 'Pidió cambiar el correo de su cuenta de Hogarli de <b>{{ .Email }}</b> a <b>{{ .NewEmail }}</b>.',
    },
    cta: { en: 'Confirm the change', es: 'Confirmar el cambio' },
    note: {
      en: 'If you didn’t ask for this, ignore this email and your email stays the same.',
      es: 'Si no lo pidió, ignore este correo y su correo no cambia.',
    },
  },
  reauthentication: {
    subject: { en: 'Your Hogarli confirmation code', es: 'Su código de confirmación de Hogarli' },
    title: { en: 'Confirm it’s you', es: 'Confirme que es usted' },
    body: {
      en: 'Enter this code on Hogarli to continue:',
      es: 'Ingrese este código en Hogarli para continuar:',
    },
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

export function renderAuth(t: Tpl, lang: Lang) {
  const action = t.code
    ? `<div style="margin:20px 0 24px;padding:16px 20px;background:${C.panel};border-radius:16px;font-size:30px;font-weight:600;letter-spacing:.2em;text-align:center;color:${C.ink}">{{ .Token }}</div>`
    : `<p style="margin:24px 0">${button(URL_, t.cta![lang], 'orange')}</p>`
      + `<p style="${SMALL}">${FALLBACK[lang]}<br><a href="${URL_}" style="color:${C.ink2};word-break:break-all">${URL_}</a></p>`;
  return layout(`<p style="${P}">${t.body[lang]}</p>${action}<p style="${SMALL};margin:0">${esc(t.note[lang])}</p>`,
    esc(FOOT[lang]), { title: t.title[lang], preheader: t.title[lang], lang });
}

/** Один файл на шаблон: іспанська, якщо user_metadata.lang = 'es', інакше англійська */
export const bilingual = (t: Tpl) =>
  `{{ if eq (printf "%v" .Data.lang) "es" }}${renderAuth(t, 'es')}{{ else }}${renderAuth(t, 'en')}{{ end }}\n`;

if (require.main === module) {
  const dir = process.argv[2] ?? 'supabase/templates';
  mkdirSync(dir, { recursive: true });
  for (const [name, t] of Object.entries(TEMPLATES)) writeFileSync(`${dir}/${name}.html`, bilingual(t));
  console.log(`wrote ${Object.keys(TEMPLATES).length} templates to ${dir}`);
}
