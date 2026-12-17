/*
 * 0119 — «Connect Hogarli» в один клік (рішення Edward 17.12.2026).
 *
 * Інша система (поки одна: Hestio Stay) відкриває hogarli.com/connect. Людина входить у Hogarli,
 * бачить, що отримає застосунок, і тисне «Allow». Hogarli записує одноразовий код (10 хвилин) і
 * повертає людину назад з кодом. Сервер застосунку міняє код на ключ API (OAuth 2.0 з PKCE: без
 * спільного секрету, код без code_verifier нічого не дає). Ключ створюється вже з адресою для заявок
 * і секретом підпису, тож людині нічого не треба копіювати.
 *
 * Повторне підключення того ж застосунку для того ж ріелтора / команди відкликає старий ключ:
 * у застосунку завжди один живий ключ, у кабінеті — один рядок «Hestio Stay».
 */

-- Яким застосунком створено ключ (порожньо — створено вручну в кабінеті)
alter table public.api_keys add column if not exists app text not null default '';
alter table public.api_keys drop constraint if exists api_keys_app;
alter table public.api_keys add constraint api_keys_app check (char_length(app) <= 40);
grant select (app) on public.api_keys to authenticated;

create table if not exists public.api_connect_codes (
  code_hash    text primary key,
  agent_id     uuid not null references public.profiles(id) on delete cascade,
  agency_id    uuid references public.agencies(id) on delete cascade,
  app          text not null,
  redirect_uri text not null,
  webhook_url  text not null default '',
  challenge    text not null,
  created_at   timestamptz not null default now(),
  expires_at   timestamptz not null default now() + interval '10 minutes',
  used_at      timestamptz,
  constraint api_connect_codes_hash check (code_hash ~ '^[0-9a-f]{64}$'),
  constraint api_connect_codes_challenge check (challenge ~ '^[A-Za-z0-9_-]{43}$'),
  constraint api_connect_codes_app check (char_length(app) between 1 and 40),
  constraint api_connect_codes_redirect check (char_length(redirect_uri) <= 1000),
  constraint api_connect_codes_webhook check (webhook_url = '' or (char_length(webhook_url) <= 1000 and webhook_url ~* '^https://'))
);
-- Читають і пишуть лише функції нижче
alter table public.api_connect_codes enable row level security;
revoke all on public.api_connect_codes from anon, authenticated;

/*
 * «Allow» від імені людини, що увійшла. p_agency — ключ команди (людина має вести її оголошення),
 * null — особистий. Тариф має давати API, як і для ключа з кабінету.
 */
create or replace function public.api_connect_grant(
  p_code_hash text, p_app text, p_agency uuid, p_redirect text, p_webhook text, p_challenge text
) returns boolean language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_agency uuid;
begin
  if v_uid is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  perform 1 from public.profiles where id = v_uid and role = 'agent' and coalesce(active, true);
  if not found then raise exception 'Only realtor and agency accounts can connect apps' using errcode = '42501'; end if;
  if p_agency is not null and not public.agency_can(p_agency, 'listings') then
    raise exception 'Only the team owner, a manager or a listing editor can connect the whole team' using errcode = '42501';
  end if;
  select agency_id into v_agency from public.profiles where id = v_uid;
  if not private.api_plan_ok(coalesce(p_agency, v_agency), v_uid) then
    raise exception 'The API is included in the Business plan and in developer plans' using errcode = 'P0001';
  end if;
  delete from public.api_connect_codes where expires_at < now() - interval '1 day';
  insert into public.api_connect_codes (code_hash, agent_id, agency_id, app, redirect_uri, webhook_url, challenge)
  values (p_code_hash, v_uid, p_agency, p_app, p_redirect, coalesce(p_webhook, ''), p_challenge);
  return true;
end $$;
revoke all on function public.api_connect_grant(text, text, uuid, text, text, text) from public;
grant execute on function public.api_connect_grant(text, text, uuid, text, text, text) to authenticated;

/*
 * Обмін коду на ключ — сервер застосунку, з секретом сервера Hogarli (p_secret). Код одноразовий,
 * живе 10 хвилин, має збігтися застосунок, адреса повернення і sha256(code_verifier).
 * Ключ (відбиток і префікс) та секрет підпису заявок робить Node; тут — лише запис.
 */
create or replace function public.api_connect_redeem(
  p_secret text, p_code_hash text, p_app text, p_redirect text, p_challenge text,
  p_name text, p_key_hash text, p_prefix text, p_webhook_secret text
) returns jsonb language plpgsql security definer set search_path = public as $$
declare c public.api_connect_codes; v_id uuid; v_active int;
begin
  if not private.secret_ok(p_secret) then raise exception 'Not allowed' using errcode = '42501'; end if;
  select * into c from public.api_connect_codes where code_hash = p_code_hash for update;
  if not found or c.used_at is not null or c.expires_at < now()
     or c.app <> p_app or c.redirect_uri <> p_redirect or c.challenge <> p_challenge then
    return null;
  end if;
  update public.api_connect_codes set used_at = now() where code_hash = p_code_hash;

  -- той самий застосунок, та сама людина й команда: новий ключ замінює старий
  update public.api_keys set revoked_at = now()
   where agent_id = c.agent_id and agency_id is not distinct from c.agency_id and app = c.app and revoked_at is null;
  select count(*) into v_active from public.api_keys where agent_id = c.agent_id and revoked_at is null;
  if v_active >= 10 then raise exception 'Up to 10 active keys. Revoke one you no longer use.' using errcode = 'P0001'; end if;

  insert into public.api_keys (agent_id, agency_id, name, prefix, key_hash, app, webhook_url, webhook_secret)
  values (c.agent_id, c.agency_id, left(p_name, 80), p_prefix, p_key_hash, c.app, c.webhook_url,
          case when c.webhook_url <> '' then p_webhook_secret else '' end)
  returning id into v_id;

  -- оголошення, створені старим ключем цього застосунку, переходять на новий: заявки по них ідуть далі
  update public.listings set api_key_id = v_id
   where api_key_id in (select id from public.api_keys
                         where agent_id = c.agent_id and agency_id is not distinct from c.agency_id
                           and app = c.app and id <> v_id and revoked_at is not null);

  return jsonb_build_object(
    'keyId', v_id, 'team', c.agency_id is not null,
    'agentName', (select name from public.profiles where id = c.agent_id),
    'agentEmail', (select coalesce(email, '') from public.profiles where id = c.agent_id),
    'agencyName', (select name from public.agencies where id = c.agency_id),
    'webhook', c.webhook_url <> '');
end $$;
revoke all on function public.api_connect_redeem(text, text, text, text, text, text, text, text, text) from public;
grant execute on function public.api_connect_redeem(text, text, text, text, text, text, text, text, text) to anon, authenticated;
