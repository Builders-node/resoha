-- 0087: сторінка забудовника й ЖК як у LUN.
--
-- 1. Забудовник: обкладинка (для VIP-шапки), коротке гасло, соцмережі.
-- 2. Рівень сторінки: «auto» — VIP, коли власник компанії на тарифі Proyecto Pro чи Hogarli Ventas;
--    адмін може примусово поставити «vip» чи «basic». Власник цей рядок не міняє.
-- 3. ЖК: «Important information» — коротка примітка під статусом продажів.
-- 4. «Чи правильна інформація про ціни?» — голоси покупців 👍/👎 під таблицею цін.

alter table public.developers
  add column if not exists cover     text  not null default '',
  add column if not exists tagline   text  not null default '' check (length(tagline) <= 80),
  add column if not exists socials   jsonb not null default '{}'::jsonb,
  add column if not exists page_tier text  not null default 'auto' check (page_tier in ('auto', 'basic', 'vip'));
comment on column public.developers.socials is 'Official profiles: {facebook, instagram, tiktok, youtube, linkedin} — full URLs';

-- власника, «перевірено», дату і рівень сторінки міняє лише адмін
create or replace function public.developers_guard()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user not in ('authenticated', 'anon') or public.is_admin() then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.owner_id := auth.uid();
    new.verified := false;
    new.created_at := now();
    new.page_tier := 'auto';
    return new;
  end if;
  if new.owner_id is distinct from old.owner_id or new.verified is distinct from old.verified
     or new.created_at is distinct from old.created_at or new.page_tier is distinct from old.page_tier then
    raise exception 'Only an admin can change this' using errcode = '42501';
  end if;
  return new;
end $$;

-- VIP-сторінка: примусово від адміна або живий тариф Proyecto Pro / Hogarli Ventas у власника.
-- security definer — підписки закриті RLS, а сторінку бачать гості.
create or replace function public.developer_vip(p_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select case d.page_tier
    when 'vip' then true
    when 'basic' then false
    else d.owner_id is not null and exists (
      select 1 from public.billing_subscriptions s
      where s.subject_kind = 'agent' and s.subject_id = d.owner_id
        and s.plan_id in ('developer_plus', 'developer_ventas')
        and s.status in ('active', 'trialing')
        and (s.current_period_end is null or s.current_period_end > now()))
  end
  from public.developers d where d.id = p_id
$$;
grant execute on function public.developer_vip(uuid) to anon, authenticated;

-- «Important information» у картці статусу ЖК
alter table public.developments
  add column if not exists notice text not null default '' check (length(notice) <= 400);

-- голоси «інформація правильна / ні» під таблицею цін ЖК
create table if not exists public.development_feedback (
  id             uuid primary key default gen_random_uuid(),
  development_id uuid not null references public.developments(id) on delete cascade,
  ok             boolean not null,
  visitor        text not null default '' check (length(visitor) <= 64),
  created_at     timestamptz not null default now()
);
create index if not exists development_feedback_dev_idx on public.development_feedback (development_id, created_at desc);
alter table public.development_feedback enable row level security;

-- читає власник ЖК (агент, агенція, забудовник) і адмін; пише лише функція нижче
drop policy if exists development_feedback_read on public.development_feedback;
create policy development_feedback_read on public.development_feedback for select to authenticated using (
  public.is_admin() or exists (
    select 1 from public.developments d
    left join public.developers c on c.id = d.developer_id
    where d.id = development_id and (d.agent_id = (select auth.uid()) or c.owner_id = (select auth.uid()))));
grant select on public.development_feedback to authenticated;

-- один голос від відвідувача на ЖК за добу; новий голос замінює старий
create or replace function public.development_vote(p_development uuid, p_ok boolean, p_visitor text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.developments where id = p_development and active) then return; end if;
  delete from public.development_feedback
    where development_id = p_development and visitor = left(coalesce(p_visitor, ''), 64)
      and p_visitor <> '' and created_at > now() - interval '1 day';
  insert into public.development_feedback (development_id, ok, visitor)
    values (p_development, p_ok, left(coalesce(p_visitor, ''), 64));
end $$;
grant execute on function public.development_vote(uuid, boolean, text) to anon, authenticated;
