-- 0117: подсказка «Это ваши объявления?» в кабинете риелтора.
-- Ищем импортированные объявления, где стоит email аккаунта или его телефон / WhatsApp (последние 8 цифр).
-- Совпала почта — забрать можно сразу (listing_claim_start видит тот же email); совпал только телефон —
-- код уходит на email с объявлений, как и раньше. Сам email наружу не отдаём — только маску.

create or replace function public.listing_claim_suggest()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_email text; v_phones text[];
begin
  if auth.uid() is null then return '[]'::jsonb; end if;
  select lower(email) into v_email from auth.users where id = auth.uid();
  select array_remove(array[
           nullif(right(regexp_replace(coalesce(p.phone, ''), '\D', '', 'g'), 8), ''),
           nullif(right(regexp_replace(coalesce(p.whatsapp, ''), '\D', '', 'g'), 8), '')], null)
    into v_phones from public.profiles p where p.id = auth.uid();
  v_phones := (select array_agg(x) from unnest(coalesce(v_phones, '{}')) x where length(x) = 8);

  return coalesce((
    select jsonb_agg(jsonb_build_object(
        'agencyId', s.agency_id, 'agency', s.agency, 'brand', s.brand,
        'ref', md5(s.email), 'masked', public.listing_claim_mask(s.email), 'name', coalesce(s.name, ''),
        'listings', s.listings, 'whole', s.whole, 'match', s.match)
      order by (s.match = 'email') desc, s.listings desc)
    from (
      select a.id as agency_id, a.name as agency, a.brand, c.email, c.name, c.listings, c.whole,
             case when c.email = v_email then 'email' else 'phone' end as match
        from public.agencies a
        cross join lateral public.listing_claim_contacts(a.id) c
       where a.claimable and a.owner_id <> auth.uid()
         and (c.email = v_email
              or (v_phones is not null and (
                   exists (select 1 from public.listings l
                            where l.agency_id = a.id and lower(btrim(l.source_agent_email)) = c.email
                              and right(regexp_replace(coalesce(l.source_agent_phone, ''), '\D', '', 'g'), 8) = any (v_phones))
                   or (c.whole and right(regexp_replace(coalesce(a.phone, ''), '\D', '', 'g'), 8) = any (v_phones)))))
    ) s), '[]'::jsonb);
end $$;
revoke all on function public.listing_claim_suggest() from public, anon;
grant execute on function public.listing_claim_suggest() to authenticated;
