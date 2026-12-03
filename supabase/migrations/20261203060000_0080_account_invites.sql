-- 0080: акаунти «під ключ» від адміна. Адмін сам заводить ріелтора, агенцію чи забудовника (або бере
-- вже наявну компанію), заповнює профіль і тариф, а людині йде лист із одноразовим посиланням
-- /claim/<token>. За посиланням вона задає пароль чи входить через Google — і все переходить до неї.
--
-- Без service-role ключа: акаунт створює сама людина (на ту пошту, куди пішов лист), тож паролі ніхто
-- не бачить і не пересилає. Поки запрошення не прийняте, компанія тримається за адміном:
-- агенція — адмін у ній власником (можна перемкнутись у неї в кабінеті й наповнити оголошеннями),
-- забудовник — owner_id адміна (ЖК додаються як завжди). При активації все це переходить клієнту.
--
-- Статуси: sent (лист пішов) → opened (посилання відкрили) → accepted; або revoked / expired.
-- Повторна відправка й зміна пошти міняють токен: старе посилання більше не працює.

create table if not exists public.account_invites (
  id           uuid primary key default gen_random_uuid(),
  token        text not null default replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''),
  kind         text not null check (kind in ('agent', 'agency', 'developer')),
  email        text not null check (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and length(email) <= 200),
  lang         text not null default 'es' check (lang in ('en', 'es')),
  -- що підставити в профіль людини: name, phone, whatsapp, avatar, about, languages[], experience
  profile      jsonb not null default '{}'::jsonb check (jsonb_typeof(profile) = 'object'),
  agency_id    uuid references public.agencies(id) on delete cascade,
  developer_id uuid references public.developers(id) on delete cascade,
  -- адмін увійшов в агенцію лише заради наповнення — при активації виходить
  admin_member boolean not null default false,
  plan_id      text references public.billing_plans(id),
  plan_until   timestamptz,
  note         text not null default '' check (length(note) <= 500),
  created_by   uuid references public.profiles(id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  sent_at      timestamptz,
  send_count   int not null default 0,
  opened_at    timestamptz,
  expires_at   timestamptz not null default now() + interval '14 days',
  accepted_at  timestamptz,
  accepted_by  uuid references public.profiles(id) on delete set null,
  revoked_at   timestamptz,
  constraint account_invites_company check (
    (kind = 'agent' and agency_id is null and developer_id is null)
    or (kind = 'agency' and agency_id is not null and developer_id is null)
    or (kind = 'developer' and developer_id is not null and agency_id is null)),
  constraint account_invites_plan check ((plan_id is null) = (plan_until is null))
);
create unique index if not exists account_invites_token on public.account_invites (token);
create index if not exists account_invites_created_idx on public.account_invites (created_at desc);

-- Читає лише адмін (у таблиці токени); пишуть тільки функції нижче.
alter table public.account_invites enable row level security;
drop policy if exists account_invites_admin_read on public.account_invites;
create policy account_invites_admin_read on public.account_invites for select using (public.is_admin());
revoke all on public.account_invites from anon, authenticated;
grant select on public.account_invites to authenticated;

/** Статус запрошення одним словом — для адмінки й сторінки активації. */
create or replace function public.account_invite_status(i public.account_invites)
returns text language sql stable set search_path = public as $$
  select case when i.accepted_at is not null then 'accepted'
              when i.revoked_at is not null then 'revoked'
              when i.expires_at < now() then 'expired'
              when i.opened_at is not null then 'opened'
              when i.sent_at is not null then 'sent'
              else 'draft' end
$$;
grant execute on function public.account_invite_status(public.account_invites) to authenticated;

/** Лист із посиланням у чергу notify_outbox; токен свіжий, строк — ще 14 днів. */
create or replace function public.account_invite_mail(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare i public.account_invites; v_company text; v_name text;
begin
  update public.account_invites
     set token = replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''),
         expires_at = now() + interval '14 days', sent_at = now(), send_count = send_count + 1,
         opened_at = null, updated_at = now()
   where id = p_id returning * into i;
  v_company := coalesce((select name from public.agencies where id = i.agency_id),
                        (select name from public.developers where id = i.developer_id), '');
  v_name := coalesce(nullif(btrim(i.profile->>'name'), ''), '');
  insert into public.notify_outbox (kind, email, payload) values ('account_invite', i.email, jsonb_build_object(
    'kind', i.kind, 'lang', i.lang, 'name', v_name, 'company', v_company,
    'inviter', coalesce((select name from public.profiles where id = auth.uid()), ''),
    'token', i.token, 'expiresAt', i.expires_at));
end $$;
revoke all on function public.account_invite_mail(uuid) from public, anon, authenticated;

/** Чистимо профіль, що прийшов з адмінки: лише відомі поля, обрізані до розумної довжини. */
create or replace function public.account_invite_clean_profile(p jsonb)
returns jsonb language sql immutable set search_path = public as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'name', nullif(left(btrim(coalesce(p->>'name', '')), 120), ''),
    'phone', nullif(left(btrim(coalesce(p->>'phone', '')), 40), ''),
    'whatsapp', nullif(left(btrim(coalesce(p->>'whatsapp', '')), 40), ''),
    'avatar', nullif(left(btrim(coalesce(p->>'avatar', '')), 500), ''),
    'about', nullif(left(btrim(coalesce(p->>'about', '')), 2000), ''),
    'experience', case when coalesce(p->>'experience', '') ~ '^\d{1,2}$' then (p->>'experience')::int end,
    'languages', case when jsonb_typeof(p->'languages') = 'array' and jsonb_array_length(p->'languages') > 0
                      then p->'languages' end))
$$;

/**
 * Створити запрошення (і за потреби саму компанію). p:
 *   kind, email, lang, profile{…}, plan_id, plan_until, note, send (true — одразу лист);
 *   агенція: agency_id (наявна) або company{name, phone, email, about, brand};
 *   забудовник: developer_id (наявний) або company{name, slug, logo, phone, email, website, about}.
 */
create or replace function public.admin_create_account_invite(p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_kind text := coalesce(p->>'kind', '');
  v_email text := lower(btrim(coalesce(p->>'email', '')));
  v_lang text := case when p->>'lang' = 'en' then 'en' else 'es' end;
  v_company jsonb := coalesce(p->'company', '{}'::jsonb);
  v_agency uuid := nullif(p->>'agency_id', '')::uuid;
  v_dev uuid := nullif(p->>'developer_id', '')::uuid;
  v_plan text := nullif(p->>'plan_id', '');
  v_until timestamptz := nullif(p->>'plan_until', '')::timestamptz;
  v_member boolean := false;
  v_slug text; v_base text; n int := 1;
  a public.agencies; i public.account_invites;
begin
  if not public.is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  if v_kind not in ('agent', 'agency', 'developer') then raise exception 'Pick the account type'; end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(v_email) > 200 then raise exception 'Enter a valid email'; end if;
  if v_plan is not null and (v_until is null or v_until <= now()) then raise exception 'Pick the plan end date in the future'; end if;
  if v_plan is null then v_until := null; end if;
  if v_plan is not null and not exists (select 1 from public.billing_plans where id = v_plan and id <> 'free') then
    raise exception 'Unknown plan';
  end if;
  if exists (select 1 from public.account_invites where lower(email) = v_email and accepted_at is null
              and revoked_at is null and expires_at > now() and kind = v_kind and v_kind = 'agent') then
    raise exception 'This email already has an open invitation. Resend it from the list.';
  end if;

  if v_kind = 'agency' then
    if v_agency is not null then
      if not exists (select 1 from public.agencies where id = v_agency) then raise exception 'Agency not found'; end if;
    else
      if coalesce(btrim(v_company->>'name'), '') = '' then raise exception 'Company name is required'; end if;
      insert into public.agencies (name, brand, phone, email, about, owner_id, invite_code)
      values (left(btrim(v_company->>'name'), 120),
              case when coalesce(v_company->>'brand', '') ~ '^#[0-9a-fA-F]{6}$' then v_company->>'brand' else '#16305c' end,
              left(btrim(coalesce(v_company->>'phone', '')), 40), left(btrim(coalesce(v_company->>'email', '')), 120),
              left(btrim(coalesce(v_company->>'about', '')), 2000), auth.uid(), public.gen_invite_code())
      returning * into a;
      v_agency := a.id;
      -- адмін у новій команді власником: так він може наповнити її з кабінету до активації
      insert into public.agency_members (agency_id, profile_id, is_owner) values (a.id, auth.uid(), true)
      on conflict do nothing;
      v_member := true;
    end if;
  elsif v_kind = 'developer' then
    if v_dev is not null then
      if not exists (select 1 from public.developers where id = v_dev) then raise exception 'Developer not found'; end if;
    else
      if coalesce(btrim(v_company->>'name'), '') = '' then raise exception 'Company name is required'; end if;
      v_base := coalesce(nullif(v_company->>'slug', ''), 'developer');
      if v_base !~ '^[a-z0-9]+(-[a-z0-9]+)*$' then v_base := 'developer'; end if;
      v_slug := v_base;
      while exists (select 1 from public.developers where slug = v_slug) loop
        n := n + 1; v_slug := v_base || '-' || n;
      end loop;
      insert into public.developers (slug, name, logo, phone, email, website, about, owner_id)
      values (v_slug, left(btrim(v_company->>'name'), 120), left(btrim(coalesce(v_company->>'logo', '')), 500),
              left(btrim(coalesce(v_company->>'phone', '')), 40), left(btrim(coalesce(v_company->>'email', '')), 120),
              left(btrim(coalesce(v_company->>'website', '')), 300), left(btrim(coalesce(v_company->>'about', '')), 4000),
              auth.uid())
      returning id into v_dev;
    end if;
  end if;

  -- одна живе запрошення на компанію: попереднє невикористане гасне
  update public.account_invites set revoked_at = now(), updated_at = now()
   where accepted_at is null and revoked_at is null
     and ((v_agency is not null and agency_id = v_agency) or (v_dev is not null and developer_id = v_dev));

  insert into public.account_invites (kind, email, lang, profile, agency_id, developer_id, admin_member,
    plan_id, plan_until, note, created_by)
  values (v_kind, v_email, v_lang, public.account_invite_clean_profile(coalesce(p->'profile', '{}'::jsonb)),
    case when v_kind = 'agency' then v_agency end, case when v_kind = 'developer' then v_dev end, v_member,
    v_plan, v_until, left(btrim(coalesce(p->>'note', '')), 500), auth.uid())
  returning * into i;

  if coalesce((p->>'send')::boolean, true) then perform public.account_invite_mail(i.id); end if;
  select * into i from public.account_invites where id = i.id;
  return jsonb_build_object('id', i.id, 'token', i.token, 'status', public.account_invite_status(i));
end $$;
revoke all on function public.admin_create_account_invite(jsonb) from public, anon;
grant execute on function public.admin_create_account_invite(jsonb) to authenticated;

/**
 * Правка до активації: пошта, мова, профіль, тариф, нотатка. Нова пошта — новий токен і лист,
 * бо старе посилання пішло не тій людині.
 */
create or replace function public.admin_update_account_invite(p_id uuid, p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare i public.account_invites; v_email text; v_plan text; v_until timestamptz; v_moved boolean;
begin
  if not public.is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  select * into i from public.account_invites where id = p_id for update;
  if not found then raise exception 'Invitation not found'; end if;
  if i.accepted_at is not null then raise exception 'Already activated: edit the profile itself in People'; end if;

  v_email := lower(btrim(coalesce(p->>'email', i.email)));
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(v_email) > 200 then raise exception 'Enter a valid email'; end if;
  v_plan := case when p ? 'plan_id' then nullif(p->>'plan_id', '') else i.plan_id end;
  v_until := case when p ? 'plan_until' then nullif(p->>'plan_until', '')::timestamptz else i.plan_until end;
  if v_plan is null then v_until := null;
  elsif v_until is null or v_until <= now() then raise exception 'Pick the plan end date in the future';
  elsif not exists (select 1 from public.billing_plans where id = v_plan and id <> 'free') then raise exception 'Unknown plan';
  end if;
  v_moved := v_email <> lower(i.email);

  update public.account_invites set
    email = v_email,
    lang = case when p->>'lang' in ('en', 'es') then p->>'lang' else lang end,
    profile = case when p ? 'profile' then public.account_invite_clean_profile(p->'profile') else profile end,
    plan_id = v_plan, plan_until = v_until,
    note = case when p ? 'note' then left(btrim(coalesce(p->>'note', '')), 500) else note end,
    revoked_at = case when v_moved then null else revoked_at end,
    updated_at = now()
  where id = p_id returning * into i;

  if v_moved and i.revoked_at is null then perform public.account_invite_mail(i.id); end if;
  select * into i from public.account_invites where id = p_id;
  return jsonb_build_object('id', i.id, 'status', public.account_invite_status(i), 'resent', v_moved);
end $$;
revoke all on function public.admin_update_account_invite(uuid, jsonb) from public, anon;
grant execute on function public.admin_update_account_invite(uuid, jsonb) to authenticated;

/** Надіслати ще раз (або вперше, або знову після відкликання): новий токен, старе посилання гасне. */
create or replace function public.admin_send_account_invite(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare i public.account_invites;
begin
  if not public.is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  select * into i from public.account_invites where id = p_id for update;
  if not found then raise exception 'Invitation not found'; end if;
  if i.accepted_at is not null then raise exception 'Already activated'; end if;
  if (select count(*) from public.notify_outbox where kind = 'account_invite' and created_at > now() - interval '1 day') >= 300 then
    raise exception 'Too many invitations today. Please try again tomorrow.';
  end if;
  -- для компанії живе лише одне запрошення
  update public.account_invites set revoked_at = now(), updated_at = now()
   where id <> i.id and accepted_at is null and revoked_at is null
     and ((i.agency_id is not null and agency_id = i.agency_id) or (i.developer_id is not null and developer_id = i.developer_id));
  update public.account_invites set revoked_at = null where id = i.id;
  perform public.account_invite_mail(i.id);
  select * into i from public.account_invites where id = p_id;
  return jsonb_build_object('id', i.id, 'token', i.token, 'status', public.account_invite_status(i));
end $$;
revoke all on function public.admin_send_account_invite(uuid) from public, anon;
grant execute on function public.admin_send_account_invite(uuid) to authenticated;

/** Відкликати: посилання перестає працювати, компанія лишається як є (за адміном). */
create or replace function public.admin_revoke_account_invite(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  update public.account_invites set revoked_at = now(), updated_at = now()
   where id = p_id and accepted_at is null and revoked_at is null;
end $$;
revoke all on function public.admin_revoke_account_invite(uuid) from public, anon;
grant execute on function public.admin_revoke_account_invite(uuid) to authenticated;

/**
 * Сторінка /claim/<token>: що за запрошення. Перший перегляд позначає «відкрито».
 * Видно й без входу — токен сам по собі і є доступ.
 */
create or replace function public.account_invite_open(p_token text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare i public.account_invites; v_prev uuid;
begin
  if p_token is null or length(p_token) < 32 then return null; end if;
  select * into i from public.account_invites where token = p_token;
  if not found then return null; end if;
  if i.opened_at is null and i.accepted_at is null and i.revoked_at is null and i.expires_at > now() then
    update public.account_invites set opened_at = now() where id = i.id returning * into i;
  end if;
  v_prev := coalesce((select owner_id from public.developers where id = i.developer_id), i.created_by);
  return jsonb_build_object(
    'kind', i.kind, 'email', i.email, 'lang', i.lang, 'name', coalesce(i.profile->>'name', ''),
    'status', public.account_invite_status(i),
    'mine', i.accepted_by is not null and i.accepted_by = auth.uid(),
    'agency', (select jsonb_build_object('id', a.id, 'name', a.name, 'brand', a.brand) from public.agencies a where a.id = i.agency_id),
    'developer', (select jsonb_build_object('id', d.id, 'slug', d.slug, 'name', d.name, 'logo', d.logo)
                    from public.developers d where d.id = i.developer_id),
    'listings', case
      when i.kind = 'agency' then (select count(*) from public.listings l
                                    where l.agency_id = i.agency_id and l.agent_id = i.created_by and l.development_id is null)
      else 0 end,
    'projects', case
      when i.kind = 'agency' then (select count(*) from public.developments d where d.agency_id = i.agency_id and d.agent_id = i.created_by)
      when i.kind = 'developer' then (select count(*) from public.developments d where d.developer_id = i.developer_id and d.agent_id = v_prev)
      else 0 end);
end $$;
revoke all on function public.account_invite_open(text) from public;
grant execute on function public.account_invite_open(text) to anon, authenticated;

/**
 * Активація. Приймає лише акаунт із тією ж поштою, куди пішов лист. Далі: роль ріелтора, профіль
 * (заповнюємо порожнє), тариф, компанія з її оголошеннями та ЖК — до цього акаунта.
 */
create or replace function public.accept_account_invite(p_token text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  i public.account_invites; me public.profiles; v_email text; pr jsonb;
  v_prev uuid; v_agency uuid; v_listings int := 0; v_projects int := 0; v_dev public.developers;
begin
  if auth.uid() is null then raise exception 'Sign in to activate the account'; end if;
  select * into i from public.account_invites where token = p_token and length(coalesce(p_token, '')) >= 32 for update;
  if not found or i.revoked_at is not null then raise exception 'Link not found'; end if;
  if i.accepted_at is not null then
    if i.accepted_by = auth.uid() then
      return jsonb_build_object('kind', i.kind, 'already', true,
        'slug', (select slug from public.developers where id = i.developer_id));
    end if;
    raise exception 'This link has already been used';
  end if;
  if i.expires_at < now() then raise exception 'This link has expired. Ask Hogarli for a new one.'; end if;

  select lower(email) into v_email from auth.users where id = auth.uid();
  if v_email is distinct from lower(i.email) then
    raise exception 'This invitation is for %. Sign in with that email.', i.email using errcode = '42501';
  end if;

  -- профіль: роль ріелтора; заповнюємо лише порожнє, свого людина не втрачає
  pr := i.profile;
  update public.profiles p set
    role = case when p.role = 'user' then 'agent' else p.role end,
    name = case when pr ? 'name' and (coalesce(btrim(p.name), '') = '' or p.name = split_part(v_email, '@', 1)) then pr->>'name' else p.name end,
    phone = case when pr ? 'phone' and coalesce(p.phone, '') = '' then pr->>'phone' else p.phone end,
    whatsapp = case when pr ? 'whatsapp' and coalesce(p.whatsapp, '') = '' then pr->>'whatsapp' else p.whatsapp end,
    avatar = case when pr ? 'avatar' and (coalesce(p.avatar, '') = '' or p.avatar like 'https://picsum.photos/%') then pr->>'avatar' else p.avatar end,
    about = case when pr ? 'about' and coalesce(p.about, '') = '' then pr->>'about' else p.about end,
    experience = case when pr ? 'experience' and coalesce(p.experience, 0) = 0 then (pr->>'experience')::int else p.experience end,
    languages = case when pr ? 'languages' and coalesce(array_length(p.languages, 1), 0) = 0
                     then array(select jsonb_array_elements_text(pr->'languages')) else p.languages end
  where p.id = auth.uid()
  returning * into me;
  if not found then raise exception 'Profile not found'; end if;

  -- тариф — до переносу оголошень, щоб ліміти безкоштовного не зупинили перенос
  if i.plan_id is not null and i.plan_until > now() then
    insert into public.billing_subscriptions (subject_kind, subject_id, plan_id, billing_interval, status, manual,
      current_period_start, current_period_end, note, created_by)
    values (case when i.kind = 'agency' then 'agency' else 'agent' end,
            case when i.kind = 'agency' then i.agency_id else auth.uid() end,
            i.plan_id, 'manual', 'active', true, now(), i.plan_until, 'Set up by Hogarli with the account', i.created_by);
  end if;

  if i.kind = 'agency' then
    v_prev := i.created_by;
    insert into public.agency_members (agency_id, profile_id, is_owner) values (i.agency_id, auth.uid(), true)
    on conflict (agency_id, profile_id) do update set is_owner = true;
    update public.agencies set owner_id = auth.uid() where id = i.agency_id;
    update public.profiles set agency_id = i.agency_id, is_owner = true where id = auth.uid();
    if v_prev is not null and v_prev <> auth.uid() then
      update public.listings set agent_id = auth.uid() where agency_id = i.agency_id and agent_id = v_prev;
      get diagnostics v_listings = row_count;
      update public.developments set agent_id = auth.uid() where agency_id = i.agency_id and agent_id = v_prev;
      get diagnostics v_projects = row_count;
      if i.admin_member then
        delete from public.agency_members where agency_id = i.agency_id and profile_id = v_prev;
      end if;
    end if;
  elsif i.kind = 'developer' then
    select * into v_dev from public.developers where id = i.developer_id for update;
    v_prev := v_dev.owner_id;
    update public.developers set owner_id = auth.uid() where id = v_dev.id;
    if v_prev is not null and v_prev <> auth.uid() then
      v_agency := me.agency_id;
      update public.listings l set agent_id = auth.uid(), agency_id = v_agency
        from public.developments d
       where l.development_id = d.id and d.developer_id = v_dev.id and d.agent_id = v_prev and l.agent_id = v_prev;
      get diagnostics v_listings = row_count;
      update public.developments set agent_id = auth.uid(), agency_id = v_agency
       where developer_id = v_dev.id and agent_id = v_prev;
      get diagnostics v_projects = row_count;
    end if;
    -- старі посилання на передачу цього профілю більше не потрібні
    update public.developer_handovers set revoked_at = now()
     where developer_id = v_dev.id and accepted_at is null and revoked_at is null;
  end if;

  update public.account_invites set accepted_at = now(), accepted_by = auth.uid(), updated_at = now() where id = i.id;
  return jsonb_build_object('kind', i.kind, 'listings', v_listings, 'projects', v_projects,
    'slug', v_dev.slug, 'lang', i.lang);
end $$;
revoke all on function public.accept_account_invite(text) from public, anon;
grant execute on function public.accept_account_invite(text) to authenticated;
