-- 0085: рейтинги агентів, агенцій і забудовників за місяць і рік — і архів, що копиться.
--
-- 1. ranking_snapshots — заморожені підсумки: 1-го числа cron (/api/cron/rankings) рахує рейтинг
--    за минулий місяць і зберігає кожен рядок з балами та сирими цифрами. 1 січня — підсумок року.
--    Публічно видно місце, бали й показники рейтингу; обсяги (перегляди, контакти, заявки, угоди) —
--    лише адміну: це комерційні цифри компаній.
-- 2. ranking_entity_stats — відповідь на заявки за 24 год для агенцій і забудовників і відгуки агенцій
--    (для агентів уже є agent_response_stats з 0063).
-- 3. ranking_volume_stats — обсяги за місяць для архіву; лише з секретом крона.
-- 4. ranking_save — запис знімка; лише з секретом крона. Повторний запуск перезаписує той самий місяць.

/* ---------- 1. знімки ---------- */
create table if not exists public.ranking_snapshots (
  id           bigint generated always as identity primary key,
  kind         text not null check (kind in ('agent', 'agency', 'developer')),
  period_type  text not null check (period_type in ('month', 'year')),
  -- перше число місяця або 1 січня
  period       date not null,
  entity_id    uuid not null,
  -- назва на момент знімка: архів не має мінятись, коли компанію перейменують чи видалять
  name         text not null default '',
  subtitle     text not null default '',
  slug         text not null default '',
  rank         int not null,
  score        int not null,
  top          boolean not null default false,
  -- бали по пунктах формули: { quality, response, reviews, activity, pages, docs, progress }
  parts        jsonb not null default '{}',
  -- публічні показники рейтингу: оголошення, повнота %, частка відповідей, відгуки…
  metrics      jsonb not null default '{}',
  -- обсяги за період, лише для адміна: { views, contacts, leads, deals }
  volume       jsonb not null default '{}',
  created_at   timestamptz not null default now(),
  unique (kind, period_type, period, entity_id),
  check (extract(day from period) = 1),
  check (period_type = 'month' or extract(month from period) = 1)
);
create index if not exists ranking_snapshots_period_idx on public.ranking_snapshots (kind, period_type, period, rank);
create index if not exists ranking_snapshots_entity_idx on public.ranking_snapshots (kind, entity_id, period);

alter table public.ranking_snapshots enable row level security;

drop policy if exists ranking_snapshots_read on public.ranking_snapshots;
create policy ranking_snapshots_read on public.ranking_snapshots for select using (true);

-- усі колонки, крім volume; volume бачить адмін через ranking_volume_admin нижче
revoke all on public.ranking_snapshots from anon, authenticated;
grant select (id, kind, period_type, period, entity_id, name, subtitle, slug, rank, score, top, parts, metrics, created_at)
  on public.ranking_snapshots to anon, authenticated;

create or replace function public.ranking_volume_admin(p_kind text, p_period_type text, p_period date)
returns table (entity_id uuid, volume jsonb)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Not allowed' using errcode = '42501'; end if;
  return query select s.entity_id, s.volume from public.ranking_snapshots s
    where s.kind = p_kind and s.period_type = p_period_type and s.period = p_period;
end $$;
revoke all on function public.ranking_volume_admin(text, text, date) from public;
grant execute on function public.ranking_volume_admin(text, text, date) to authenticated;

/* ---------- 2. відповідь на заявки і відгуки агенцій ---------- */
create or replace function public.ranking_entity_stats(p_from timestamptz, p_to timestamptz)
returns table (kind text, entity_id uuid, leads int, answered int, reviews int, rating numeric)
language sql stable security definer set search_path = public as $$
  with lw as (
    select l.*, d.developer_id
    from public.leads l
    left join public.listings li on li.id = l.listing_id
    left join public.developments d on d.id = li.development_id
    -- вікно не довше 62 днів: рейтинг місячний
    where l.created_at >= p_from and l.created_at < least(p_to, p_from + interval '62 days')
  ), resp as (
    select 'agency'::text as kind, agency_id as entity_id, count(*)::int as leads,
      (count(*) filter (where handled_at is not null and handled_at - created_at <= interval '24 hours'))::int as answered
    from lw where agency_id is not null group by agency_id
    union all
    select 'developer', developer_id, count(*)::int,
      (count(*) filter (where handled_at is not null and handled_at - created_at <= interval '24 hours'))::int
    from lw where developer_id is not null group by developer_id
  ), rev as (
    -- відгуки агенції — сума відгуків її ріелторів, рейтинг зважений на кількість відгуків
    select m.agency_id, sum(p.reviews)::int as reviews,
      round(sum(p.rating * p.reviews) / nullif(sum(p.reviews), 0), 2) as rating
    from public.agency_members m
    join public.profiles p on p.id = m.profile_id and p.role = 'agent' and p.active
    where p.reviews > 0
    group by m.agency_id
  )
  select coalesce(r.kind, 'agency'), coalesce(r.entity_id, v.agency_id), coalesce(r.leads, 0), coalesce(r.answered, 0),
    case when coalesce(r.kind, 'agency') = 'agency' then coalesce(v.reviews, 0) else 0 end,
    case when coalesce(r.kind, 'agency') = 'agency' then coalesce(v.rating, 0) else 0 end
  from resp r
  full join rev v on r.kind = 'agency' and v.agency_id = r.entity_id
$$;
revoke all on function public.ranking_entity_stats(timestamptz, timestamptz) from public;
grant execute on function public.ranking_entity_stats(timestamptz, timestamptz) to anon, authenticated;

/* ---------- 3. обсяги для архіву ---------- */
create or replace function public.ranking_volume_stats(p_secret text, p_from timestamptz, p_to timestamptz)
returns table (kind text, entity_id uuid, views int, contacts int, leads int, deals int)
language plpgsql stable security definer set search_path = public as $$
begin
  if not private.secret_ok(p_secret) then raise exception 'Not allowed' using errcode = '42501'; end if;
  return query
  with ev as (
    select e.agent_id, e.agency_id, d.developer_id,
      (e.kind in ('view', 'dev_view')) as is_view,
      (e.kind in ('phone', 'whatsapp', 'viber', 'telegram')) as is_contact
    from public.listing_events e
    left join public.listings li on li.id = e.listing_id
    left join public.developments d on d.id = coalesce(e.development_id, li.development_id)
    where e.created_at >= p_from and e.created_at < p_to
  ), ld as (
    select l.agent_id, l.agency_id, d.developer_id, (l.status = 'deal') as is_deal
    from public.leads l
    left join public.listings li on li.id = l.listing_id
    left join public.developments d on d.id = li.development_id
    where l.created_at >= p_from and l.created_at < p_to
  ), u as (
    select 'agent'::text k, agent_id id, is_view::int v, is_contact::int c, 0 l, 0 dl from ev
    union all select 'agency', agency_id, is_view::int, is_contact::int, 0, 0 from ev where agency_id is not null
    union all select 'developer', developer_id, is_view::int, is_contact::int, 0, 0 from ev where developer_id is not null
    union all select 'agent', agent_id, 0, 0, 1, is_deal::int from ld
    union all select 'agency', agency_id, 0, 0, 1, is_deal::int from ld where agency_id is not null
    union all select 'developer', developer_id, 0, 0, 1, is_deal::int from ld where developer_id is not null
  )
  select k, id, sum(v)::int, sum(c)::int, sum(l)::int, sum(dl)::int from u group by k, id;
end $$;
revoke all on function public.ranking_volume_stats(text, timestamptz, timestamptz) from public;
grant execute on function public.ranking_volume_stats(text, timestamptz, timestamptz) to anon, authenticated;

/* ---------- 4. запис знімка ---------- */
-- p_rows: [{ entity_id, name, subtitle, slug, rank, score, top, parts, metrics, volume }]
create or replace function public.ranking_save(p_secret text, p_kind text, p_period_type text, p_period date, p_rows jsonb)
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not private.secret_ok(p_secret) then raise exception 'Not allowed' using errcode = '42501'; end if;
  delete from public.ranking_snapshots where kind = p_kind and period_type = p_period_type and period = p_period;
  insert into public.ranking_snapshots (kind, period_type, period, entity_id, name, subtitle, slug, rank, score, top, parts, metrics, volume)
  select p_kind, p_period_type, p_period, (r->>'entity_id')::uuid, coalesce(r->>'name', ''), coalesce(r->>'subtitle', ''),
    coalesce(r->>'slug', ''), (r->>'rank')::int, (r->>'score')::int, coalesce((r->>'top')::boolean, false),
    coalesce(r->'parts', '{}'), coalesce(r->'metrics', '{}'), coalesce(r->'volume', '{}')
  from jsonb_array_elements(coalesce(p_rows, '[]')) r;
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.ranking_save(text, text, text, date, jsonb) from public;
grant execute on function public.ranking_save(text, text, text, date, jsonb) to anon, authenticated;
