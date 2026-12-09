-- Автосинхронізація фідів агенцій (Kyero v3), як у Kyero / ReSales: агенція один раз підключає
-- посилання з CRM, Hogarli раз на добу сам оновлює оголошення, знімає з показу зниклі й повертає ті,
-- що зʼявились знову. Кожен запуск — рядок у import_runs (звіт: нові / оновлені / зняті / помилки).
--
-- Крон працює без користувача, тож пише через security definer функції з секретом
-- (private.secret_ok, як ranking_save). Усередині — ті самі правила, що й при ручному збереженні:
-- модерація для неперевірених, агенція — з профілю, ліміти тарифу (тригер billing_check_listing),
-- пошук дублів (тригер listings_review).

-- 1. Підключені фіди
create table if not exists public.import_sources (
  id                uuid primary key default gen_random_uuid(),
  agent_id          uuid not null references public.profiles(id) on delete cascade,
  name              text not null default '',
  url               text not null,
  format            text not null default 'kyero',
  schedule          text not null default 'daily',
  unpublish_missing boolean not null default true,
  active            boolean not null default true,
  last_run_at       timestamptz,
  last_status       text not null default '',
  last_counts       jsonb not null default '{}'::jsonb,
  last_error        text not null default '',
  created_at        timestamptz not null default now(),
  constraint import_sources_url check (char_length(url) between 8 and 1000 and url ~* '^https?://'),
  constraint import_sources_name check (char_length(name) <= 80),
  constraint import_sources_format check (format in ('kyero')),
  constraint import_sources_schedule check (schedule in ('daily', 'manual')),
  constraint import_sources_status check (last_status in ('', 'ok', 'partial', 'failed', 'guarded')),
  constraint import_sources_unique unique (agent_id, url)
);
create index if not exists import_sources_due_idx on public.import_sources (last_run_at nulls first)
  where active and schedule = 'daily';

-- 2. Журнал запусків (останні 30 на фід)
create table if not exists public.import_runs (
  id          uuid primary key default gen_random_uuid(),
  source_id   uuid not null references public.import_sources(id) on delete cascade,
  started_at  timestamptz not null default now(),
  finished_at timestamptz not null default now(),
  trigger     text not null default 'cron',
  status      text not null,
  counts      jsonb not null default '{}'::jsonb,
  errors      jsonb not null default '[]'::jsonb,
  message     text not null default '',
  constraint import_runs_trigger check (trigger in ('cron', 'manual', 'admin')),
  constraint import_runs_status check (status in ('ok', 'partial', 'failed', 'guarded'))
);
create index if not exists import_runs_source_idx on public.import_runs (source_id, started_at desc);

-- 3. Оголошення знає свій фід: знімаємо з показу лише те, що прийшло з цього фіда,
--    і повертаємо лише те, що зняла синхронізація (а не сам ріелтор).
alter table public.listings add column if not exists import_source_id uuid references public.import_sources(id) on delete set null;
alter table public.listings add column if not exists import_off boolean not null default false;
create index if not exists listings_import_source_idx on public.listings (import_source_id) where import_source_id is not null;
grant select (import_source_id, import_off) on public.listings to authenticated;

-- 4. Доступ: свої фіди бачить і править ріелтор, усі — адмін. Журнал лише читається.
alter table public.import_sources enable row level security;
alter table public.import_runs enable row level security;

drop policy if exists import_sources_select on public.import_sources;
create policy import_sources_select on public.import_sources for select to authenticated
  using (agent_id = (select auth.uid()) or public.is_admin());
drop policy if exists import_sources_insert on public.import_sources;
create policy import_sources_insert on public.import_sources for insert to authenticated
  with check (agent_id = (select auth.uid()) or public.is_admin());
drop policy if exists import_sources_update on public.import_sources;
create policy import_sources_update on public.import_sources for update to authenticated
  using (agent_id = (select auth.uid()) or public.is_admin())
  with check (agent_id = (select auth.uid()) or public.is_admin());
drop policy if exists import_sources_delete on public.import_sources;
create policy import_sources_delete on public.import_sources for delete to authenticated
  using (agent_id = (select auth.uid()) or public.is_admin());

drop policy if exists import_runs_select on public.import_runs;
create policy import_runs_select on public.import_runs for select to authenticated
  using (public.is_admin() or exists (
    select 1 from public.import_sources s where s.id = source_id and s.agent_id = (select auth.uid())));

grant select, insert, delete on public.import_sources to authenticated;
-- службові поля (останній запуск) пише лише синхронізація
grant update (name, url, schedule, unpublish_missing, active) on public.import_sources to authenticated;
grant select on public.import_runs to authenticated;

-- 5. Фіди, яким час: щодня, не частіше ніж раз на 20 годин
create or replace function public.import_due_sources(p_secret text, p_limit int default 20)
returns setof uuid language plpgsql stable security definer set search_path = public as $$
begin
  if not private.secret_ok(p_secret) then raise exception 'Not allowed' using errcode = '42501'; end if;
  return query
    select s.id from public.import_sources s
    join public.profiles p on p.id = s.agent_id
    where s.active and s.schedule = 'daily' and p.role = 'agent' and coalesce(p.active, true)
      and (s.last_run_at is null or s.last_run_at < now() - interval '20 hours')
    order by s.last_run_at nulls first
    limit greatest(1, least(p_limit, 100));
end $$;

-- 6. Фід і його власник
create or replace function public.import_source_get(p_secret text, p_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v jsonb;
begin
  if not private.secret_ok(p_secret) then raise exception 'Not allowed' using errcode = '42501'; end if;
  select jsonb_build_object(
    'id', s.id, 'agentId', s.agent_id, 'url', s.url, 'format', s.format, 'name', s.name,
    'unpublishMissing', s.unpublish_missing, 'active', s.active,
    'agentOk', p.role = 'agent' and coalesce(p.active, true))
  into v
  from public.import_sources s join public.profiles p on p.id = s.agent_id
  where s.id = p_id;
  return v;
end $$;

-- 7. Уже імпортовані оголошення ріелтора (те, з чим порівнюємо фід)
create or replace function public.import_existing(p_secret text, p_agent uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not private.secret_ok(p_secret) then raise exception 'Not allowed' using errcode = '42501'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', l.id, 'externalId', l.external_id, 'active', l.active, 'review', l.review,
      'sourceId', l.import_source_id, 'importOff', l.import_off,
      'title', l.title, 'deal', l.deal, 'type', l.type, 'price', l.price, 'beds', l.beds, 'baths', l.baths,
      'sqft', l.sqft, 'lotAcres', l.lot_acres, 'year', l.year, 'hoa', l.hoa, 'neighborhood', l.neighborhood,
      'address', l.address, 'lat', l.lat, 'lng', l.lng, 'text', l.body, 'photos', l.photos,
      'oceanfront', l.oceanfront, 'tags', l.tags, 'sourceUrl', l.source_url))
    from public.listings l
    where l.agent_id = p_agent and l.external_id <> ''
  ), '[]'::jsonb);
end $$;

/*
 * 8. Запис частини фіда. p_new — нові оголошення (колонки таблиці), p_updates — {id, set:{колонка: значення}},
 * p_seen — id оголошень, які є у фіді (їм продовжуємо показ і повертаємо зняті синхронізацією),
 * p_unpublish — id зниклих з фіда (знімаємо з показу, лише свої й лише цього фіда).
 * Кожен рядок — окремий блок: помилка одного не зупиняє решту.
 */
create or replace function public.import_write(
  p_secret text, p_source uuid, p_new jsonb, p_updates jsonb, p_seen uuid[], p_unpublish uuid[]
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_src      public.import_sources%rowtype;
  v_agency   uuid;
  v_verified boolean;
  v_row      jsonb;
  v_set      jsonb;
  v_id       uuid;
  v_created  jsonb := '[]'::jsonb;
  v_updated  int := 0;
  v_off      int := 0;
  v_back     int := 0;
  v_errors   jsonb := '[]'::jsonb;
begin
  if not private.secret_ok(p_secret) then raise exception 'Not allowed' using errcode = '42501'; end if;
  select * into v_src from public.import_sources where id = p_source;
  if not found then raise exception 'Feed not found' using errcode = '22023'; end if;
  select agency_id, coalesce(verified, false) into v_agency, v_verified
    from public.profiles where id = v_src.agent_id and role = 'agent';
  if not found then raise exception 'The feed owner is not a realtor' using errcode = '42501'; end if;

  for v_row in select * from jsonb_array_elements(coalesce(p_new, '[]'::jsonb)) loop
    begin
      insert into public.listings (
        agent_id, agency_id, external_id, import_source_id, review, deal, type, title, island, neighborhood,
        address, price, hoa, beds, baths, sqft, lot_acres, year, oceanfront, titled, lat, lng, tags, photos,
        body, source_url
      ) values (
        v_src.agent_id, v_agency, left(v_row->>'external_id', 120), v_src.id,
        case when v_verified then 'approved' else 'pending' end,
        coalesce(v_row->>'deal', 'sale'), coalesce(v_row->>'type', 'condo'), left(coalesce(v_row->>'title', ''), 140),
        coalesce(v_row->>'island', ''), coalesce(v_row->>'neighborhood', ''), left(coalesce(v_row->>'address', ''), 120),
        coalesce((v_row->>'price')::numeric, 0), coalesce((v_row->>'hoa')::numeric, 0),
        coalesce((v_row->>'beds')::int, 0), coalesce((v_row->>'baths')::numeric, 0), coalesce((v_row->>'sqft')::int, 0),
        coalesce((v_row->>'lot_acres')::numeric, 0), coalesce((v_row->>'year')::int, 0),
        coalesce((v_row->>'oceanfront')::boolean, false), true,
        coalesce((v_row->>'lat')::double precision, 16.3), coalesce((v_row->>'lng')::double precision, -86.59),
        coalesce(array(select jsonb_array_elements_text(v_row->'tags')), '{}'),
        coalesce(array(select jsonb_array_elements_text(v_row->'photos')), '{}'),
        left(coalesce(v_row->>'body', ''), 10000), left(coalesce(v_row->>'source_url', ''), 500)
      ) returning id into v_id;
      v_created := v_created || jsonb_build_object('ref', v_row->>'external_id', 'id', v_id);
    exception when others then
      v_errors := v_errors || jsonb_build_object('ref', v_row->>'external_id', 'error', sqlerrm);
    end;
  end loop;

  for v_row in select * from jsonb_array_elements(coalesce(p_updates, '[]'::jsonb)) loop
    v_set := v_row->'set';
    begin
      update public.listings l set
        title        = case when v_set ? 'title' then left(v_set->>'title', 140) else l.title end,
        deal         = case when v_set ? 'deal' then v_set->>'deal' else l.deal end,
        type         = case when v_set ? 'type' then v_set->>'type' else l.type end,
        price        = case when v_set ? 'price' then (v_set->>'price')::numeric else l.price end,
        beds         = case when v_set ? 'beds' then (v_set->>'beds')::int else l.beds end,
        baths        = case when v_set ? 'baths' then (v_set->>'baths')::numeric else l.baths end,
        sqft         = case when v_set ? 'sqft' then (v_set->>'sqft')::int else l.sqft end,
        lot_acres    = case when v_set ? 'lot_acres' then (v_set->>'lot_acres')::numeric else l.lot_acres end,
        year         = case when v_set ? 'year' then (v_set->>'year')::int else l.year end,
        hoa          = case when v_set ? 'hoa' then (v_set->>'hoa')::numeric else l.hoa end,
        neighborhood = case when v_set ? 'neighborhood' then v_set->>'neighborhood' else l.neighborhood end,
        island       = case when v_set ? 'island' then v_set->>'island' else l.island end,
        address      = case when v_set ? 'address' then left(v_set->>'address', 120) else l.address end,
        lat          = case when v_set ? 'lat' then (v_set->>'lat')::double precision else l.lat end,
        lng          = case when v_set ? 'lng' then (v_set->>'lng')::double precision else l.lng end,
        body         = case when v_set ? 'body' then left(v_set->>'body', 10000) else l.body end,
        photos       = case when v_set ? 'photos' then array(select jsonb_array_elements_text(v_set->'photos')) else l.photos end,
        oceanfront   = case when v_set ? 'oceanfront' then (v_set->>'oceanfront')::boolean else l.oceanfront end,
        tags         = case when v_set ? 'tags' then array(select jsonb_array_elements_text(v_set->'tags')) else l.tags end,
        source_url   = case when v_set ? 'source_url' then left(v_set->>'source_url', 500) else l.source_url end,
        import_source_id = v_src.id
      where l.id = (v_row->>'id')::uuid and l.agent_id = v_src.agent_id;
      if found then v_updated := v_updated + 1; end if;
    exception when others then
      v_errors := v_errors || jsonb_build_object('ref', v_row->>'ref', 'error', sqlerrm);
    end;
  end loop;

  -- є у фіді: привʼязуємо до фіда, продовжуємо показ, повертаємо зняте синхронізацією
  if coalesce(cardinality(p_seen), 0) > 0 then
    update public.listings l set import_source_id = v_src.id
      where l.id = any(p_seen) and l.agent_id = v_src.agent_id and l.import_source_id is distinct from v_src.id;
    update public.listings l set expires_at = now() + interval '90 days', expiry_notified_at = null
      where l.id = any(p_seen) and l.agent_id = v_src.agent_id and l.review = 'approved'
        and l.development_id is null and l.expires_at is not null and l.expires_at < now() + interval '30 days';
    begin
      update public.listings l set active = true, import_off = false
        where l.id = any(p_seen) and l.agent_id = v_src.agent_id and l.import_off;
      get diagnostics v_back = row_count;
    exception when others then
      -- ліміт тарифу: повернути не вийшло, лишаємо як є
      v_errors := v_errors || jsonb_build_object('ref', '', 'error', sqlerrm);
    end;
  end if;

  if coalesce(cardinality(p_unpublish), 0) > 0 then
    update public.listings l set active = false, import_off = true
      where l.id = any(p_unpublish) and l.agent_id = v_src.agent_id and l.import_source_id = v_src.id and l.active;
    get diagnostics v_off = row_count;
  end if;

  return jsonb_build_object('created', v_created, 'updated', v_updated, 'unpublished', v_off,
    'restored', v_back, 'errors', v_errors);
end $$;

-- 9. Звіт про запуск; у журналі лишаємо 30 останніх на фід
create or replace function public.import_log(
  p_secret text, p_source uuid, p_trigger text, p_status text, p_started timestamptz,
  p_counts jsonb, p_errors jsonb, p_message text
) returns void language plpgsql security definer set search_path = public as $$
begin
  if not private.secret_ok(p_secret) then raise exception 'Not allowed' using errcode = '42501'; end if;
  insert into public.import_runs (source_id, started_at, trigger, status, counts, errors, message)
    values (p_source, coalesce(p_started, now()), p_trigger, p_status, coalesce(p_counts, '{}'::jsonb),
      coalesce((select jsonb_agg(e) from (select e from jsonb_array_elements(coalesce(p_errors, '[]'::jsonb)) e limit 500) x), '[]'::jsonb),
      left(coalesce(p_message, ''), 500));
  update public.import_sources set last_run_at = now(), last_status = p_status,
    last_counts = coalesce(p_counts, '{}'::jsonb), last_error = left(coalesce(p_message, ''), 500)
    where id = p_source;
  delete from public.import_runs where source_id = p_source and id not in (
    select id from public.import_runs where source_id = p_source order by started_at desc limit 30);
end $$;

revoke all on function public.import_due_sources(text, int) from public;
revoke all on function public.import_source_get(text, uuid) from public;
revoke all on function public.import_existing(text, uuid) from public;
revoke all on function public.import_write(text, uuid, jsonb, jsonb, uuid[], uuid[]) from public;
revoke all on function public.import_log(text, uuid, text, text, timestamptz, jsonb, jsonb, text) from public;
-- сервер кличе їх анонімним клієнтом із секретом (як ranking_save)
grant execute on function public.import_due_sources(text, int) to anon, authenticated;
grant execute on function public.import_source_get(text, uuid) to anon, authenticated;
grant execute on function public.import_existing(text, uuid) to anon, authenticated;
grant execute on function public.import_write(text, uuid, jsonb, jsonb, uuid[], uuid[]) to anon, authenticated;
grant execute on function public.import_log(text, uuid, text, text, timestamptz, jsonb, jsonb, text) to anon, authenticated;
