/*
 * 0108 — пометка «API · ключ» і на тих оголошеннях, які ключ не створював, а лише оновлює.
 *
 * Юніти проєкту (наприклад, Duna Tower) створили вручну, потім їх оновлює API, але api_key_id
 * у них порожній — і в кабінеті не видно, що їх веде інтеграція. Після кожного успішного запису
 * сервер кличе api_touch зі списком оголошень, які ключ прислав (оновлені й без змін):
 * api_key_id ставиться, лише коли він інший — updated_at зайвий раз не рухається.
 */
create or replace function public.api_touch(p_secret text, p_key uuid, p_ids uuid[])
returns int language plpgsql security definer set search_path = public as $$
declare k public.api_keys; n int;
begin
  if not private.secret_ok(p_secret) then raise exception 'Not allowed' using errcode = '42501'; end if;
  select * into k from public.api_keys where id = p_key and revoked_at is null;
  if not found or p_ids is null or cardinality(p_ids) = 0 then return 0; end if;
  update public.listings l set api_key_id = k.id
   where l.id = any(p_ids)
     and l.api_key_id is distinct from k.id
     and private.api_key_sees(k.agent_id, k.agency_id, l.agent_id, l.agency_id, l.development_id);
  get diagnostics n = row_count;
  return n;
end $$;

revoke all on function public.api_touch(text, uuid, uuid[]) from public;
grant execute on function public.api_touch(text, uuid, uuid[]) to anon, authenticated;
