-- 0108: Developer Track Record — історія обіцяних термінів і стадій кожного ЖК і дому.
-- Досі база знала лише поточну стадію й текст терміну («Q4 2026»): коли забудовник переносив дату,
-- стара обіцянка зникала. Тепер кожна зміна стадії чи терміну лягає рядком у delivery_log, і сайт
-- рахує, хто здав вчасно, хто запізнився і в кого дата «поїхала» (lib/trackRecord.ts).
-- Те, що є в базі на момент міграції, записуємо одним рядком seeded = true: це точка відліку,
-- а не дата здачі (здане раніше показуємо як «delivered before tracking»).

-- «Q4 2026» → 2026-12-31, «H1 2027» → 2027-06-30, «March 2027» / «marzo 2027» → 2027-03-31, «2027» → 2027-12-31.
-- Нерозпізнаний текст або «Delivered 2021» — null: обіцянки в ньому немає.
create or replace function public.completion_due(p text)
returns date language plpgsql immutable as $$
declare
  s text := lower(coalesce(p, ''));
  m text[];
  mon int;
  months text[] := array['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
  meses  text[] := array['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'];
begin
  -- «Delivered 2021», «Entregado», «Ready to move in» — уже здано, обіцянки немає
  if s ~ '(deliver|entregad|terminad|ready|listo)' then return null; end if;
  m := regexp_match(s, '\mq([1-4])\M\D*(20[0-9]{2})');
  if m is not null then return (make_date(m[2]::int, m[1]::int * 3, 1) + interval '1 month - 1 day')::date; end if;
  m := regexp_match(s, '\m([1-4])\s*(?:st|nd|rd|th|er|º|o)?\s*(?:quarter|trimestre)\D*(20[0-9]{2})');
  if m is not null then return (make_date(m[2]::int, m[1]::int * 3, 1) + interval '1 month - 1 day')::date; end if;
  m := regexp_match(s, '\mh([12])\M\D*(20[0-9]{2})');
  if m is not null then return (make_date(m[2]::int, m[1]::int * 6, 1) + interval '1 month - 1 day')::date; end if;
  m := regexp_match(s, '\m([a-záéíóú]{3})[a-záéíóú]*\.?\s*(?:de\s+|del\s+)?(20[0-9]{2})');
  if m is not null then
    mon := coalesce(array_position(months, m[1]), array_position(meses, m[1]));
    if mon is not null then return (make_date(m[2]::int, mon, 1) + interval '1 month - 1 day')::date; end if;
  end if;
  m := regexp_match(s, '\m(1[0-2]|0?[1-9])[/.-](20[0-9]{2})\M');
  if m is not null then return (make_date(m[2]::int, m[1]::int, 1) + interval '1 month - 1 day')::date; end if;
  m := regexp_match(s, '\m(20[0-9]{2})\M');
  if m is not null then return make_date(m[1]::int, 12, 31); end if;
  return null;
end $$;

create table if not exists public.delivery_log (
  id             bigint generated always as identity primary key,
  development_id uuid not null references public.developments(id) on delete cascade,
  building_id    uuid references public.buildings(id) on delete cascade,
  stage          text not null,
  completion     text not null default '',
  due            date,
  seeded         boolean not null default false,
  at             timestamptz not null default now()
);
create index if not exists delivery_log_dev_idx on public.delivery_log (development_id, at);

alter table public.delivery_log enable row level security;
-- бачить той, хто бачить сам ЖК (RLS developments діє і в підзапиті)
create policy delivery_log_read on public.delivery_log for select using (
  exists (select 1 from public.developments d where d.id = delivery_log.development_id)
);
grant select on public.delivery_log to anon, authenticated;
-- пишуть лише тригери нижче: історію не можна підправити заднім числом

create or replace function public.log_development_delivery()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' or new.stage is distinct from old.stage or new.completion is distinct from old.completion then
    insert into public.delivery_log (development_id, stage, completion, due)
    values (new.id, new.stage, coalesce(new.completion, ''), public.completion_due(new.completion));
  end if;
  return new;
end $$;

create or replace function public.log_building_delivery()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' or new.stage is distinct from old.stage or new.completion is distinct from old.completion then
    insert into public.delivery_log (development_id, building_id, stage, completion, due)
    values (new.development_id, new.id, new.stage, coalesce(new.completion, ''), public.completion_due(new.completion));
  end if;
  return new;
end $$;

drop trigger if exists developments_delivery_log on public.developments;
create trigger developments_delivery_log after insert or update of stage, completion on public.developments
  for each row execute function public.log_development_delivery();
drop trigger if exists buildings_delivery_log on public.buildings;
create trigger buildings_delivery_log after insert or update of stage, completion on public.buildings
  for each row execute function public.log_building_delivery();

-- точка відліку: що обіцяно сьогодні
insert into public.delivery_log (development_id, stage, completion, due, seeded)
select d.id, d.stage, coalesce(d.completion, ''), public.completion_due(d.completion), true
  from public.developments d
 where not exists (select 1 from public.delivery_log l where l.development_id = d.id and l.building_id is null);
insert into public.delivery_log (development_id, building_id, stage, completion, due, seeded)
select b.development_id, b.id, b.stage, coalesce(b.completion, ''), public.completion_due(b.completion), true
  from public.buildings b
 where not exists (select 1 from public.delivery_log l where l.building_id = b.id);
