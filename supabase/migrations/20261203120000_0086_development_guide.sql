-- 0084: вкладка «Resident guide» у ЖК заповнюється в редакторі ЖК, а не в коді.
-- Що є в будинку (години, поверх), спільнота й новини, здоровʼя. Порожньо — вкладки на сторінці немає.
alter table public.developments add column if not exists guide jsonb;
comment on column public.developments.guide is 'Resident guide: {lead, amenities[{icon,name,level,hours,note}], community[{icon,label,value,href}], health[]}';
