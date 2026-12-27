-- 0132 — детальні налаштування сповіщень (просьба Edward 27.12.2026).
-- Було два перемикачі: email_leads (усе, крім добірок) і email_alerts. Тепер кожен вид листа — свій перемикач:
--   email_leads    — заявки й візити ріелтору, нагадування про заявку без відповіді
--   email_listings — строк оголошень, модерація, перевірка, кінець просування
--   email_reports  — тижневий звіт ріелтора і місячний звіт забудовника
--   email_alerts   — збережені пошуки, зниження ціни, новини й ціни ЖК
--   email_reviews  — прохання оцінити ріелтора після заявки
--   email_tips     — маркетингові ланцюжки (поради й гайди, 0129)
-- Адміну — окремо (діє на пошту і Telegram, бо це «отримувати взагалі»):
--   admin_leads (копії всіх заявок), admin_moderation, admin_reports (скарги), admin_verification, admin_signups (нові ріелтори).
-- Плюс site_settings.notify_off — види листів, які адмін вимкнув для всього сайту (пошта, Telegram, WhatsApp).
-- Службові листи (вхід, запрошення, коди, підтвердження заявки) вимкнути не можна.

alter table public.notify_settings
  add column if not exists email_listings     boolean not null default true,
  add column if not exists email_reports      boolean not null default true,
  add column if not exists email_reviews      boolean not null default true,
  add column if not exists email_tips         boolean not null default true,
  add column if not exists admin_leads        boolean not null default true,
  add column if not exists admin_moderation   boolean not null default true,
  add column if not exists admin_reports      boolean not null default true,
  add column if not exists admin_verification boolean not null default true,
  add column if not exists admin_signups      boolean not null default true;

-- хто вже вимкнув «заявки» чи «добірки» — зберігаємо вибір і для нових підвидів (раз, лише цією міграцією)
do $$ begin
  if not exists (select 1 from pg_attribute where attrelid = 'public.notify_settings'::regclass and attname = 'categories_split_at') then
    alter table public.notify_settings add column categories_split_at timestamptz;
    update public.notify_settings set
      email_listings = email_leads, email_reports = email_leads, email_reviews = email_alerts,
      admin_leads = email_leads, admin_moderation = email_leads, admin_reports = email_leads, admin_verification = email_leads,
      categories_split_at = now();
  end if;
end $$;

grant update (email_listings, email_reports, email_reviews, email_tips,
  admin_leads, admin_moderation, admin_reports, admin_verification, admin_signups) on public.notify_settings to authenticated;

/* ---------- вимкнено для всього сайту ---------- */
alter table public.site_settings add column if not exists notify_off text[] not null default '{}';
grant update (notify_off) on public.site_settings to authenticated;

/** Вид листа → категорія налаштувань. 'always' — службовий, не вимикається. */
create or replace function private.notify_category(p_kind text, p_payload jsonb)
returns text language sql immutable as $$
  select case
    when p_kind = 'lead_agent' and coalesce((p_payload->>'adminCopy')::boolean, false) then 'admin_leads'
    when p_kind in ('lead_agent', 'lead_remind_agent', 'visit_reminder_agent') then 'leads'
    when p_kind in ('expiring', 'review_result', 'verification_result', 'promo_ending', 'promo_ended') then 'listings'
    when p_kind in ('weekly_report', 'dev_month_report') then 'reports'
    when p_kind in ('price_drop', 'saved_search', 'dev_news', 'dev_price_alert') then 'alerts'
    when p_kind = 'review_request' then 'reviews'
    when p_kind in ('lead_receipt', 'visit_reminder') then 'receipts'
    when p_kind = 'moderation' then 'admin_moderation'
    when p_kind = 'report' then 'admin_reports'
    when p_kind = 'verification_request' then 'admin_verification'
    when p_kind = 'admin_signup' then 'admin_signups'
    else 'always'
  end
$$;

/** Чи хоче людина цей вид листа на пошту (s — її рядок налаштувань, може бути порожнім). */
create or replace function private.notify_wants(p_cat text, s public.notify_settings)
returns boolean language sql stable as $$
  select case p_cat
    when 'leads' then coalesce(s.email_leads, true)
    when 'listings' then coalesce(s.email_listings, true)
    when 'reports' then coalesce(s.email_reports, true)
    when 'alerts' then coalesce(s.email_alerts, true)
    when 'reviews' then coalesce(s.email_reviews, true)
    when 'admin_leads' then coalesce(s.admin_leads, true)
    when 'admin_moderation' then coalesce(s.admin_moderation, true)
    when 'admin_reports' then coalesce(s.admin_reports, true)
    when 'admin_verification' then coalesce(s.admin_verification, true)
    when 'admin_signups' then coalesce(s.admin_signups, true)
    else true
  end
$$;

create or replace function public.notify_claim(p_secret text, p_limit int default 25)
returns table (id bigint, kind text, email text, name text, telegram_chat_id bigint, unsub_token text, payload jsonb,
  whatsapp_phone text)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare v_off text[];
begin
  if not private.secret_ok(p_secret) then raise exception 'Not allowed' using errcode = '42501'; end if;
  select coalesce(ss.notify_off, '{}') into v_off from public.site_settings ss where ss.id = 1;
  v_off := coalesce(v_off, '{}');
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
  ), c as (
    select u.*, private.notify_category(u.kind, u.payload) as cat from upd u
  )
  select u.id, u.kind,
    case
      when u.cat = any(v_off) then ''
      when u.user_id is null then u.email
      when not p.active then ''
      when not private.notify_wants(u.cat, s) then ''
      else coalesce(p.email, '')
    end,
    coalesce(p.name, u.payload->>'name', ''),
    case when u.kind in ('lead_agent', 'lead_remind_agent', 'visit_reminder_agent', 'expiring', 'review_result',
                         'moderation', 'report', 'admin_signup')
      and coalesce(p.active, false) and not (u.cat = any(v_off))
      -- адмінські перемикачі вимикають і Telegram: це «отримувати взагалі», а не «на пошту»
      and (u.cat not like 'admin\_%' or private.notify_wants(u.cat, s))
      then s.telegram_chat_id end,
    case when u.user_id is not null then s.unsub_token end,
    u.payload,
    -- WhatsApp — номер, який людина сама привʼязала; пошта вимкнена чи ні — окремий канал зі своїм STOP
    case when u.kind in ('price_drop', 'saved_search', 'dev_news', 'dev_price_alert',
                         'lead_agent', 'lead_remind_agent', 'visit_reminder_agent', 'expiring')
      and coalesce(p.active, false) and not (u.cat = any(v_off))
      and (u.cat not like 'admin\_%' or private.notify_wants(u.cat, s))
      then s.whatsapp_phone end
  from c u
  left join public.profiles p on p.id = u.user_id
  left join public.notify_settings s on s.user_id = u.user_id
  order by u.id;
end $$;
revoke all on function public.notify_claim(text, int) from public;
grant execute on function public.notify_claim(text, int) to anon, authenticated;

/* ---------- копії заявок адмінам — з позначкою, щоб їх можна було вимкнути окремо ---------- */
create or replace function public.notify_on_lead()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_card  jsonb := private.listing_card(new.listing_id);
  v_agent record;
  v_lead  jsonb;
begin
  if new.channel = 'whatsapp' then return new; end if;
  select name, phone, whatsapp into v_agent from public.profiles where id = new.agent_id;
  v_lead := jsonb_build_object(
    'id', new.id, 'channel', new.channel, 'name', new.name, 'phone', new.phone, 'email', new.email,
    'message', new.message, 'visitAt', new.visit_at, 'interests', to_jsonb(new.interests),
    'contactVia', new.contact_via, 'listing', v_card);
  insert into public.notify_outbox (kind, user_id, payload) values ('lead_agent', new.agent_id, v_lead);
  insert into public.notify_outbox (kind, user_id, payload)
  select 'lead_agent', p.id, v_lead || jsonb_build_object('adminCopy', true) from public.profiles p
  where p.is_admin and p.active and p.id <> new.agent_id;
  if coalesce(new.email, '') <> '' then
    insert into public.notify_outbox (kind, email, payload) values ('lead_receipt', new.email,
      v_lead || jsonb_build_object('agent', jsonb_build_object(
        'name', coalesce(v_agent.name, ''), 'phone', coalesce(v_agent.phone, ''), 'whatsapp', coalesce(v_agent.whatsapp, ''))));
  end if;
  return new;
exception when others then
  -- сповіщення ніколи не ламає саму заявку
  raise warning 'notify_on_lead: %', sqlerrm;
  return new;
end $$;

/* ---------- новий ріелтор на сайті — лист адмінам ---------- */
create or replace function public.notify_on_agent_signup()
returns trigger language plpgsql security definer set search_path = public, auth as $$
begin
  if new.role = 'agent' and (tg_op = 'INSERT' or old.role is distinct from 'agent') then
    insert into public.notify_outbox (kind, user_id, payload)
    select 'admin_signup', a.id, jsonb_build_object(
      'accountId', new.id, 'name', coalesce(new.name, ''),
      'email', coalesce((select u.email from auth.users u where u.id = new.id), ''),
      'phone', coalesce(new.phone, ''))
    from public.profiles a where a.is_admin and a.active and a.id <> new.id;
  end if;
  return new;
exception when others then
  raise warning 'notify_on_agent_signup: %', sqlerrm;
  return new;
end $$;
drop trigger if exists profiles_notify_agent_signup on public.profiles;
create trigger profiles_notify_agent_signup after insert or update of role on public.profiles
  for each row execute function public.notify_on_agent_signup();
revoke all on function public.notify_on_agent_signup() from public, anon, authenticated;

/* ---------- відписка з листа: кожна категорія своя ---------- */
create or replace function public.notify_unsubscribe(p_token text, p_what text default 'alerts')
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if p_token is null or length(p_token) < 20 then return false; end if;
  update public.notify_settings set
    email_alerts   = case when p_what in ('alerts', 'all') then false else email_alerts end,
    email_leads    = case when p_what in ('leads', 'all') then false else email_leads end,
    email_listings = case when p_what in ('listings', 'all') then false else email_listings end,
    email_reports  = case when p_what in ('reports', 'all') then false else email_reports end,
    email_reviews  = case when p_what in ('reviews', 'all') then false else email_reviews end,
    email_tips     = case when p_what in ('tips', 'all') then false else email_tips end,
    admin_leads        = case when p_what = 'admin_leads' then false else admin_leads end,
    admin_moderation   = case when p_what = 'admin_moderation' then false else admin_moderation end,
    admin_reports      = case when p_what = 'admin_reports' then false else admin_reports end,
    admin_verification = case when p_what = 'admin_verification' then false else admin_verification end,
    admin_signups      = case when p_what = 'admin_signups' then false else admin_signups end
  where unsub_token = p_token;
  return found;
end $$;
revoke all on function public.notify_unsubscribe(text, text) from public;
grant execute on function public.notify_unsubscribe(text, text) to anon, authenticated;

/* ---------- маркетингові ланцюжки слухаються email_tips і вимкнення для сайту ---------- */
create or replace function public.marketing_unsubscribe(p_token text)
returns boolean language plpgsql security definer set search_path = public, auth as $$
declare r public.marketing_contacts;
begin
  update public.marketing_contacts set unsubscribed_at = coalesce(unsubscribed_at, now()) where token = p_token
    returning * into r;
  if not found then return false; end if;
  -- у людини з акаунтом гасимо й перемикач «Tips and guides», щоб налаштування показували правду
  update public.notify_settings s set email_tips = false
   where s.user_id = r.user_id
      or s.user_id in (select u.id from auth.users u where lower(u.email) = lower(r.email));
  return true;
end $$;
revoke all on function public.marketing_unsubscribe(text) from public;
grant execute on function public.marketing_unsubscribe(text) to anon, authenticated;

create or replace function public.marketing_due(p_secret text, p_limit int)
returns table (
  id bigint, email text, lang text, sequence text, step int, token text, area text, created_at timestamptz,
  user_id uuid, name text, has_avatar boolean, has_contacts boolean, verified boolean,
  listings_total int, listings_active int, leads_total int
) language plpgsql stable security definer set search_path = public, auth as $$
begin
  if not private.secret_ok(p_secret) then raise exception 'Not allowed' using errcode = '42501'; end if;
  -- адмін вимкнув ланцюжки для всього сайту — нікому нічого (кроки не зсуваються, просто чекають)
  if exists (select 1 from public.site_settings ss where ss.id = 1 and 'tips' = any(ss.notify_off)) then return; end if;
  return query
    select c.id, c.email, c.lang, c.sequence, c.step, c.token, c.area, c.created_at,
      c.user_id, coalesce(p.name, ''), coalesce(p.avatar, '') <> '',
      coalesce(p.phone, '') <> '' or coalesce(p.whatsapp, '') <> '', coalesce(p.verified, false),
      (select count(*)::int from public.listings l where l.agent_id = c.user_id),
      (select count(*)::int from public.listings l where l.agent_id = c.user_id and l.active),
      (select count(*)::int from public.leads d where d.agent_id = c.user_id)
    from public.marketing_contacts c
    left join public.profiles p on p.id = c.user_id
    where c.finished_at is null and c.unsubscribed_at is null and c.next_at is not null and c.next_at <= now()
      and (c.user_id is null or coalesce(p.active, false))
      -- людина з акаунтом вимкнула «Tips and guides» (за user_id або за тією ж адресою)
      and not exists (
        select 1 from public.notify_settings s
        where not s.email_tips
          and (s.user_id = c.user_id or s.user_id in (select u.id from auth.users u where lower(u.email) = lower(c.email))))
    order by c.next_at
    limit greatest(1, least(coalesce(p_limit, 200), 500));
end $$;
revoke all on function public.marketing_due(text, int) from public;
grant execute on function public.marketing_due(text, int) to anon, authenticated;
