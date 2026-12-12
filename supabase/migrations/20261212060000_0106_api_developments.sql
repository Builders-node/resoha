/*
 * 0106 — API публікує в наявний проєкт (ЖК), а не окремими оголошеннями.
 *
 * Що було: API не знав про проєкти. Оголошення завжди створювалось само по собі (development_id null),
 * а особистий ключ бачив лише оголошення свого власника. Тож квартири ЖК, які в кабінеті належать
 * іншому ріелтору команди (власнику проєкту), API не знаходив за externalId і створював дублікати.
 *
 * Що стало:
 * 1. Проєкти, які може вести ключ (private.api_key_can_dev): особистий — свої проєкти та проєкти команд,
 *    де власник ключа веде оголошення (owner / manager / editor); ключ команди — проєкти команди.
 *    Список — public.api_developments (GET /api/v1/developments) з будинками.
 * 2. Ключ бачить і оновлює квартири цих проєктів (private.api_key_sees), навіть якщо їх створив інший
 *    ріелтор, — так само, як він може правити їх у кабінеті. Якщо одним externalId є і квартира проєкту,
 *    і окреме оголошення, перевагу має квартира проєкту (вона йде першою).
 * 3. api_write приймає development_id, building_id, unit_no, floor — і для нових, і для оновлень.
 *    Нова квартира проєкту записується на власника проєкту (як у кабінеті), якщо рядок не назвав agent,
 *    будинок — єдиний будинок проєкту, якщо його не назвали. Квартири проєкту не рахуються в ліміт тарифу.
 */

-- 1. Чи може ключ вести проєкт
create or replace function private.api_key_can_dev(p_key_agent uuid, p_key_agency uuid, p_dev uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.developments d
    where d.id = p_dev
      and case when p_key_agency is null
        then d.agent_id = p_key_agent
          or (d.agency_id is not null and private.member_can_listings(d.agency_id, p_key_agent))
        else d.agency_id = p_key_agency end);
$$;
revoke all on function private.api_key_can_dev(uuid, uuid, uuid) from public;

-- Чи бачить ключ оголошення: свої / команди (як у 0101) + квартири проєктів, які ключ веде
create or replace function private.api_key_sees(p_key_agent uuid, p_key_agency uuid, l_agent uuid, l_agency uuid, l_dev uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select case when p_key_agency is null then l_agent = p_key_agent else l_agency = p_key_agency end
      or (l_dev is not null and private.api_key_can_dev(p_key_agent, p_key_agency, l_dev));
$$;
revoke all on function private.api_key_sees(uuid, uuid, uuid, uuid, uuid) from public;

-- 2. Проєкти ключа з будинками: id, slug і назва годяться для поля development
create or replace function public.api_developments(p_secret text, p_key uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare k public.api_keys;
begin
  if not private.secret_ok(p_secret) then raise exception 'Not allowed' using errcode = '42501'; end if;
  select * into k from public.api_keys where id = p_key and revoked_at is null;
  if not found then return '[]'::jsonb; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', d.id, 'slug', d.slug, 'name', d.name, 'developer', coalesce(d.developer, ''),
      'neighborhood', coalesce(d.neighborhood, ''), 'published', d.active,
      'owner', jsonb_build_object('id', d.agent_id, 'name', p.name),
      'units', (select count(*) from public.listings l where l.development_id = d.id),
      'buildings', coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'name', b.name, 'floors', b.floors)
                               order by b.sort, b.created_at)
                             from public.buildings b where b.development_id = d.id), '[]'::jsonb))
      order by d.name)
    from public.developments d
    left join public.profiles p on p.id = d.agent_id
    where private.api_key_can_dev(k.agent_id, k.agency_id, d.id)
  ), '[]'::jsonb);
end $$;
revoke all on function public.api_developments(text, uuid) from public;
grant execute on function public.api_developments(text, uuid) to anon, authenticated;

-- 3. Оголошення ключа: + квартири його проєктів; квартира проєкту — першою для того самого externalId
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
      'development', case when d.id is null then null else jsonb_build_object('id', d.id, 'slug', d.slug, 'name', d.name) end,
      'building', case when b.id is null then null else jsonb_build_object('id', b.id, 'name', b.name) end,
      'unitNo', coalesce(l.unit_no, ''), 'floor', l.floor,
      'agentId', l.agent_id, 'agentName', p.name,
      'title', l.title, 'deal', l.deal, 'type', l.type, 'price', l.price, 'beds', l.beds, 'baths', l.baths,
      'sqft', l.sqft, 'lotAcres', l.lot_acres, 'year', l.year, 'hoa', l.hoa, 'neighborhood', l.neighborhood,
      'address', l.address, 'lat', l.lat, 'lng', l.lng, 'text', l.body, 'photos', l.photos,
      'oceanfront', l.oceanfront, 'tags', l.tags, 'sourceUrl', l.source_url)
      order by (l.development_id is null), l.created_at desc)
    from public.listings l
    left join public.profiles p on p.id = l.agent_id
    left join public.developments d on d.id = l.development_id
    left join public.buildings b on b.id = l.building_id
    where l.external_id <> ''
      and (p_refs is null or l.external_id = any(p_refs))
      and private.api_key_sees(k.agent_id, k.agency_id, l.agent_id, l.agency_id, l.development_id)
  ), '[]'::jsonb);
end $$;
revoke all on function public.api_existing_k(text, uuid, text[]) from public;
grant execute on function public.api_existing_k(text, uuid, text[]) to anon, authenticated;

-- Будинок рядка: названий (має належати проєкту) або єдиний будинок проєкту
create or replace function private.api_building_of(p_dev uuid, p_building uuid)
returns uuid language plpgsql stable security definer set search_path = public as $$
declare v uuid; n int;
begin
  if p_dev is null then
    if p_building is not null then raise exception 'building needs a development'; end if;
    return null;
  end if;
  if p_building is not null then
    perform 1 from public.buildings where id = p_building and development_id = p_dev;
    if not found then raise exception 'building is not in this development'; end if;
    return p_building;
  end if;
  select count(*), min(id::text)::uuid into n, v from public.buildings where development_id = p_dev;
  return case when n = 1 then v else null end;
end $$;
revoke all on function private.api_building_of(uuid, uuid) from public;

/*
 * 4. Запис. Як у 0101, плюс development_id / building_id / unit_no / floor.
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
  v_dev      public.developments;
  v_dev_id   uuid;
  v_bld      uuid;
  v_cur      public.listings;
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
      v_dev_id := nullif(v_row->>'development_id', '')::uuid;
      v_dev := null;
      if v_dev_id is not null then
        if not private.api_key_can_dev(k.agent_id, k.agency_id, v_dev_id) then
          raise exception 'development is not one this key can publish into';
        end if;
        select * into v_dev from public.developments where id = v_dev_id;
      end if;
      v_bld := private.api_building_of(v_dev_id, nullif(v_row->>'building_id', '')::uuid);

      -- ріелтор: названий у рядку → власник проєкту (квартира проєкту) → автор ключа
      v_agent := nullif(v_row->>'agent_id', '')::uuid;
      if v_agent is null and v_dev_id is not null then
        perform 1 from public.profiles where id = v_dev.agent_id and role = 'agent' and coalesce(active, true);
        if found then v_agent := v_dev.agent_id; end if;
      end if;
      v_agent := coalesce(v_agent, k.agent_id);

      if v_dev_id is not null and v_agent = v_dev.agent_id then
        -- квартира проєкту: команда — як у проєкту
        select coalesce(v_dev.agency_id, p.agency_id), coalesce(p.verified, false) into v_agency, v_verified
          from public.profiles p where p.id = v_agent;
      elsif k.agency_id is null then
        if v_agent <> k.agent_id then raise exception 'agent works only with a team key'; end if;
        select agency_id, coalesce(verified, false) into v_agency, v_verified from public.profiles where id = v_agent;
        if v_dev_id is not null and v_dev.agency_id is not null and private.member_can_listings(v_dev.agency_id, v_agent) then
          v_agency := v_dev.agency_id;
        end if;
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
        body, source_url, status, development_id, building_id, unit_no, floor
      ) values (
        v_agent, v_agency, left(v_row->>'external_id', 120), p_key,
        case when v_verified then 'approved' else 'pending' end,
        coalesce(v_row->>'deal', 'sale'), coalesce(v_row->>'type', 'condo'), left(coalesce(v_row->>'title', ''), 140),
        coalesce(nullif(v_row->>'island', ''), v_dev.island, ''),
        coalesce(nullif(v_row->>'neighborhood', ''), v_dev.neighborhood, ''),
        left(coalesce(nullif(v_row->>'address', ''), v_dev.address, ''), 120),
        coalesce((v_row->>'price')::numeric, 0), coalesce((v_row->>'hoa')::numeric, 0),
        coalesce((v_row->>'beds')::int, 0), coalesce((v_row->>'baths')::numeric, 0), coalesce((v_row->>'sqft')::int, 0),
        coalesce((v_row->>'lot_acres')::numeric, 0), coalesce((v_row->>'year')::int, 0),
        coalesce((v_row->>'oceanfront')::boolean, false), true,
        coalesce((v_row->>'lat')::double precision, v_dev.lat, 16.3), coalesce((v_row->>'lng')::double precision, v_dev.lng, -86.59),
        coalesce(array(select jsonb_array_elements_text(v_row->'tags')), '{}'),
        coalesce(array(select jsonb_array_elements_text(v_row->'photos')), '{}'),
        left(coalesce(v_row->>'body', ''), 10000), left(coalesce(v_row->>'source_url', ''), 500),
        coalesce(v_row->>'status', 'available'),
        v_dev_id, v_bld, left(coalesce(v_row->>'unit_no', ''), 20), nullif(v_row->>'floor', '')::int
      ) returning id into v_id;
      v_created := v_created || jsonb_build_object('ref', v_row->>'external_id', 'id', v_id);
    exception when others then
      v_errors := v_errors || jsonb_build_object('ref', v_row->>'external_id', 'error', sqlerrm);
    end;
  end loop;

  for v_row in select * from jsonb_array_elements(coalesce(p_updates, '[]'::jsonb)) loop
    v_set := v_row->'set';
    begin
      select l.* into v_cur from public.listings l
        where l.id = (v_row->>'id')::uuid
          and private.api_key_sees(k.agent_id, k.agency_id, l.agent_id, l.agency_id, l.development_id);
      if not found then continue; end if;
      v_agent := v_cur.agent_id;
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
      -- перенести в проєкт (або вийняти з нього: development_id = "")
      v_dev_id := v_cur.development_id;
      if v_set ? 'development_id' then
        v_dev_id := nullif(v_set->>'development_id', '')::uuid;
        if v_dev_id is not null and v_dev_id is distinct from v_cur.development_id
           and not private.api_key_can_dev(k.agent_id, k.agency_id, v_dev_id) then
          raise exception 'development is not one this key can publish into';
        end if;
      end if;
      v_bld := case
        when v_set ? 'building_id' then private.api_building_of(v_dev_id, nullif(v_set->>'building_id', '')::uuid)
        when v_dev_id is distinct from v_cur.development_id then private.api_building_of(v_dev_id, null)
        else v_cur.building_id end;
      perform set_config('request.jwt.claims', jsonb_build_object('sub', v_to, 'role', 'authenticated')::text, true);
      update public.listings l set
        agent_id       = v_to,
        development_id = v_dev_id,
        building_id    = v_bld,
        unit_no      = case when v_set ? 'unit_no' then left(v_set->>'unit_no', 20) else l.unit_no end,
        floor        = case when v_set ? 'floor' then nullif(v_set->>'floor', '')::int else l.floor end,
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
      where l.id = v_cur.id;
      v_updated := v_updated || jsonb_build_object('ref', v_row->>'ref', 'id', v_row->>'id');
    exception when others then
      v_errors := v_errors || jsonb_build_object('ref', v_row->>'ref', 'error', sqlerrm);
    end;
  end loop;

  perform set_config('request.jwt.claims', jsonb_build_object('sub', k.agent_id, 'role', 'authenticated')::text, true);

  if coalesce(cardinality(p_off), 0) > 0 then
    update public.listings l set active = false, import_off = true
      where l.id = any(p_off) and l.active
        and private.api_key_sees(k.agent_id, k.agency_id, l.agent_id, l.agency_id, l.development_id);
    get diagnostics v_off = row_count;
  end if;

  if coalesce(cardinality(p_on), 0) > 0 then
    for v_id in select l.id from public.listings l
      where l.id = any(p_on) and l.import_off
        and private.api_key_sees(k.agent_id, k.agency_id, l.agent_id, l.agency_id, l.development_id) loop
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
