-- «Publish under» (кабінет, 12.12.2026): нове оголошення можна видати під будь-якою агенцією,
-- де людина складається (agency_members), а не лише під «активною» з profiles.agency_id.
-- Раніше тригер завжди перезаписував agency_id активною командою — тому вибір у формі ігнорувався б.
-- Чужу агенцію не приймаємо: тоді, як і раніше, береться активна. Порожнє значення — теж активна
-- (імпорт, фіди й RPC не передають агенцію і працюють як раніше). Решта логіки 0024 без змін.

create or replace function public.listings_guard()
returns trigger language plpgsql set search_path = public as $$
declare owner record;
begin
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;

  if public.is_admin() then
    -- адмін може записати оголошення на ріелтора; агенція завжди йде слідом за ним
    if tg_op = 'INSERT' or new.agent_id is distinct from old.agent_id then
      select role, agency_id into owner from public.profiles where id = new.agent_id;
      if not found or owner.role <> 'agent' then
        raise exception 'A listing has to belong to a realtor';
      end if;
      new.agency_id := owner.agency_id;
    end if;
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.featured := false;
    new.views := 0;
    new.created_at := now();
    if new.agency_id is null or not exists (
      select 1 from public.agency_members m
      where m.agency_id = new.agency_id and m.profile_id = (select auth.uid())
    ) then
      new.agency_id := (select agency_id from public.profiles where id = (select auth.uid()));
    end if;
    return new;
  end if;

  if new.id is distinct from old.id
     or new.featured is distinct from old.featured
     or new.views is distinct from old.views
     or new.agent_id is distinct from old.agent_id
     or new.agency_id is distinct from old.agency_id
     or new.created_at is distinct from old.created_at then
    raise exception 'Only an admin can change this' using errcode = '42501';
  end if;

  return new;
end $$;
