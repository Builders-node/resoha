-- 0115: країна відвідувача в аналітиці.
-- Vercel віддає країну запиту заголовком x-vercel-ip-country (ISO 3166-1 alpha-2, «HN», «US»).
-- Пишемо лише цей код — ні IP, ні міста: людей не стежимо, рахуємо країни.
-- Старі події лишаються без країни (null) — у звіті це «Unknown».

alter table public.listing_events add column if not exists country text;

-- Нова сигнатура з p_country (за замовчуванням null): код, що ще шле 6/7 аргументів, працює далі.
drop function if exists public.track_event_s(text, uuid, uuid, text, text, text, text);
drop function if exists public.track_event(uuid, uuid, text, text, text, text);

create or replace function public.track_event(
  p_listing uuid, p_development uuid, p_kind text, p_source text, p_device text, p_visitor text,
  p_country text default null
) returns boolean language plpgsql security definer set search_path = public as $$
declare
  v_agent uuid; v_agency uuid; v_dev uuid;
  v_country text := case when upper(coalesce(p_country, '')) ~ '^[A-Z]{2}$' then upper(p_country) end;
begin
  if p_listing is not null then
    select agent_id, agency_id, development_id into v_agent, v_agency, v_dev
      from public.listings where id = p_listing;
  elsif p_development is not null then
    select agent_id, agency_id, id into v_agent, v_agency, v_dev
      from public.developments where id = p_development;
  end if;
  if v_agent is null then return false; end if;

  if exists (
    select 1 from public.listing_events
    where kind = p_kind and visitor = coalesce(p_visitor, '')
      and listing_id is not distinct from p_listing
      and (p_listing is not null or development_id = v_dev)
      and created_at > now() - interval '30 minutes'
  ) then return false; end if;

  insert into public.listing_events (listing_id, development_id, agent_id, agency_id, kind, source, device, visitor, country)
  values (p_listing, v_dev, v_agent, v_agency, p_kind,
          coalesce(p_source, 'direct'), coalesce(p_device, 'desktop'), left(coalesce(p_visitor, ''), 64), v_country);

  if p_kind = 'view' then
    update public.listings set views = views + 1 where id = p_listing;
  end if;
  return true;
end $$;

create or replace function public.track_event_s(
  p_secret text, p_listing uuid, p_development uuid, p_kind text, p_source text, p_device text, p_visitor text,
  p_country text default null
) returns boolean language plpgsql security definer set search_path = public as $$
begin
  if not private.server_ok(p_secret) then raise exception 'Not allowed' using errcode = '42501'; end if;
  return public.track_event(p_listing, p_development, p_kind, p_source, p_device, p_visitor, p_country);
end $$;

-- як після 0067: напряму — нікому, лише через *_s із секретом сервера
revoke all on function public.track_event(uuid, uuid, text, text, text, text, text) from public, anon, authenticated;
revoke all on function public.track_event_s(text, uuid, uuid, text, text, text, text, text) from public;
grant execute on function public.track_event_s(text, uuid, uuid, text, text, text, text, text) to anon, authenticated;
