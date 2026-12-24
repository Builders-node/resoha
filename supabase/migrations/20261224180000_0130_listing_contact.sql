-- 0130: додатковий контакт оголошення — кому ще писати саме про цей обʼєкт
-- (керуючий, відділ оренди, власник) і сайт обʼєкта. Ріелтор заповнює у формі оголошення
-- (Description → «Extra contact»); на сторінці — блок «Also contact» у картці зв'язку.
-- Порожній обʼєкт — контакту немає, як було досі.

alter table public.listings
  add column if not exists contact jsonb not null default '{}'::jsonb;

alter table public.listings drop constraint if exists listings_contact_shape;
alter table public.listings add constraint listings_contact_shape check (
  jsonb_typeof(contact) = 'object' and pg_column_size(contact) <= 2000
);

-- на listings поколоночні гранти — нову колонку відкриваємо явно
grant select (contact) on public.listings to anon, authenticated;
grant insert (contact), update (contact) on public.listings to authenticated;
