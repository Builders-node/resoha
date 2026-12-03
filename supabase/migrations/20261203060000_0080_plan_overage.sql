-- 0080: що буває, коли акаунт вийшов за ліміти тарифу (03.12.2026).
--
-- 1. Мʼякий ліміт. Раніше нове оголошення чи ЖК понад ліміт не зберігалося (помилка plan_limit).
--    Тепер воно зберігається прихованим (active = false) з позначкою plan_wait — «Чекає тарифу».
--    Опубліковане раніше лишається онлайн. Перейшов на більший тариф або зняв щось — публікує знову.
-- 2. Винятки на акаунт (billing_overrides) — лише адмін:
--    unlimited — «без лімітів» для своїх і пілотних забудовників;
--    extra_* — докуплені місця (+1 проєкт тощо), поки оплата карткою не працює, ставляться вручну.
-- 3. billing_overview віддає винятки й кількість того, що чекає тарифу.
--
-- Члена команди «в чернетку» не покладеш — там ліміт лишається жорстким (але враховує винятки).
-- Міграція ідемпотентна; без DELETE і без DROP POLICY.

alter table public.listings     add column if not exists plan_wait boolean not null default false;
alter table public.developments add column if not exists plan_wait boolean not null default false;

/* ---------- винятки з лімітів ---------- */
create table if not exists public.billing_overrides (
  subject_kind       text not null check (subject_kind in ('agency', 'agent')),
  subject_id         uuid not null,
  unlimited          boolean not null default false,
  extra_listings     int not null default 0 check (extra_listings between 0 and 10000),
  extra_developments int not null default 0 check (extra_developments between 0 and 1000),
  extra_seats        int not null default 0 check (extra_seats between 0 and 1000),
  note               text not null default '' check (length(note) <= 300),
  updated_by         uuid references public.profiles(id) on delete set null,
  updated_at         timestamptz not null default now(),
  primary key (subject_kind, subject_id)
);
alter table public.billing_overrides enable row level security;
drop policy if exists billing_overrides_read on public.billing_overrides;
create policy billing_overrides_read on public.billing_overrides for select
  using (public.billing_can_view(subject_kind, subject_id));
revoke insert, update, delete on public.billing_overrides from anon, authenticated;
grant select on public.billing_overrides to authenticated;

/** Виняток акаунта; немає — порожній рядок (усе false / 0). */
create or replace function public.billing_override_of(p_kind text, p_id uuid)
returns public.billing_overrides language sql stable security definer set search_path = public as $$
  select coalesce(
    (select o from public.billing_overrides o where o.subject_kind = p_kind and o.subject_id = p_id),
    row(p_kind, p_id, false, 0, 0, 0, '', null, now())::public.billing_overrides)
$$;

/**
 * Скільки можна: ліміт тарифу плюс докуплене; null — без ліміту
 * (тариф без ліміту або виняток «без лімітів»).
 */
create or replace function public.billing_limit_of(p_kind text, p_id uuid, p_what text)
returns int language plpgsql stable security definer set search_path = public as $$
declare
  v_plan public.billing_plans := public.billing_plan_of(p_kind, p_id);
  v_over public.billing_overrides := public.billing_override_of(p_kind, p_id);
  v_max  int;
begin
  if v_over.unlimited then return null; end if;
  v_max := case p_what when 'listings' then v_plan.max_listings
    when 'developments' then v_plan.max_developments else v_plan.max_seats end;
  if v_max is null then return null; end if;
  return v_max + case p_what when 'listings' then v_over.extra_listings
    when 'developments' then v_over.extra_developments else v_over.extra_seats end;
end $$;

/* ---------- мʼякі ліміти ---------- */

-- Публікація вторинного оголошення понад ліміт: зберігаємо, але прихованим і з позначкою.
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

drop trigger if exists billing_check_listing on public.listings;
create trigger billing_check_listing before insert or update of active, agency_id, agent_id, development_id
  on public.listings for each row execute function public.billing_check_listing();

create or replace function public.billing_check_development()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_subj record;
  v_max  int;
  v_used int;
begin
  if new.active then new.plan_wait := false; end if;
  if not new.active then return new; end if;
  if tg_op = 'UPDATE' and old.active
     and old.agency_id is not distinct from new.agency_id and old.agent_id = new.agent_id then
    return new;
  end if;
  if auth.uid() is null or public.is_admin()
     or not (select enforce from private.billing_config where id = 1) then
    return new;
  end if;
  select * into v_subj from public.billing_subject(new.agency_id, new.agent_id);
  v_max := public.billing_limit_of(v_subj.kind, v_subj.id, 'developments');
  if v_max is null then return new; end if;
  select count(*) into v_used from public.developments d
    where d.active and d.id <> new.id
      and case when v_subj.kind = 'agency' then d.agency_id = v_subj.id else d.agent_id = v_subj.id and d.agency_id is null end;
  if v_used >= v_max then
    new.active := false;
    new.plan_wait := true;
  end if;
  return new;
end $$;

drop trigger if exists billing_check_development on public.developments;
create trigger billing_check_development before insert or update of active, agency_id, agent_id
  on public.developments for each row execute function public.billing_check_development();

create or replace function public.billing_check_seat()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_plan public.billing_plans;
  v_max  int;
  v_used int;
begin
  if auth.uid() is null or public.is_admin()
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

/* ---------- вкладка Plan ---------- */

create or replace function public.billing_overview(p_kind text, p_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_sub  public.billing_subscriptions;
  v_last public.billing_subscriptions;
  v_over public.billing_overrides;
begin
  if p_kind not in ('agency', 'agent') or not public.billing_can_view(p_kind, p_id) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  v_sub := public.billing_live_sub(p_kind, p_id);
  v_over := public.billing_override_of(p_kind, p_id);
  select * into v_last from public.billing_subscriptions
    where subject_kind = p_kind and subject_id = p_id and not manual order by created_at desc limit 1;
  return jsonb_build_object(
    'plan', to_jsonb(public.billing_plan_of(p_kind, p_id)) - 'stripe_product',
    'subscription', case when v_sub.id is null then null else to_jsonb(v_sub) end,
    'usage', public.billing_usage(p_kind, p_id),
    'credits', public.billing_credits_left(v_sub),
    'enforce', (select enforce from private.billing_config where id = 1),
    'canManage', public.billing_can_manage(p_kind, p_id),
    'hadTrial', exists (select 1 from public.billing_subscriptions
      where subject_kind = p_kind and subject_id = p_id and not manual and status <> 'incomplete_expired'),
    'customer', coalesce(v_last.stripe_customer, ''),
    -- виняток від адміна: «без лімітів» або докуплені місця
    'override', jsonb_build_object('unlimited', v_over.unlimited, 'listings', v_over.extra_listings,
      'developments', v_over.extra_developments, 'seats', v_over.extra_seats),
    -- що збережено понад ліміт і чекає тарифу
    'waiting', jsonb_build_object(
      'listings', (select count(*) from public.listings l where l.plan_wait and not l.active and l.development_id is null
        and case when p_kind = 'agency' then l.agency_id = p_id else l.agent_id = p_id and l.agency_id is null end),
      'developments', (select count(*) from public.developments d where d.plan_wait and not d.active
        and case when p_kind = 'agency' then d.agency_id = p_id else d.agent_id = p_id and d.agency_id is null end))
  );
end $$;

/* ---------- адмін ---------- */

create or replace function public.billing_set_override(p_kind text, p_id uuid, p_unlimited boolean,
  p_listings int default 0, p_developments int default 0, p_seats int default 0, p_note text default '')
returns public.billing_overrides language plpgsql security definer set search_path = public as $$
declare v_row public.billing_overrides;
begin
  if not public.is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  if p_kind not in ('agency', 'agent')
     or p_kind = 'agency' and not exists (select 1 from public.agencies where id = p_id)
     or p_kind = 'agent' and not exists (select 1 from public.profiles where id = p_id) then
    raise exception 'Account not found' using errcode = 'P0002';
  end if;
  insert into public.billing_overrides as o (subject_kind, subject_id, unlimited, extra_listings, extra_developments,
    extra_seats, note, updated_by, updated_at)
  values (p_kind, p_id, coalesce(p_unlimited, false), greatest(0, coalesce(p_listings, 0)),
    greatest(0, coalesce(p_developments, 0)), greatest(0, coalesce(p_seats, 0)), left(coalesce(p_note, ''), 300), auth.uid(), now())
  on conflict (subject_kind, subject_id) do update set
    unlimited = excluded.unlimited, extra_listings = excluded.extra_listings,
    extra_developments = excluded.extra_developments, extra_seats = excluded.extra_seats,
    note = excluded.note, updated_by = excluded.updated_by, updated_at = now()
  returning * into v_row;
  return v_row;
end $$;

/** Виняток знімається «порожнім» рядком — без DELETE. */
create or replace function public.billing_clear_override(p_kind text, p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  update public.billing_overrides set unlimited = false, extra_listings = 0, extra_developments = 0, extra_seats = 0,
    note = '', updated_by = auth.uid(), updated_at = now()
  where subject_kind = p_kind and subject_id = p_id;
end $$;

revoke all on function public.billing_override_of(text, uuid) from public;
revoke all on function public.billing_limit_of(text, uuid, text) from public;
revoke all on function public.billing_set_override(text, uuid, boolean, int, int, int, text) from public;
revoke all on function public.billing_clear_override(text, uuid) from public;
grant execute on function public.billing_set_override(text, uuid, boolean, int, int, int, text) to authenticated;
grant execute on function public.billing_clear_override(text, uuid) to authenticated;

-- Свій акаунт Edward (агенція Beta, 30 проєктів) — без лімітів.
insert into public.billing_overrides (subject_kind, subject_id, unlimited, note)
select 'agency', id, true, 'Hogarli team account' from public.agencies where id = 'daf7ef55-df8e-4958-b9eb-96eef7a97eb5'
on conflict (subject_kind, subject_id) do update set unlimited = true;
