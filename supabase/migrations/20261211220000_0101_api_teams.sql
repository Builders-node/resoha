/*
 * 0101 — API для команд і заявки назад у систему, що шле оголошення через API.
 *
 * 1. Ключ команди (api_keys.agency_id). Особистий ключ (agency_id null) працює з оголошеннями
 *    одного ріелтора, як у 0100. Ключ команди створює власник, менеджер чи редактор команди
 *    (agency_can 'listings'), і він бачить та веде всі оголошення команди: нові записує на
 *    будь-кого з команди (поле agent), може передати оголошення іншому ріелтору команди.
 *    Ліміт тарифу, модерація й агенція — як у кабінеті. Пішов автор ключа з команди чи втратив
 *    роль — ключ перестає працювати (api_auth → scopeOk false), команда не лишається з «чужим» ключем.
 *    Ключі команди бачать і відкликають усі, хто веде оголошення команди.
 *
 * 2. Заявки (як для фіда в 0100): у ключа «куди слати заявки» і секрет підпису. Кожна нова заявка
 *    по оголошенню, створеному цим ключем, іде POST-ом { type: "lead.created", listing, agent, lead }
 *    з підписом x-hogarli-signature: t=<unix>,v1=<hmac-sha256(secret, "t.body") hex>.
 *    Секрет із таблиці не читає ніхто: власник бачить лише, чи він заданий (webhook_secret_set).
 */

-- 1. Нові колонки ключа
alter table public.api_keys add column if not exists agency_id uuid references public.agencies(id) on delete cascade;
create index if not exists api_keys_agency_idx on public.api_keys (agency_id, created_at desc) where agency_id is not null;

alter table public.api_keys add column if not exists webhook_url text not null default '';
alter table public.api_keys add column if not exists webhook_secret text not null default '';
alter table public.api_keys drop constraint if exists api_keys_webhook_url;
alter table public.api_keys add constraint api_keys_webhook_url
  check (webhook_url = '' or (char_length(webhook_url) <= 1000 and webhook_url ~* '^https://'));
alter table public.api_keys drop constraint if exists api_keys_webhook_secret;
alter table public.api_keys add constraint api_keys_webhook_secret check (char_length(webhook_secret) <= 200);
alter table public.api_keys add column if not exists webhook_secret_set boolean
  generated always as (webhook_secret <> '') stored;

-- 2. Доступ: ключі команди бачать і ведуть ті, хто веде оголошення команди
drop policy if exists api_keys_select on public.api_keys;
create policy api_keys_select on public.api_keys for select to authenticated
  using (agent_id = (select auth.uid()) or public.is_admin()
         or (agency_id is not null and public.agency_can(agency_id, 'listings')));
drop policy if exists api_keys_insert on public.api_keys;
create policy api_keys_insert on public.api_keys for insert to authenticated
  with check (agent_id = (select auth.uid())
              and (agency_id is null or public.agency_can(agency_id, 'listings')));
drop policy if exists api_keys_update on public.api_keys;
create policy api_keys_update on public.api_keys for update to authenticated
  using (agent_id = (select auth.uid()) or public.is_admin()
         or (agency_id is not null and public.agency_can(agency_id, 'listings')))
  with check (agent_id = (select auth.uid()) or public.is_admin()
         or (agency_id is not null and public.agency_can(agency_id, 'listings')));

drop policy if exists api_requests_select on public.api_requests;
create policy api_requests_select on public.api_requests for select to authenticated
  using (public.is_admin() or exists (
    select 1 from public.api_keys k where k.id = key_id
      and (k.agent_id = (select auth.uid()) or (k.agency_id is not null and public.agency_can(k.agency_id, 'listings')))));

grant select (agency_id, webhook_url, webhook_secret_set) on public.api_keys to authenticated;
grant insert (agency_id, webhook_url, webhook_secret) on public.api_keys to authenticated;
grant update (name, webhook_url, webhook_secret) on public.api_keys to authenticated;

create or replace function public.api_key_revoke(p_id uuid)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  update public.api_keys k set revoked_at = now()
    where k.id = p_id and k.revoked_at is null
      and (k.agent_id = (select auth.uid()) or public.is_admin()
           or (k.agency_id is not null and public.agency_can(k.agency_id, 'listings')));
  return found;
end $$;
revoke all on function public.api_key_revoke(uuid) from public;
grant execute on function public.api_key_revoke(uuid) to authenticated;

-- Чи може людина досі вести оголошення команди (те саме, що agency_can, але для будь-кого, не auth.uid())
create or replace function private.member_can_listings(p_agency uuid, p_profile uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.agency_members m
    where m.agency_id = p_agency and m.profile_id = p_profile
      and (m.is_owner or m.role in ('manager', 'editor')));
$$;
revoke all on function private.member_can_listings(uuid, uuid) from public;

-- 3. Хто стоїть за ключем: + команда і чи має автор ключа досі на неї право
create or replace function public.api_auth(p_secret text, p_hash text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v jsonb; v_id uuid; v_used timestamptz;
begin
  if not private.secret_ok(p_secret) then raise exception 'Not allowed' using errcode = '42501'; end if;
  select k.id, k.last_used_at, jsonb_build_object(
    'keyId', k.id, 'agentId', k.agent_id, 'name', k.name, 'agentName', p.name,
    'agentOk', p.role = 'agent' and coalesce(p.active, true),
    'agencyId', k.agency_id, 'agencyName', a.name,
    'scopeOk', k.agency_id is null or private.member_can_listings(k.agency_id, k.agent_id),
    'recent', (select count(*) from public.api_requests r where r.key_id = k.id and r.at > now() - interval '1 minute'))
  into v_id, v_used, v
  from public.api_keys k
  join public.profiles p on p.id = k.agent_id
  left join public.agencies a on a.id = k.agency_id
  where k.key_hash = p_hash and k.revoked_at is null;
  if v_id is null then return null; end if;
  if v_used is null or v_used < now() - interval '1 minute' then
    update public.api_keys set last_used_at = now() where id = v_id;
  end if;
  return v;
end $$;

-- 4. Оголошення, які бачить ключ: свої (особистий) або всієї команди (ключ команди)
create or replace function public.api_existing_k(p_secret text, p_key uuid, p_refs text[] default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare k public.api_keys;
begin
  if not private.secret_ok(p_secret) then raise exception 'Not allowed' using errcode = '42501'; end if;
  select * into k from public.api_keys where id = p_key and revoked_at is null;
  if not found then return '[]'::jsonb; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', l.id, 'externalId', l.external_id, 'active', l.active, 'review', l.review, 'status', l.status,
      'importOff', l.import_off, 'planWait', coalesce(l.plan_wait, false),
      'developmentId', l.development_id, 'createdAt', l.created_at,
      'agentId', l.agent_id, 'agentName', p.name,
      'title', l.title, 'deal', l.deal, 'type', l.type, 'price', l.price, 'beds', l.beds, 'baths', l.baths,
      'sqft', l.sqft, 'lotAcres', l.lot_acres, 'year', l.year, 'hoa', l.hoa, 'neighborhood', l.neighborhood,
      'address', l.address, 'lat', l.lat, 'lng', l.lng, 'text', l.body, 'photos', l.photos,
      'oceanfront', l.oceanfront, 'tags', l.tags, 'sourceUrl', l.source_url) order by l.created_at desc)
    from public.listings l
    left join public.profiles p on p.id = l.agent_id
    where l.external_id <> ''
      and case when k.agency_id is null then l.agent_id = k.agent_id else l.agency_id = k.agency_id end
      and (p_refs is null or l.external_id = any(p_refs))
  ), '[]'::jsonb);
end $$;
revoke all on function public.api_existing_k(text, uuid, text[]) from public;
grant execute on function public.api_existing_k(text, uuid, text[]) to anon, authenticated;

-- 5. Склад команди для ключа команди (кому можна записати оголошення); для особистого — сам ріелтор
create or replace function public.api_members(p_secret text, p_key uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare k public.api_keys;
begin
  if not private.secret_ok(p_secret) then raise exception 'Not allowed' using errcode = '42501'; end if;
  select * into k from public.api_keys where id = p_key and revoked_at is null;
  if not found then return '[]'::jsonb; end if;
  if k.agency_id is null then
    return coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'email', coalesce(p.email, ''),
      'role', 'owner', 'listings', (select count(*) from public.listings l where l.agent_id = p.id)))
      from public.profiles p where p.id = k.agent_id), '[]'::jsonb);
  end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'email', coalesce(p.email, ''),
      'role', case when m.is_owner then 'owner' else m.role end,
      'listings', (select count(*) from public.listings l where l.agent_id = p.id and l.agency_id = k.agency_id))
      order by m.is_owner desc, p.name)
    from public.agency_members m join public.profiles p on p.id = m.profile_id
    where m.agency_id = k.agency_id and p.role = 'agent' and coalesce(p.active, true)), '[]'::jsonb);
end $$;
revoke all on function public.api_members(text, uuid) from public;
grant execute on function public.api_members(text, uuid) to anon, authenticated;

/*
 * 6. Запис. Як у 0100, плюс ключ команди: рядок може назвати ріелтора (agent_id) — він має бути
 * в команді ключа; без нього — автор ключа. В оновленні agent_id передає оголошення іншому.
 * Кожен рядок пишемо від імені його ріелтора: тариф і модерація — його (вірніше, його команди).
 */
create or replace function public.api_write(
  p_secret text, p_key uuid, p_new jsonb, p_updates jsonb, p_off uuid[], p_on uuid[]
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  k          public.api_keys;
  v_agent    uuid;
  v_agency   uuid;
  v_verified boolean;
  v_row      jsonb;
  v_set      jsonb;
  v_id       uuid;
  v_to       uuid;
  v_created  jsonb := '[]'::jsonb;
  v_updated  jsonb := '[]'::jsonb;
  v_off      int := 0;
  v_on       int := 0;
  v_errors   jsonb := '[]'::jsonb;
begin
  if not private.secret_ok(p_secret) then raise exception 'Not allowed' using errcode = '42501'; end if;
  select * into k from public.api_keys where id = p_key and revoked_at is null;
  if not found then raise exception 'API key not found' using errcode = '42501'; end if;
  perform 1 from public.profiles where id = k.agent_id and role = 'agent' and coalesce(active, true);
  if not found then raise exception 'The key owner is not an active realtor' using errcode = '42501'; end if;
  if k.agency_id is not null and not private.member_can_listings(k.agency_id, k.agent_id) then
    raise exception 'The key owner no longer manages this team''s listings' using errcode = '42501';
  end if;

  for v_row in select * from jsonb_array_elements(coalesce(p_new, '[]'::jsonb)) loop
    begin
      v_agent := coalesce(nullif(v_row->>'agent_id', '')::uuid, k.agent_id);
      if k.agency_id is null then
        if v_agent <> k.agent_id then raise exception 'agent works only with a team key'; end if;
        select agency_id, coalesce(verified, false) into v_agency, v_verified from public.profiles where id = v_agent;
      else
        select k.agency_id, coalesce(p.verified, false) into v_agency, v_verified
          from public.agency_members m join public.profiles p on p.id = m.profile_id
          where m.agency_id = k.agency_id and m.profile_id = v_agent and p.role = 'agent' and coalesce(p.active, true);
        if not found then raise exception 'agent is not in this team'; end if;
      end if;
      -- від імені ріелтора оголошення: тригер тарифу рахує його ліміт (понад ліміт — «Waiting for plan»)
      perform set_config('request.jwt.claims', jsonb_build_object('sub', v_agent, 'role', 'authenticated')::text, true);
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
      select l.agent_id into v_agent from public.listings l
        where l.id = (v_row->>'id')::uuid
          and case when k.agency_id is null then l.agent_id = k.agent_id else l.agency_id = k.agency_id end;
      if not found then continue; end if;
      v_to := v_agent;
      if v_set ? 'agent_id' and nullif(v_set->>'agent_id', '') is not null then
        v_to := (v_set->>'agent_id')::uuid;
        if v_to <> v_agent then
          if k.agency_id is null then raise exception 'agent works only with a team key'; end if;
          perform 1 from public.agency_members m join public.profiles p on p.id = m.profile_id
            where m.agency_id = k.agency_id and m.profile_id = v_to and p.role = 'agent' and coalesce(p.active, true);
          if not found then raise exception 'agent is not in this team'; end if;
        end if;
      end if;
      perform set_config('request.jwt.claims', jsonb_build_object('sub', v_to, 'role', 'authenticated')::text, true);
      update public.listings l set
        agent_id     = v_to,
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
      where l.id = (v_row->>'id')::uuid;
      v_updated := v_updated || jsonb_build_object('ref', v_row->>'ref', 'id', v_row->>'id');
    exception when others then
      v_errors := v_errors || jsonb_build_object('ref', v_row->>'ref', 'error', sqlerrm);
    end;
  end loop;

  perform set_config('request.jwt.claims', jsonb_build_object('sub', k.agent_id, 'role', 'authenticated')::text, true);

  if coalesce(cardinality(p_off), 0) > 0 then
    update public.listings l set active = false, import_off = true
      where l.id = any(p_off) and l.active
        and case when k.agency_id is null then l.agent_id = k.agent_id else l.agency_id = k.agency_id end;
    get diagnostics v_off = row_count;
  end if;

  if coalesce(cardinality(p_on), 0) > 0 then
    for v_id in select l.id from public.listings l
      where l.id = any(p_on) and l.import_off
        and case when k.agency_id is null then l.agent_id = k.agent_id else l.agency_id = k.agency_id end loop
    begin
      select agent_id into v_to from public.listings where id = v_id;
      perform set_config('request.jwt.claims', jsonb_build_object('sub', v_to, 'role', 'authenticated')::text, true);
      update public.listings set active = true, import_off = false where id = v_id;
      v_on := v_on + 1;
    exception when others then
      v_errors := v_errors || jsonb_build_object('ref', '', 'error', sqlerrm);
    end;
    end loop;
  end if;

  return jsonb_build_object('created', v_created, 'updated', v_updated, 'unpublished', v_off,
    'restored', v_on, 'errors', v_errors);
end $$;
revoke all on function public.api_write(text, uuid, jsonb, jsonb, uuid[], uuid[]) from public;
grant execute on function public.api_write(text, uuid, jsonb, jsonb, uuid[], uuid[]) to anon, authenticated;

-- 7. Куди слати заявку: спершу фід, з якого прийшло оголошення (0100), інакше ключ API, яким його створено
create or replace function public.lead_webhook_target(p_secret text, p_listing uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v jsonb;
begin
  if not private.secret_ok(p_secret) then raise exception 'Not allowed' using errcode = '42501'; end if;
  select jsonb_build_object('url', s.webhook_url, 'secret', s.webhook_secret, 'externalId', l.external_id, 'listingId', l.id,
                            'agentId', l.agent_id, 'agentName', p.name)
    into v
    from public.listings l
    join public.import_sources s on s.id = l.import_source_id
    left join public.profiles p on p.id = l.agent_id
   where l.id = p_listing and s.webhook_url <> '' and s.webhook_secret <> '' and l.external_id <> '';
  if v is not null then return v; end if;
  select jsonb_build_object('url', k.webhook_url, 'secret', k.webhook_secret, 'externalId', l.external_id, 'listingId', l.id,
                            'agentId', l.agent_id, 'agentName', p.name)
    into v
    from public.listings l
    join public.api_keys k on k.id = l.api_key_id
    left join public.profiles p on p.id = l.agent_id
   where l.id = p_listing and k.revoked_at is null
     and k.webhook_url <> '' and k.webhook_secret <> '' and l.external_id <> '';
  return v;
end $$;
revoke all on function public.lead_webhook_target(text, uuid) from public;
grant execute on function public.lead_webhook_target(text, uuid) to anon, authenticated;
