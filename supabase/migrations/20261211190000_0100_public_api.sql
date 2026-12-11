-- Відкрите API Hogarli для PMS, CRM і своїх інтеграцій (як API у Kyero / Idealista Tools).
-- Ріелтор у кабінеті створює ключ, PMS шле оголошення й статуси на /api/v1/listings,
-- і Hogarli одразу оновлює сайт: здав юніт у PMS — на сайті він уже «Rented».
--
-- Ключ показуємо один раз, у базі лише sha256-відбиток. Сервер API працює без сесії, тож пише
-- через security definer функції з секретом (private.secret_ok, як import_write у 0097).
-- Усередині — від імені власника ключа: ті самі модерація, агенція й ліміти тарифу.

-- 1. Ключі
create table if not exists public.api_keys (
  id           uuid primary key default gen_random_uuid(),
  agent_id     uuid not null references public.profiles(id) on delete cascade,
  name         text not null default '',
  prefix       text not null,
  key_hash     text not null,
  created_at   timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at   timestamptz,
  constraint api_keys_name check (char_length(name) <= 80),
  constraint api_keys_prefix check (char_length(prefix) between 8 and 24),
  constraint api_keys_hash check (key_hash ~ '^[0-9a-f]{64}$'),
  constraint api_keys_hash_unique unique (key_hash)
);
create index if not exists api_keys_agent_idx on public.api_keys (agent_id, created_at desc);

-- 2. Журнал запитів (для «History» у кабінеті й ліміту частоти)
create table if not exists public.api_requests (
  id      uuid primary key default gen_random_uuid(),
  key_id  uuid not null references public.api_keys(id) on delete cascade,
  at      timestamptz not null default now(),
  method  text not null,
  path    text not null,
  status  int not null,
  counts  jsonb not null default '{}'::jsonb,
  errors  jsonb not null default '[]'::jsonb,
  constraint api_requests_method check (method in ('GET', 'POST', 'PUT', 'PATCH', 'DELETE')),
  constraint api_requests_path check (char_length(path) <= 300)
);
create index if not exists api_requests_key_idx on public.api_requests (key_id, at desc);

-- 3. Оголошення знає ключ, яким його створили (лічильник «через API» у кабінеті)
alter table public.listings add column if not exists api_key_id uuid references public.api_keys(id) on delete set null;
create index if not exists listings_api_key_idx on public.listings (api_key_id) where api_key_id is not null;
grant select (api_key_id) on public.listings to authenticated;

-- 4. Доступ: свої ключі бачить ріелтор, усі — адмін. Відбиток ключа не читає ніхто.
alter table public.api_keys enable row level security;
alter table public.api_requests enable row level security;

drop policy if exists api_keys_select on public.api_keys;
create policy api_keys_select on public.api_keys for select to authenticated
  using (agent_id = (select auth.uid()) or public.is_admin());
drop policy if exists api_keys_insert on public.api_keys;
create policy api_keys_insert on public.api_keys for insert to authenticated
  with check (agent_id = (select auth.uid()));
drop policy if exists api_keys_update on public.api_keys;
create policy api_keys_update on public.api_keys for update to authenticated
  using (agent_id = (select auth.uid()) or public.is_admin())
  with check (agent_id = (select auth.uid()) or public.is_admin());

drop policy if exists api_requests_select on public.api_requests;
create policy api_requests_select on public.api_requests for select to authenticated
  using (public.is_admin() or exists (
    select 1 from public.api_keys k where k.id = key_id and k.agent_id = (select auth.uid())));

revoke all on public.api_keys from anon, authenticated;
grant select (id, agent_id, name, prefix, created_at, last_used_at, revoked_at) on public.api_keys to authenticated;
grant insert (agent_id, name, prefix, key_hash) on public.api_keys to authenticated;
-- відкликаний ключ назад не вмикається: revoked_at ставить лише сервер через api_key_revoke
grant update (name) on public.api_keys to authenticated;
grant select on public.api_requests to authenticated;

-- 5. Відкликати ключ (власник або адмін). Назавжди: новий ключ — новий рядок.
create or replace function public.api_key_revoke(p_id uuid)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  update public.api_keys set revoked_at = now()
    where id = p_id and revoked_at is null
      and (agent_id = (select auth.uid()) or public.is_admin());
  return found;
end $$;
revoke all on function public.api_key_revoke(uuid) from public;
grant execute on function public.api_key_revoke(uuid) to authenticated;

-- 6. Хто стоїть за ключем + скільки запитів за останню хвилину (ліміт частоти)
create or replace function public.api_auth(p_secret text, p_hash text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v jsonb; v_id uuid; v_used timestamptz;
begin
  if not private.secret_ok(p_secret) then raise exception 'Not allowed' using errcode = '42501'; end if;
  select k.id, k.last_used_at, jsonb_build_object(
    'keyId', k.id, 'agentId', k.agent_id, 'name', k.name, 'agentName', p.name,
    'agentOk', p.role = 'agent' and coalesce(p.active, true),
    'recent', (select count(*) from public.api_requests r where r.key_id = k.id and r.at > now() - interval '1 minute'))
  into v_id, v_used, v
  from public.api_keys k join public.profiles p on p.id = k.agent_id
  where k.key_hash = p_hash and k.revoked_at is null;
  if v_id is null then return null; end if;
  if v_used is null or v_used < now() - interval '1 minute' then
    update public.api_keys set last_used_at = now() where id = v_id;
  end if;
  return v;
end $$;

-- 7. Оголошення ріелтора із зовнішнім кодом (з чим порівнюємо запит) — як import_existing, плюс статус
create or replace function public.api_existing(p_secret text, p_agent uuid, p_refs text[] default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not private.secret_ok(p_secret) then raise exception 'Not allowed' using errcode = '42501'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', l.id, 'externalId', l.external_id, 'active', l.active, 'review', l.review, 'status', l.status,
      'importOff', l.import_off, 'planWait', coalesce(l.plan_wait, false),
      'developmentId', l.development_id, 'createdAt', l.created_at,
      'title', l.title, 'deal', l.deal, 'type', l.type, 'price', l.price, 'beds', l.beds, 'baths', l.baths,
      'sqft', l.sqft, 'lotAcres', l.lot_acres, 'year', l.year, 'hoa', l.hoa, 'neighborhood', l.neighborhood,
      'address', l.address, 'lat', l.lat, 'lng', l.lng, 'text', l.body, 'photos', l.photos,
      'oceanfront', l.oceanfront, 'tags', l.tags, 'sourceUrl', l.source_url) order by l.created_at desc)
    from public.listings l
    where l.agent_id = p_agent and l.external_id <> ''
      and (p_refs is null or l.external_id = any(p_refs))
  ), '[]'::jsonb);
end $$;

/*
 * 8. Запис від імені власника ключа. p_new — нові оголошення (колонки таблиці),
 * p_updates — {id, ref, set:{колонка: значення}} (status теж тут), p_off / p_on — зняти з показу / повернути.
 * Повернути можна лише те, що зняло API чи фід (import_off), а не сам ріелтор у кабінеті.
 * Кожен рядок — окремий блок: помилка одного не зупиняє решту.
 */
create or replace function public.api_write(
  p_secret text, p_key uuid, p_new jsonb, p_updates jsonb, p_off uuid[], p_on uuid[]
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_agent    uuid;
  v_agency   uuid;
  v_verified boolean;
  v_row      jsonb;
  v_set      jsonb;
  v_id       uuid;
  v_created  jsonb := '[]'::jsonb;
  v_updated  jsonb := '[]'::jsonb;
  v_off      int := 0;
  v_on       int := 0;
  v_errors   jsonb := '[]'::jsonb;
begin
  if not private.secret_ok(p_secret) then raise exception 'Not allowed' using errcode = '42501'; end if;
  select k.agent_id into v_agent from public.api_keys k where k.id = p_key and k.revoked_at is null;
  if not found then raise exception 'API key not found' using errcode = '42501'; end if;
  select agency_id, coalesce(verified, false) into v_agency, v_verified
    from public.profiles where id = v_agent and role = 'agent' and coalesce(active, true);
  if not found then raise exception 'The key owner is not an active realtor' using errcode = '42501'; end if;

  -- діємо від імені власника ключа: тригер тарифу рахує його ліміт (понад ліміт — «Waiting for plan»)
  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_agent, 'role', 'authenticated')::text, true);

  for v_row in select * from jsonb_array_elements(coalesce(p_new, '[]'::jsonb)) loop
    begin
      insert into public.listings (
        agent_id, agency_id, external_id, api_key_id, review, deal, type, title, island, neighborhood,
        address, price, hoa, beds, baths, sqft, lot_acres, year, oceanfront, titled, lat, lng, tags, photos,
        body, source_url, status
      ) values (
        v_agent, v_agency, left(v_row->>'external_id', 120), p_key,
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
        left(coalesce(v_row->>'body', ''), 10000), left(coalesce(v_row->>'source_url', ''), 500),
        coalesce(v_row->>'status', 'available')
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
        status       = case when v_set ? 'status' then v_set->>'status' else l.status end
      where l.id = (v_row->>'id')::uuid and l.agent_id = v_agent;
      if found then v_updated := v_updated || jsonb_build_object('ref', v_row->>'ref', 'id', v_row->>'id'); end if;
    exception when others then
      v_errors := v_errors || jsonb_build_object('ref', v_row->>'ref', 'error', sqlerrm);
    end;
  end loop;

  if coalesce(cardinality(p_off), 0) > 0 then
    update public.listings l set active = false, import_off = true
      where l.id = any(p_off) and l.agent_id = v_agent and l.active;
    get diagnostics v_off = row_count;
  end if;

  if coalesce(cardinality(p_on), 0) > 0 then
    begin
      update public.listings l set active = true, import_off = false
        where l.id = any(p_on) and l.agent_id = v_agent and l.import_off;
      get diagnostics v_on = row_count;
    exception when others then
      v_errors := v_errors || jsonb_build_object('ref', '', 'error', sqlerrm);
    end;
  end if;

  return jsonb_build_object('created', v_created, 'updated', v_updated, 'unpublished', v_off,
    'restored', v_on, 'errors', v_errors);
end $$;

-- 9. Запис у журнал; тримаємо 30 днів і не більше 500 рядків на ключ
create or replace function public.api_log(
  p_secret text, p_key uuid, p_method text, p_path text, p_status int, p_counts jsonb, p_errors jsonb
) returns void language plpgsql security definer set search_path = public as $$
begin
  if not private.secret_ok(p_secret) then raise exception 'Not allowed' using errcode = '42501'; end if;
  insert into public.api_requests (key_id, method, path, status, counts, errors)
    values (p_key, p_method, left(coalesce(p_path, ''), 300), p_status, coalesce(p_counts, '{}'::jsonb),
      coalesce((select jsonb_agg(e) from (select e from jsonb_array_elements(coalesce(p_errors, '[]'::jsonb)) e limit 100) x), '[]'::jsonb));
  -- прибирання не на кожен запит, а приблизно на кожен двадцятий
  if random() < 0.05 then
    delete from public.api_requests where key_id = p_key and (at < now() - interval '30 days' or id not in (
      select id from public.api_requests where key_id = p_key order by at desc limit 500));
  end if;
end $$;

revoke all on function public.api_auth(text, text) from public;
revoke all on function public.api_existing(text, uuid, text[]) from public;
revoke all on function public.api_write(text, uuid, jsonb, jsonb, uuid[], uuid[]) from public;
revoke all on function public.api_log(text, uuid, text, text, int, jsonb, jsonb) from public;
-- сервер кличе їх анонімним клієнтом із секретом (як import_write)
grant execute on function public.api_auth(text, text) to anon, authenticated;
grant execute on function public.api_existing(text, uuid, text[]) to anon, authenticated;
grant execute on function public.api_write(text, uuid, jsonb, jsonb, uuid[], uuid[]) to anon, authenticated;
grant execute on function public.api_log(text, uuid, text, text, int, jsonb, jsonb) to anon, authenticated;
