-- 0079: стадія ЖК і стадія його домів більше не розходяться.
-- ЖК з одним домом: дім і є проєкт — дім бере стадію ЖК (її забудовник задав пізніше, ніж дім отримав типову
-- «construction»). Так Duna Tower на вкладці «Construction» перестає показувати «будується», коли ЖК уже зданий.
update public.buildings b
   set stage = d.stage
  from public.developments d
 where b.development_id = d.id
   and b.stage <> d.stage
   and (select count(*) from public.buildings x where x.development_id = d.id) = 1;
