# Шаблони листів Supabase Auth

Листи підтвердження пошти, входу за посиланням, скидання пароля тощо шле сам Supabase, тож їхній вигляд
задається не в коді сайту, а в дашборді. Файли тут зібрані скриптом `scripts/email-templates.ts` із того ж
каркаса, що й листи сайту (`lib/notify/emailKit.ts`). Мова — з `user_metadata.lang` (`es` → іспанська, інакше англійська).

Як вставити: Supabase → Authentication → Emails → Templates → для кожного шаблону вставити **Subject** і весь
вміст файлу в **Message body (HTML)** → Save.

| Шаблон у Supabase | Файл | Subject |
|---|---|---|
| Confirm signup | `confirmation.html` | `{{ if eq (printf "%v" .Data.lang) "es" }}Confirme su correo en Hogarli{{ else }}Confirm your email on Hogarli{{ end }}` |
| Invite user | `invite.html` | `{{ if eq (printf "%v" .Data.lang) "es" }}Le invitaron a Hogarli{{ else }}You’re invited to Hogarli{{ end }}` |
| Magic Link | `magic_link.html` | `{{ if eq (printf "%v" .Data.lang) "es" }}Su enlace para entrar en Hogarli{{ else }}Your Hogarli sign-in link{{ end }}` |
| Change Email Address | `email_change.html` | `{{ if eq (printf "%v" .Data.lang) "es" }}Confirme su nuevo correo en Hogarli{{ else }}Confirm your new email on Hogarli{{ end }}` |
| Reset Password | `recovery.html` | `{{ if eq (printf "%v" .Data.lang) "es" }}Restablezca su contraseña de Hogarli{{ else }}Reset your Hogarli password{{ end }}` |
| Reauthentication | `reauthentication.html` | `{{ if eq (printf "%v" .Data.lang) "es" }}Su código de confirmación de Hogarli{{ else }}Your Hogarli confirmation code{{ end }}` |

Ще два налаштування там само, щоб посилання з листів вели куди треба:

- Authentication → URL Configuration → **Site URL** `https://www.hogarli.com`, у **Redirect URLs** — `https://www.hogarli.com/**`
  і `https://hogarli.com/**` (інакше Supabase відкидає повернення на сторінку запрошення і веде на головну).
- Authentication → Emails → **SMTP Settings** — свій SMTP (Resend: `smtp.resend.com`, порт 465, користувач `resend`,
  пароль — API-ключ), відправник `Hogarli <hello@hogarli.com>`. Вбудований SMTP Supabase шле кілька листів на годину.

Змінили каркас у `emailKit.ts` — перезберіть файли (команда у шапці скрипта) і вставте заново.
