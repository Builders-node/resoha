-- 0104 — хто веде оголошення на сайті-джерелі (імпорт RE/MAX Honduras, 12.12.2026).
-- Імпортовані оголошення пишуться на власника агенції, а справжній агент і офіс — тут:
-- сторінка агенції показує офіси й агентів зі скількома оголошеннями в кожного.

alter table public.listings add column if not exists source_agent text not null default '';
alter table public.listings add column if not exists source_office text not null default '';
grant select (source_agent, source_office) on public.listings to anon, authenticated;

-- RE/MAX: «Listed by {агент}, RE/MAX {офіс} · RE/MAX listing {id}» у кінці опису
update public.listings
   set source_agent = trim(substring(body from 'Listed by ([^,\n]+), RE/MAX [^·\n]+? · RE/MAX listing')),
       source_office = trim(substring(body from 'Listed by [^,\n]+, (RE/MAX [^·\n]+?) · RE/MAX listing'))
 where source_name = 'RE/MAX Honduras' and source_agent = '' and body ~ 'Listed by [^,\n]+, RE/MAX ';
