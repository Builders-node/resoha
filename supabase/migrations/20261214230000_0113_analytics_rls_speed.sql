-- 0113: швидша аналітика.
-- Політики читання listing_events, search_events і leads викликали is_admin() і agency_can()
-- для КОЖНОГО рядка: 9 000 подій — 9 000 викликів, ~170 мс на сторінку з 1000 рядків,
-- а сторінок у вкладці «Analytics» десяток. Тепер is_admin() рахується один раз на запит
-- (обгорнуто в select → InitPlan), а агенції людини — один раз набором id (my_agency_ids).
-- Хто що бачить — не змінилося: та сама логіка, що в agency_can().

create or replace function public.my_agency_ids(what text)
returns setof uuid
language sql stable security definer
set search_path = public
as $$
  select m.agency_id from public.agency_members m
  where m.profile_id = auth.uid()
    and (m.is_owner or m.role = any (case what
      when 'listings' then array['manager', 'editor']
      when 'leads'    then array['manager', 'leads']
      when 'team'     then array['manager']
      else array[]::text[] end));
$$;
revoke all on function public.my_agency_ids(text) from public, anon;
grant execute on function public.my_agency_ids(text) to authenticated;

drop policy if exists listing_events_read on public.listing_events;
create policy listing_events_read on public.listing_events for select using (
  (select public.is_admin())
  or agent_id = (select auth.uid())
  or (agency_id is not null and agency_id in (select public.my_agency_ids('listings')))
);

drop policy if exists search_events_read on public.search_events;
create policy search_events_read on public.search_events for select using ((select public.is_admin()));

drop policy if exists leads_read on public.leads;
create policy leads_read on public.leads for select using (
  (select public.is_admin())
  or agent_id = (select auth.uid())
  or user_id = (select auth.uid())
  or (agency_id is not null and agency_id in (select public.my_agency_ids('leads')))
);

-- адмінська аналітика фільтрує події лише за датою
create index if not exists listing_events_created_idx on public.listing_events (created_at);
