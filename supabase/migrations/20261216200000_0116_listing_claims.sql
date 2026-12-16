-- 0116 — риелтор забирает импортированные объявления (16.12.2026).
--
-- Импортированные агенции (Innova, CS, RE/MAX…) висят на служебном аккаунте Hogarli, а у объявлений
-- есть email агента на сайте-источнике (source_agent_email, 0105). Забрать можно двумя путями:
--   1) сам: на странице агенции или объявления «Is this yours?» → выбрать свой email (показываем
--      маскированным) → код на этот email → объявления переходят на его аккаунт;
--   2) по письму от Hogarli: админ рассылает «ваши N объявлений уже на Hogarli» со ссылкой
--      /claim-listings/<token>; ссылка из письма сама доказывает доступ к ящику.
-- Если подтверждён общий email агенции (agencies.email) или у агенции один контакт — человек
-- становится владельцем агенции целиком. Иначе (сеть вроде RE/MAX) — входит в агенцию агентом
-- и получает только свои объявления.

alter table public.agencies add column if not exists claimable boolean not null default false;
alter table public.agencies add column if not exists claimed_at timestamptz;
grant select (claimable, claimed_at) on public.agencies to anon, authenticated;

-- агенции из импорта: у владельца есть объявления с данными источника
update public.agencies a set claimable = true
 where a.claimed_at is null and exists (
   select 1 from public.listings l
    where l.agency_id = a.id and l.agent_id = a.owner_id
      and (l.source_agent_email ~ '@' or coalesce(l.source_name, '') <> ''));

create table if not exists public.listing_claims (
  id           uuid primary key default gen_random_uuid(),
  kind         text not null check (kind in ('code', 'invite')),
  agency_id    uuid not null references public.agencies(id) on delete cascade,
  email        text not null,
  lang         text not null default 'es' check (lang in ('en', 'es')),
  code_hash    text,
  token        text unique,
  attempts     int not null default 0,
  requested_by uuid references public.profiles(id) on delete set null,
  created_by   uuid references public.profiles(id) on delete set null,
  created_at   timestamptz not null default now(),
  expires_at   timestamptz not null,
  opened_at    timestamptz,
  revoked_at   timestamptz,
  claimed_at   timestamptz,
  claimed_by   uuid references public.profiles(id) on delete set null,
  listings     int not null default 0,
  whole        boolean not null default false
);
create index if not exists listing_claims_agency_idx on public.listing_claims (agency_id, email, created_at desc);
create index if not exists listing_claims_user_idx on public.listing_claims (requested_by, created_at desc);
alter table public.listing_claims enable row level security;
revoke all on public.listing_claims from anon, authenticated;

/* ---------- перенос не упирается в лимит тарифа ---------- */
-- Забранные объявления уже опубликованы: «сверх лимита ничего не снимаем» (раздел 10 DESIGN.md).
-- Функция переноса ставит hogarli.claiming = on на свою транзакцию, и мягкие лимиты её пропускают.

create or replace function public.billing_check_listing()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_subj record;
  v_max  int;
  v_used int;
begin
  -- опубліковане не чекає тарифу
  if new.active then new.plan_wait := false; end if;
  if not new.active or new.development_id is not null then return new; end if;
  if tg_op = 'UPDATE' and old.active and old.development_id is null
     and old.agency_id is not distinct from new.agency_id and old.agent_id = new.agent_id then
    return new;
  end if;
  if auth.uid() is null or public.is_admin()
     or coalesce(current_setting('hogarli.claiming', true), '') = 'on'
     or not (select enforce from private.billing_config where id = 1) then
    return new;
  end if;
  select * into v_subj from public.billing_subject(new.agency_id, new.agent_id);
  v_max := public.billing_limit_of(v_subj.kind, v_subj.id, 'listings');
  if v_max is null then return new; end if;
  select count(*) into v_used from public.listings l
    where l.active and l.development_id is null and l.id <> new.id
      and case when v_subj.kind = 'agency' then l.agency_id = v_subj.id else l.agent_id = v_subj.id and l.agency_id is null end;
  if v_used >= v_max then
    new.active := false;
    new.plan_wait := true;
  end if;
  return new;
end $$;

create or replace function public.billing_check_seat()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_plan public.billing_plans;
  v_max  int;
  v_used int;
begin
  if auth.uid() is null or public.is_admin()
     or coalesce(current_setting('hogarli.claiming', true), '') = 'on'
     or not (select enforce from private.billing_config where id = 1) then
    return new;
  end if;
  v_max := public.billing_limit_of('agency', new.agency_id, 'seats');
  if v_max is null then return new; end if;
  select count(*) into v_used from public.agency_members where agency_id = new.agency_id;
  if v_used >= v_max then
    v_plan := public.billing_plan_of('agency', new.agency_id);
    raise exception 'This team''s % plan allows % people. The owner can upgrade on the Plan tab.', v_plan.name, v_max
      using errcode = 'P0001', hint = 'plan_limit';
  end if;
  return new;
end $$;

/* ---------- контакты агенции ---------- */

/** «i•••@innova.hn»: первая буква и домен, остальное скрыто. */
create or replace function public.listing_claim_mask(p_email text)
returns text language sql immutable set search_path = public as $$
  select left(split_part(p_email, '@', 1), 1) || '•••@' || split_part(p_email, '@', 2)
$$;

/** Кому можно забрать объявления агенции: email источника и общий email агенции, с числом объявлений. */
create or replace function public.listing_claim_contacts(p_agency uuid)
returns table (email text, name text, listings int, whole boolean)
language sql stable security definer set search_path = public as $$
  with a as (select * from public.agencies where id = p_agency and claimable),
  held as (
    select lower(btrim(l.source_agent_email)) as email, max(nullif(btrim(l.source_agent), '')) as name, count(*)::int as n
      from public.listings l join a on a.id = l.agency_id
     where l.agent_id = a.owner_id and l.source_agent_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'
     group by 1
  ),
  total as (select count(*)::int as n from public.listings l join a on a.id = l.agency_id where l.agent_id = a.owner_id),
  -- один источник-email на всю агенцию (за всё время, не только оставшиеся) — значит, это сама агенция
  single as (select count(distinct lower(btrim(l.source_agent_email))) = 1 as yes
               from public.listings l join a on a.id = l.agency_id where l.source_agent_email ~ '@'),
  team as (select lower(btrim(a.email)) as email from a where a.email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$')
  select h.email, h.name,
         case when h.email = (select email from team) or (select yes from single) then (select n from total) else h.n end,
         coalesce(h.email = (select email from team), false) or coalesce((select yes from single), false)
    from held h
  union all
  select t.email, (select name from a), (select n from total), true
    from team t where not exists (select 1 from held h where h.email = t.email)
$$;
revoke all on function public.listing_claim_contacts(uuid) from public, anon, authenticated;

/** Публичная сводка для плашки «Is this your agency?»: контакты только маскированные. */
create or replace function public.listing_claim_info(p_agency uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select case when not exists (select 1 from public.agencies where id = p_agency and claimable) then null
  else jsonb_build_object(
    'agency', (select jsonb_build_object('id', a.id, 'name', a.name, 'brand', a.brand) from public.agencies a where a.id = p_agency),
    'contacts', coalesce((select jsonb_agg(jsonb_build_object(
        'ref', md5(c.email), 'masked', public.listing_claim_mask(c.email), 'name', coalesce(c.name, ''),
        'listings', c.listings, 'whole', c.whole) order by c.whole desc, c.listings desc)
      from public.listing_claim_contacts(p_agency) c), '[]'::jsonb))
  end
$$;
revoke all on function public.listing_claim_info(uuid) from public;
grant execute on function public.listing_claim_info(uuid) to anon, authenticated;

/* ---------- сам перенос ---------- */

create or replace function public.listing_claim_apply(p_agency uuid, p_email text, p_user uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  a public.agencies; v_holder uuid; v_whole boolean; v_n int := 0; v_name text; v_phone text; me public.profiles;
begin
  select * into a from public.agencies where id = p_agency for update;
  if not found or not a.claimable then
    raise exception 'This agency has already been claimed. If it’s yours, write to Hogarli.';
  end if;
  v_holder := a.owner_id;
  if v_holder = p_user then raise exception 'These listings are already in your account'; end if;
  select c.whole into v_whole from public.listing_claim_contacts(p_agency) c where c.email = p_email;
  if v_whole is null then raise exception 'There are no listings left for this email'; end if;

  perform set_config('hogarli.claiming', 'on', true);

  select max(nullif(btrim(source_agent), '')), max(nullif(btrim(source_agent_phone), '')) into v_name, v_phone
    from public.listings where agency_id = a.id and agent_id = v_holder and lower(btrim(source_agent_email)) = p_email;

  -- роль риелтора; из профиля ничего не теряем, заполняем только пустое
  update public.profiles p set
    role = case when p.role = 'user' then 'agent' else p.role end,
    name = case when v_name is not null and not v_whole and coalesce(btrim(p.name), '') = '' then v_name else p.name end,
    phone = case when v_phone is not null and coalesce(p.phone, '') = '' then v_phone else p.phone end,
    whatsapp = case when v_phone is not null and coalesce(p.whatsapp, '') = '' then v_phone else p.whatsapp end
  where p.id = p_user returning * into me;
  if not found then raise exception 'Profile not found'; end if;

  insert into public.agency_members (agency_id, profile_id, is_owner) values (a.id, p_user, v_whole)
  on conflict (agency_id, profile_id) do update set is_owner = public.agency_members.is_owner or excluded.is_owner;
  if v_whole or me.agency_id is null then
    update public.profiles set agency_id = a.id, is_owner = v_whole where id = p_user;
  end if;

  update public.listings l set agent_id = p_user, source_agent = '', source_agent_phone = ''
   where l.agency_id = a.id and l.agent_id = v_holder
     and (v_whole or lower(btrim(l.source_agent_email)) = p_email);
  get diagnostics v_n = row_count;

  if v_whole then
    update public.developments set agent_id = p_user where agency_id = a.id and agent_id = v_holder;
    update public.agencies set owner_id = p_user, claimable = false, claimed_at = now() where id = a.id;
    delete from public.agency_members where agency_id = a.id and profile_id = v_holder;
    -- служебный аккаунт переключаем на любую свою агенцию
    update public.profiles set
      agency_id = (select m.agency_id from public.agency_members m where m.profile_id = v_holder limit 1),
      is_owner = coalesce((select m.is_owner from public.agency_members m where m.profile_id = v_holder limit 1), false)
     where id = v_holder and agency_id = a.id;
  elsif not exists (select 1 from public.listings where agency_id = a.id and agent_id = v_holder) then
    update public.agencies set claimable = false where id = a.id;
  end if;

  -- остальные открытые запросы на этот email больше не нужны
  update public.listing_claims set revoked_at = now()
   where agency_id = a.id and (email = p_email or v_whole) and claimed_at is null and revoked_at is null;

  return jsonb_build_object('agencyId', a.id, 'agency', a.name, 'listings', v_n, 'whole', v_whole);
end $$;
revoke all on function public.listing_claim_apply(uuid, text, uuid) from public, anon, authenticated;

/* ---------- путь 1: код на email ---------- */

create or replace function public.listing_claim_start(p_agency uuid, p_ref text, p_lang text default 'es')
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_email text; v_me text; v_code text; c public.listing_claims; r jsonb; v_n int;
begin
  if auth.uid() is null then raise exception 'Sign in to claim the listings' using errcode = '42501'; end if;
  select x.email, x.listings into v_email, v_n from public.listing_claim_contacts(p_agency) x where md5(x.email) = p_ref;
  if v_email is null then raise exception 'This email can’t claim these listings any more. Reload the page.'; end if;

  -- уже вошёл с этим email — доказательство есть
  select lower(email) into v_me from auth.users where id = auth.uid();
  if v_me = v_email then
    r := public.listing_claim_apply(p_agency, v_email, auth.uid());
    insert into public.listing_claims (kind, agency_id, email, requested_by, expires_at, claimed_at, claimed_by, listings, whole)
    values ('code', p_agency, v_email, auth.uid(), now(), now(), auth.uid(), (r->>'listings')::int, (r->>'whole')::boolean);
    return jsonb_build_object('done', r);
  end if;

  if (select count(*) from public.listing_claims where requested_by = auth.uid() and created_at > now() - interval '1 hour') >= 5
     or (select count(*) from public.listing_claims where agency_id = p_agency and email = v_email and kind = 'code'
           and created_at > now() - interval '15 minutes') >= 3 then
    raise exception 'Too many codes. Please try again in 15 minutes.';
  end if;

  v_code := lpad(((('x' || lpad(encode(extensions.gen_random_bytes(4), 'hex'), 16, '0'))::bit(64)::bigint % 1000000))::text, 6, '0');
  insert into public.listing_claims (kind, agency_id, email, lang, requested_by, expires_at)
  values ('code', p_agency, v_email, case when p_lang = 'en' then 'en' else 'es' end, auth.uid(), now() + interval '15 minutes')
  returning * into c;
  update public.listing_claims set code_hash = encode(extensions.digest(v_code || c.id::text, 'sha256'), 'hex') where id = c.id;

  insert into public.notify_outbox (kind, email, payload) values ('listing_claim_code', v_email, jsonb_build_object(
    'lang', c.lang, 'code', v_code, 'agency', (select name from public.agencies where id = p_agency), 'listings', v_n,
    'requester', coalesce((select name from public.profiles where id = auth.uid()), ''), 'requesterEmail', v_me));
  return jsonb_build_object('id', c.id, 'masked', public.listing_claim_mask(v_email));
end $$;
revoke all on function public.listing_claim_start(uuid, text, text) from public, anon;
grant execute on function public.listing_claim_start(uuid, text, text) to authenticated;

create or replace function public.listing_claim_verify(p_id uuid, p_code text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare c public.listing_claims; r jsonb;
begin
  if auth.uid() is null then raise exception 'Sign in to claim the listings' using errcode = '42501'; end if;
  select * into c from public.listing_claims where id = p_id and requested_by = auth.uid() and kind = 'code' for update;
  if not found or c.revoked_at is not null or c.claimed_at is not null then raise exception 'Ask for a new code'; end if;
  if c.expires_at < now() then raise exception 'The code has expired. Ask for a new one.'; end if;
  if c.attempts >= 5 then raise exception 'Too many wrong codes. Ask for a new one.'; end if;
  if c.code_hash is distinct from encode(extensions.digest(btrim(coalesce(p_code, '')) || c.id::text, 'sha256'), 'hex') then
    update public.listing_claims set attempts = attempts + 1 where id = c.id;
    return jsonb_build_object('error', 'Wrong code', 'left', 4 - c.attempts);
  end if;
  r := public.listing_claim_apply(c.agency_id, c.email, auth.uid());
  update public.listing_claims set claimed_at = now(), claimed_by = auth.uid(), revoked_at = null,
    listings = (r->>'listings')::int, whole = (r->>'whole')::boolean where id = c.id;
  return jsonb_build_object('done', r);
end $$;
revoke all on function public.listing_claim_verify(uuid, text) from public, anon;
grant execute on function public.listing_claim_verify(uuid, text) to authenticated;

/* ---------- путь 2: письмо от Hogarli ---------- */

create or replace function public.admin_listing_claim_send(p_agency uuid, p_email text, p_lang text default 'es')
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_email text := lower(btrim(coalesce(p_email, ''))); x record; c public.listing_claims;
begin
  if not public.is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  select * into x from public.listing_claim_contacts(p_agency) t where t.email = v_email;
  if not found then raise exception 'Nothing left to claim for %', v_email; end if;
  if (select count(*) from public.notify_outbox where kind = 'listing_claim_invite' and created_at > now() - interval '1 day') >= 300 then
    raise exception 'Too many invitations today. Please try again tomorrow.';
  end if;
  update public.listing_claims set revoked_at = now()
   where agency_id = p_agency and email = v_email and kind = 'invite' and claimed_at is null and revoked_at is null;
  insert into public.listing_claims (kind, agency_id, email, lang, token, created_by, expires_at)
  values ('invite', p_agency, v_email, case when p_lang = 'en' then 'en' else 'es' end,
          encode(extensions.gen_random_bytes(24), 'hex'), auth.uid(), now() + interval '30 days')
  returning * into c;
  insert into public.notify_outbox (kind, email, payload) values ('listing_claim_invite', v_email, jsonb_build_object(
    'lang', c.lang, 'token', c.token, 'agency', (select name from public.agencies where id = p_agency),
    'name', coalesce(x.name, ''), 'listings', x.listings, 'whole', x.whole, 'expiresAt', c.expires_at));
  return jsonb_build_object('id', c.id, 'token', c.token);
end $$;
revoke all on function public.admin_listing_claim_send(uuid, text, text) from public, anon;
grant execute on function public.admin_listing_claim_send(uuid, text, text) to authenticated;

/** Страница /claim-listings/<token>: что за приглашение. Первый просмотр отмечает «открыто». */
create or replace function public.listing_claim_open(p_token text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare c public.listing_claims; x record;
begin
  if p_token is null or length(p_token) < 32 then return null; end if;
  select * into c from public.listing_claims where token = p_token and kind = 'invite';
  if not found then return null; end if;
  if c.opened_at is null and c.claimed_at is null then
    update public.listing_claims set opened_at = now() where id = c.id returning * into c;
  end if;
  select * into x from public.listing_claim_contacts(c.agency_id) t where t.email = c.email;
  return jsonb_build_object(
    'status', case when c.claimed_at is not null then 'claimed' when c.revoked_at is not null then 'revoked'
                   when c.expires_at < now() then 'expired' when x.email is null then 'gone' else 'open' end,
    'mine', c.claimed_by is not null and c.claimed_by = auth.uid(),
    'lang', c.lang, 'masked', public.listing_claim_mask(c.email), 'name', coalesce(x.name, ''),
    'listings', coalesce(x.listings, c.listings), 'whole', coalesce(x.whole, c.whole),
    'agency', (select jsonb_build_object('id', a.id, 'name', a.name, 'brand', a.brand) from public.agencies a where a.id = c.agency_id));
end $$;
revoke all on function public.listing_claim_open(text) from public;
grant execute on function public.listing_claim_open(text) to anon, authenticated;

create or replace function public.listing_claim_accept(p_token text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare c public.listing_claims; r jsonb;
begin
  if auth.uid() is null then raise exception 'Sign in to claim the listings' using errcode = '42501'; end if;
  select * into c from public.listing_claims where token = p_token and kind = 'invite' and length(coalesce(p_token, '')) >= 32 for update;
  if not found then raise exception 'Link not found'; end if;
  if c.claimed_at is not null then
    if c.claimed_by = auth.uid() then
      return jsonb_build_object('done', jsonb_build_object('agencyId', c.agency_id, 'listings', c.listings, 'whole', c.whole, 'already', true));
    end if;
    raise exception 'This link has already been used';
  end if;
  if c.revoked_at is not null then raise exception 'This link was replaced by a newer one'; end if;
  if c.expires_at < now() then raise exception 'This link has expired. Ask Hogarli for a new one.'; end if;
  r := public.listing_claim_apply(c.agency_id, c.email, auth.uid());
  update public.listing_claims set claimed_at = now(), claimed_by = auth.uid(),
    listings = (r->>'listings')::int, whole = (r->>'whole')::boolean where id = c.id;
  return jsonb_build_object('done', r);
end $$;
revoke all on function public.listing_claim_accept(text) from public, anon;
grant execute on function public.listing_claim_accept(text) to authenticated;

/* ---------- админка: кому писать и что уже забрали ---------- */

create or replace function public.admin_listing_claims()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  return coalesce((
    with open_c as (
      select a.id as agency_id, c.email, c.name, c.listings, c.whole
        from public.agencies a cross join lateral public.listing_claim_contacts(a.id) c
       where a.claimable
    ),
    keys as (
      select agency_id, email from open_c
      union select agency_id, email from public.listing_claims where claimed_at is not null
    ),
    last_c as (
      select distinct on (agency_id, email) * from public.listing_claims order by agency_id, email, created_at desc
    ),
    last_inv as (
      select distinct on (agency_id, email) * from public.listing_claims where kind = 'invite'
       order by agency_id, email, created_at desc
    )
    select jsonb_agg(jsonb_build_object(
      'agencyId', k.agency_id, 'agency', a.name, 'brand', a.brand, 'email', k.email,
      'name', coalesce(o.name, ''), 'listings', coalesce(o.listings, lc.listings, 0), 'whole', coalesce(o.whole, lc.whole, false),
      'status', case when lc.claimed_at is not null and o.email is null then 'claimed'
                     when li.id is null then 'new'
                     when li.revoked_at is not null or li.expires_at < now() then 'expired'
                     when li.opened_at is not null then 'opened' else 'sent' end,
      'sentAt', li.created_at, 'openedAt', li.opened_at, 'claimedAt', lc.claimed_at,
      'claimedBy', lc.claimed_by, 'claimedName', (select name from public.profiles where id = lc.claimed_by),
      'token', case when li.claimed_at is null and li.revoked_at is null and li.expires_at > now() then li.token end
    ) order by coalesce(o.listings, 0) desc, a.name, k.email)
    from keys k
    join public.agencies a on a.id = k.agency_id
    left join open_c o on o.agency_id = k.agency_id and o.email = k.email
    left join last_c lc on lc.agency_id = k.agency_id and lc.email = k.email
    left join last_inv li on li.agency_id = k.agency_id and li.email = k.email
  ), '[]'::jsonb);
end $$;
revoke all on function public.admin_listing_claims() from public, anon;
grant execute on function public.admin_listing_claims() to authenticated;
