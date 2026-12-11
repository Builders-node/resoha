-- 0102 — API лише на тарифах з галочкою «API» (рішення Edward 11.12.2026).
-- Business і тарифи забудовника — так; Free і Pro — ні. «No limits» (billing_overrides.unlimited)
-- і адміни — завжди так. Пробний період рахується (billing_live_sub бере trialing).
-- Ключі не видаляємо: без тарифу запити отримують 402, опубліковані оголошення лишаються.

alter table public.billing_plans add column if not exists api boolean not null default false;
update public.billing_plans set api = true where id in ('agency_business', 'developer', 'developer_plus', 'developer_ventas');

-- Чи дає тариф API: агенція (якщо є) або сам ріелтор, як у billing_subject
create or replace function private.api_plan_ok(p_agency uuid, p_agent uuid)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare v_kind text; v_id uuid;
begin
  -- billing_config.enforce тут не дивимось: ліміти оголошень можуть бути вимкнені, а API — платна функція
  if exists (select 1 from public.profiles where id = p_agent and coalesce(is_admin, false)) then return true; end if;
  select kind, id into v_kind, v_id from public.billing_subject(p_agency, p_agent);
  if exists (select 1 from public.billing_overrides o
             where o.subject_kind = v_kind and o.subject_id = v_id and o.unlimited) then return true; end if;
  return coalesce((public.billing_plan_of(v_kind, v_id)).api, false);
end $$;
revoke all on function private.api_plan_ok(uuid, uuid) from public;

-- Для кабінету: чи є API в мого тарифу (p_team — ключ команди, інакше особистий)
create or replace function public.api_access(p_team boolean default false)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_agency uuid; v_kind text; v_id uuid;
begin
  if auth.uid() is null then return jsonb_build_object('ok', false); end if;
  select agency_id into v_agency from public.profiles where id = auth.uid();
  select kind, id into v_kind, v_id from public.billing_subject(v_agency, auth.uid());
  return jsonb_build_object(
    'ok', private.api_plan_ok(v_agency, auth.uid()),
    'plan', (public.billing_plan_of(v_kind, v_id)).name,
    'subject', v_kind);
end $$;
revoke all on function public.api_access(boolean) from public;
grant execute on function public.api_access(boolean) to authenticated;

-- Ключ не створити без тарифу з API
drop policy if exists api_keys_insert on public.api_keys;
create policy api_keys_insert on public.api_keys for insert to authenticated
  with check (
    agent_id = auth.uid()
    and (agency_id is null or public.agency_can(agency_id, 'listings'))
    -- ключ команди — це завжди активна агенція людини, тож досить перевірки з кабінету
    and coalesce((public.api_access() ->> 'ok')::boolean, false)
  );

-- api_auth: + planOk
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
    'planOk', private.api_plan_ok(coalesce(k.agency_id, p.agency_id), k.agent_id),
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
