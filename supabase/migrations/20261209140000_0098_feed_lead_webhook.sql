-- Заявки на оголошення з фіда — назад у систему партнера (PMS / CRM, наприклад Stayboard).
-- Ріелтор у правці фіда вставляє адресу вебхука; Hogarli після кожної заявки, запису на показ
-- чи візит на такому оголошенні шле POST з підписом HMAC-SHA256 (секрет видно лише власнику фіда).
-- Заявка в Hogarli створюється як і раніше: вебхук — копія, а не заміна.

alter table public.import_sources add column if not exists lead_webhook_url text not null default '';
alter table public.import_sources add column if not exists lead_webhook_secret text not null
  default replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
alter table public.import_sources add column if not exists lead_webhook_last_at timestamptz;
alter table public.import_sources add column if not exists lead_webhook_last_error text not null default '';

alter table public.import_sources drop constraint if exists import_sources_webhook;
alter table public.import_sources add constraint import_sources_webhook
  check (lead_webhook_url = '' or (char_length(lead_webhook_url) <= 1000 and lead_webhook_url ~* '^https://'));

-- адресу править власник; секрет і стан доставки — лише сервер
grant update (lead_webhook_url) on public.import_sources to authenticated;

-- Куди переслати заявку на оголошення: адреса, секрет і зовнішній ID. null — фіда з вебхуком немає.
create or replace function public.lead_forward_target(p_secret text, p_listing uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v jsonb;
begin
  if not private.secret_ok(p_secret) then raise exception 'Not allowed' using errcode = '42501'; end if;
  select jsonb_build_object(
    'sourceId', s.id, 'url', s.lead_webhook_url, 'secret', s.lead_webhook_secret,
    'externalId', l.external_id, 'title', l.title)
  into v
  from public.listings l join public.import_sources s on s.id = l.import_source_id
  where l.id = p_listing and s.active and s.lead_webhook_url <> '';
  return v;
end $$;

-- Результат останньої доставки — щоб ріелтор бачив, що вебхук не відповідає
create or replace function public.lead_forward_result(p_secret text, p_source uuid, p_error text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not private.secret_ok(p_secret) then raise exception 'Not allowed' using errcode = '42501'; end if;
  update public.import_sources
    set lead_webhook_last_at = now(), lead_webhook_last_error = left(coalesce(p_error, ''), 300)
    where id = p_source;
end $$;

revoke all on function public.lead_forward_target(text, uuid) from public;
revoke all on function public.lead_forward_result(text, uuid, text) from public;
grant execute on function public.lead_forward_target(text, uuid) to anon, authenticated;
grant execute on function public.lead_forward_result(text, uuid, text) to anon, authenticated;

-- Новий секрет (якщо старий потрапив не туди) — лише власник фіда або адмін
create or replace function public.lead_webhook_rotate(p_source uuid)
returns text language plpgsql security definer set search_path = public as $$
declare v text := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
begin
  update public.import_sources set lead_webhook_secret = v
    where id = p_source and (agent_id = (select auth.uid()) or public.is_admin());
  if not found then raise exception 'Not found' using errcode = 'P0002'; end if;
  return v;
end $$;
revoke all on function public.lead_webhook_rotate(uuid) from public;
grant execute on function public.lead_webhook_rotate(uuid) to authenticated;
