-- 0111: сповіщення в WhatsApp (WhatsApp Business Cloud API).
-- Людина сама пише нашому номеру «START <токен>» (кнопка «Connect WhatsApp» у налаштуваннях сповіщень відкриває
-- wa.me з готовим текстом) — це і є її згода; вебхук /api/whatsapp/webhook привʼязує номер до акаунта.
-- «STOP» у чаті відʼєднує номер. Шле застосунок (lib/notify), без ключів WHATSAPP_* канал мовчить, як Telegram без бота.
-- Покупцю — збережені пошуки, зниження ціни, новини й ціни ЖК, на які він підписаний; ріелтору — ще й заявки, як у Telegram.

alter table public.notify_settings
  add column if not exists whatsapp_phone text check (whatsapp_phone ~ '^[0-9]{8,15}$'),
  add column if not exists whatsapp_token text not null default replace(gen_random_uuid()::text, '-', '');
create unique index if not exists notify_settings_wa_token on public.notify_settings (whatsapp_token);

-- сам користувач може лише відʼєднати номер (поставити null), привʼязати — тільки вебхук
create or replace function public.notify_settings_guard()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user not in ('authenticated', 'anon') then return new; end if;
  if new.user_id is distinct from old.user_id
     or new.telegram_token is distinct from old.telegram_token
     or new.whatsapp_token is distinct from old.whatsapp_token
     or new.unsub_token is distinct from old.unsub_token
     or (new.telegram_chat_id is distinct from old.telegram_chat_id and new.telegram_chat_id is not null)
     or (new.whatsapp_phone is distinct from old.whatsapp_phone and new.whatsapp_phone is not null) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  return new;
end $$;
revoke all on function public.notify_settings_guard() from public, anon, authenticated;
grant update (whatsapp_phone) on public.notify_settings to authenticated;

-- «START <токен>» з номера p_phone: привʼязуємо, повертаємо імʼя (null — токен не знайдено)
create or replace function public.whatsapp_link(p_secret text, p_token text, p_phone text)
returns text language plpgsql security definer set search_path = public as $$
declare v_name text;
begin
  if not private.secret_ok(p_secret) then raise exception 'Not allowed' using errcode = '42501'; end if;
  if p_phone !~ '^[0-9]{8,15}$' then return null; end if;
  -- один номер — один акаунт: з попереднього відʼєднуємо
  update public.notify_settings set whatsapp_phone = null where whatsapp_phone = p_phone and whatsapp_token <> p_token;
  update public.notify_settings s set whatsapp_phone = p_phone
   where s.whatsapp_token = p_token
  returning (select coalesce(p.name, '') from public.profiles p where p.id = s.user_id) into v_name;
  return v_name;
end $$;

-- «STOP» з номера: відʼєднуємо; true — номер був привʼязаний
create or replace function public.whatsapp_stop(p_secret text, p_phone text)
returns boolean language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not private.secret_ok(p_secret) then raise exception 'Not allowed' using errcode = '42501'; end if;
  update public.notify_settings set whatsapp_phone = null where whatsapp_phone = p_phone;
  get diagnostics n = row_count;
  return n > 0;
end $$;

revoke all on function public.whatsapp_link(text, text, text) from public;
revoke all on function public.whatsapp_stop(text, text) from public;
grant execute on function public.whatsapp_link(text, text, text) to anon, authenticated;
grant execute on function public.whatsapp_stop(text, text) to anon, authenticated;

-- notify_claim (0077) + номер WhatsApp. Тип результату змінився — функцію треба перестворити.
drop function if exists public.notify_claim(text, int);
create function public.notify_claim(p_secret text, p_limit int default 25)
returns table (id bigint, kind text, email text, name text, telegram_chat_id bigint, unsub_token text, payload jsonb,
  whatsapp_phone text)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
begin
  if not private.secret_ok(p_secret) then raise exception 'Not allowed' using errcode = '42501'; end if;
  return query
  with batch as (
    select o.id from public.notify_outbox o
    where o.sent_at is null and o.attempts < 5
      and (o.locked_at is null or o.locked_at < now() - interval '10 minutes')
    order by o.id limit least(greatest(p_limit, 1), 100)
    for update skip locked
  ), upd as (
    update public.notify_outbox o set attempts = o.attempts + 1, locked_at = now()
    from batch b where o.id = b.id
    returning o.*
  )
  select u.id, u.kind,
    case
      when u.user_id is null then u.email
      when not p.active then ''
      when u.kind in ('price_drop', 'saved_search', 'review_request', 'dev_news', 'dev_price_alert') and not coalesce(s.email_alerts, true) then ''
      when u.kind not in ('price_drop', 'saved_search', 'review_request', 'dev_news', 'dev_price_alert') and not coalesce(s.email_leads, true) then ''
      else coalesce(p.email, '')
    end,
    coalesce(p.name, u.payload->>'name', ''),
    case when u.kind in ('lead_agent', 'lead_remind_agent', 'visit_reminder_agent', 'expiring', 'review_result', 'moderation', 'report')
      and coalesce(p.active, false) then s.telegram_chat_id end,
    case when u.user_id is not null then s.unsub_token end,
    u.payload,
    -- WhatsApp — номер, який людина сама привʼязала; пошта вимкнена чи ні — окремий канал зі своїм STOP
    case when u.kind in ('price_drop', 'saved_search', 'dev_news', 'dev_price_alert',
                         'lead_agent', 'lead_remind_agent', 'visit_reminder_agent', 'expiring')
      and coalesce(p.active, false) then s.whatsapp_phone end
  from upd u
  left join public.profiles p on p.id = u.user_id
  left join public.notify_settings s on s.user_id = u.user_id
  order by u.id;
end $$;
revoke all on function public.notify_claim(text, int) from public;
grant execute on function public.notify_claim(text, int) to anon, authenticated;
