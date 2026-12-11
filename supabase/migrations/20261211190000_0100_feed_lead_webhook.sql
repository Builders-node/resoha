/*
 * 0100 — заявки назад у систему, з якої прийшов фід (Stayboard, CRM агенції).
 * У фіда два нових поля: куди слати заявки (webhook_url) і секрет підпису (webhook_secret).
 * Кожна нова заявка (форма, WhatsApp, візит) по оголошенню з цього фіда йде POST-ом
 * { type: "lead.created", listing: { id, externalId }, lead: {…} } з підписом
 * x-hogarli-signature: t=<unix>,v1=<hmac-sha256(secret, "t.body") hex>.
 * Секрет читає лише власник фіда (RLS) і сервер через функцію з секретом.
 */
alter table public.import_sources add column if not exists webhook_url text not null default '';
alter table public.import_sources add column if not exists webhook_secret text not null default '';
alter table public.import_sources drop constraint if exists import_sources_webhook_url;
alter table public.import_sources add constraint import_sources_webhook_url
  check (webhook_url = '' or (char_length(webhook_url) <= 1000 and webhook_url ~* '^https://'));
alter table public.import_sources drop constraint if exists import_sources_webhook_secret;
alter table public.import_sources add constraint import_sources_webhook_secret check (char_length(webhook_secret) <= 200);

grant update (name, url, schedule, unpublish_missing, active, webhook_url, webhook_secret) on public.import_sources to authenticated;

-- Куди слати заявку по оголошенню: null, якщо оголошення не з фіда або фід не просить заявок
create or replace function public.lead_webhook_target(p_secret text, p_listing uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v jsonb;
begin
  if not private.secret_ok(p_secret) then raise exception 'Not allowed' using errcode = '42501'; end if;
  select jsonb_build_object('url', s.webhook_url, 'secret', s.webhook_secret, 'externalId', l.external_id, 'listingId', l.id)
    into v
    from public.listings l
    join public.import_sources s on s.id = l.import_source_id
   where l.id = p_listing and s.webhook_url <> '' and s.webhook_secret <> '' and l.external_id <> '';
  return v;
end $$;
revoke all on function public.lead_webhook_target(text, uuid) from public;
grant execute on function public.lead_webhook_target(text, uuid) to anon, authenticated;
