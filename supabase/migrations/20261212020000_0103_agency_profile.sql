-- Повний профіль агенції й керування нею з адмінки.
--  1. Нові поля агенції: логотип, обкладинка, сайт, WhatsApp, адреса головного офісу й список офісів
--     (offices — масив {name, city, address, phone, email, website}). Видно всім, як і решту профілю.
--  2. Адмінські RPC для команди будь-якої агенції: додати людину, змінити роль (зокрема власника), прибрати.
--     Звичайні set_member_role / remove_member працюють лише в «своїй» активній команді, тому адміну потрібні окремі.

/* ---------- 1. Поля профілю ---------- */
alter table public.agencies
  add column if not exists logo     text  not null default '',
  add column if not exists cover    text  not null default '',
  add column if not exists website  text  not null default '',
  add column if not exists whatsapp text  not null default '',
  add column if not exists address  text  not null default '',
  add column if not exists offices  jsonb not null default '[]'::jsonb;

alter table public.agencies drop constraint if exists agencies_profile_len;
alter table public.agencies add constraint agencies_profile_len check (
  char_length(logo) <= 1000 and char_length(cover) <= 1000 and char_length(website) <= 300
  and char_length(whatsapp) <= 40 and char_length(address) <= 300
);
alter table public.agencies drop constraint if exists agencies_offices_shape;
alter table public.agencies add constraint agencies_offices_shape check (
  jsonb_typeof(offices) = 'array' and jsonb_array_length(offices) <= 60 and pg_column_size(offices) <= 64000
);

-- на agencies поколоночні гранти (invite_code схований) — нові колонки відкриваємо явно
grant select (logo, cover, website, whatsapp, address, offices) on public.agencies to anon, authenticated;

/* ---------- 2. Команда будь-якої агенції — для адміна ---------- */

/** Після будь-якої зміни власників agencies.owner_id показує на першого власника за датою вступу. */
create or replace function private.agency_owner_refresh(p_agency uuid)
returns void language sql security definer set search_path = public as $$
  update public.agencies a
     set owner_id = (select m.profile_id from public.agency_members m
                      where m.agency_id = p_agency and m.is_owner order by m.joined_at limit 1)
   where a.id = p_agency
     and exists (select 1 from public.agency_members m where m.agency_id = p_agency and m.is_owner);
$$;
revoke all on function private.agency_owner_refresh(uuid) from public, anon, authenticated;

/** Додати людину в команду або змінити її роль. Людина має бути ріелтором; власник у команді лишається завжди. */
create or replace function public.admin_agency_member(p_agency uuid, p_member uuid, p_role text)
returns text language plpgsql security definer set search_path = public as $$
declare m public.agency_members; p public.profiles;
begin
  if not public.is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  if p_role not in ('owner', 'manager', 'editor', 'leads', 'agent') then raise exception 'Unknown role'; end if;
  if not exists (select 1 from public.agencies where id = p_agency) then raise exception 'Agency not found'; end if;
  select * into p from public.profiles where id = p_member;
  if not found then raise exception 'Account not found'; end if;

  select * into m from public.agency_members where agency_id = p_agency and profile_id = p_member;
  if not found then
    if p.role <> 'agent' then raise exception 'Only realtor accounts can join an agency — make this person a realtor first'; end if;
    insert into public.agency_members (agency_id, profile_id, is_owner, role)
    values (p_agency, p_member, p_role = 'owner', p_role);
  else
    if m.is_owner and p_role <> 'owner' and not exists (
      select 1 from public.agency_members where agency_id = p_agency and is_owner and profile_id <> p_member
    ) then
      raise exception 'The agency needs at least one owner — make someone else the owner first';
    end if;
    update public.agency_members set role = p_role, is_owner = (p_role = 'owner')
     where agency_id = p_agency and profile_id = p_member;
  end if;
  -- дзеркало ролі в профілі перерахує тригер profiles_agency_role
  update public.profiles set agency_role = null where id = p_member;
  perform private.agency_owner_refresh(p_agency);
  return p_role;
end $$;
revoke all on function public.admin_agency_member(uuid, uuid, text) from public, anon;
grant execute on function public.admin_agency_member(uuid, uuid, text) to authenticated;

/** Прибрати людину з команди: акаунт лишається, її оголошення в цій агенції стають незалежними. */
create or replace function public.admin_agency_remove_member(p_agency uuid, p_member uuid)
returns boolean language plpgsql security definer set search_path = public as $$
declare m public.agency_members;
begin
  if not public.is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  select * into m from public.agency_members where agency_id = p_agency and profile_id = p_member;
  if not found then raise exception 'Not a member of this agency'; end if;
  if m.is_owner and not exists (
    select 1 from public.agency_members where agency_id = p_agency and is_owner and profile_id <> p_member
  ) then
    raise exception 'This is the only owner — make someone else the owner first';
  end if;
  update public.listings set agency_id = null where agent_id = p_member and agency_id = p_agency;
  delete from public.agency_members where agency_id = p_agency and profile_id = p_member;
  perform private.agency_owner_refresh(p_agency);
  return true;
end $$;
revoke all on function public.admin_agency_remove_member(uuid, uuid) from public, anon;
grant execute on function public.admin_agency_remove_member(uuid, uuid) to authenticated;
