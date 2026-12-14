-- 0112: запис на перегляд можна вимкнути для окремого оголошення.
-- Ріелтор у формі оголошення (Details → «Viewings») вимикає вибір часу: на сторінці обʼєкта
-- зникає «Pick a viewing time», лишається лише форма питання; /api/listings/<id>/viewing відмовляє.
-- За замовчуванням увімкнено — як було досі.

alter table public.listings
  add column if not exists viewings boolean not null default true;
